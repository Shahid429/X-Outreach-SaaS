import Papa from "papaparse";
import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";
import { resolveLeadByUsername } from "../../../../lib/leads/resolve";
import { getPrimarySenderAccount } from "../../../../lib/x/account-store";
import { RATE_LIMITS, rateLimitResponse } from "../../../../lib/security/rate-limit";
import { importLeadsSchema } from "../../../../lib/validation/leads";
import { apiError, UNAUTHORIZED, validationErrorResponse } from "../../../../lib/http/api-error";

// Bounds a single import request's execution time - each row triggers one live
// X API lookup, sequentially, so an unbounded CSV could run past the serverless
// function's time budget.
const MAX_ROWS = 200;

/**
 * Extract username from X URL
 * Handles: https://x.com/username, x.com/username, @username, username
 */
function extractUsernameFromUrl(input: string): string | null {
  if (!input) return null;
  
  const trimmed = input.trim();
  
  // Handle X URLs
  if (trimmed.startsWith("https://x.com/") || trimmed.startsWith("http://x.com/")) {
    return trimmed.split("/").pop() || null;
  }
  if (trimmed.startsWith("x.com/")) {
    return trimmed.replace("x.com/", "").trim() || null;
  }
  
  // Handle @username format
  if (trimmed.startsWith("@")) {
    return trimmed.slice(1);
  }
  
  // Handle plain username
  if (!trimmed.includes(" ") && !trimmed.includes("/")) {
    return trimmed;
  }
  
  return null;
}

export async function POST(request: Request) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const rateLimited = await rateLimitResponse(
    `leads:import:${auth.userId}`,
    RATE_LIMITS.CSV_IMPORT.limit,
    RATE_LIMITS.CSV_IMPORT.windowSeconds,
  );
  if (rateLimited) return rateLimited;

  const sender = await getPrimarySenderAccount(auth.userId);
  if (!sender) {
    return apiError("No X account connected. Connect one first.", 400, "no_sender_account");
  }

  const parsed = importLeadsSchema.safeParse(await request.json());
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }
  const body = parsed.data;
  const collected: Array<{ username: string; displayName?: string }> = [];

  for (const entry of body.entries ?? []) {
    const username = entry.username?.replace(/^@/, "").trim();
    if (username) {
      collected.push({ username, displayName: entry.displayName?.trim() });
    }
  }

  if (body.csvText?.trim()) {
    const csvText = body.csvText.trim();
    
    // Check if this looks like URLs (contains x.com or multiple comma-separated values)
    const isUrlFormat = csvText.includes("x.com") || 
                       (csvText.includes("http") && csvText.includes("://"));
    
    if (isUrlFormat) {
      // Parse as comma or newline-separated URLs
      const urls = csvText.split(/[,\n]/).map(s => s.trim()).filter(s => s);
      
      for (const url of urls) {
        const username = extractUsernameFromUrl(url);
        if (username) {
          collected.push({ username, displayName: undefined });
        }
      }
    } else {
      // Try parsing with headers first (original logic)
      const parsedWithHeaders = Papa.parse<Record<string, string>>(csvText, {
        header: true,
        skipEmptyLines: true,
      });

      if (parsedWithHeaders.data.length > 0) {
        // Headers were detected, use header-based parsing
        for (const row of parsedWithHeaders.data) {
          const rawUsername = row.username ?? row.handle ?? row.user ?? row.x_username;
          const username = rawUsername?.replace(/^@/, "").trim();
          if (username) {
            collected.push({ username, displayName: row.display_name ?? row.name });
          }
        }
      } else {
        // No data found with headers, try parsing without headers
        const parsedWithoutHeaders = Papa.parse<string[]>(csvText, {
          header: false,
          skipEmptyLines: true,
        });

        for (const row of parsedWithoutHeaders.data) {
          if (row.length >= 1) {
            // First try to extract username from URL format
            let username = extractUsernameFromUrl(row[0]);
            
            // If not a URL, treat as plain username
            if (!username) {
              username = row[0]?.replace(/^@/, "").trim();
            }
            
            const displayName = row.length >= 2 ? row[1]?.trim() : undefined;
            if (username) {
              collected.push({ username, displayName });
            }
          }
        }
      }
    }
  }

  if (collected.length === 0) {
    return apiError("No leads found in the provided entries/CSV", 400, "no_leads_found");
  }

  if (collected.length > MAX_ROWS) {
    return apiError(
      `Too many rows (${collected.length}). Import at most ${MAX_ROWS} leads per request.`,
      400,
      "too_many_rows",
    );
  }

  const admin = getAdminClient();
  const results: Array<Record<string, unknown>> = [];

  for (const lead of collected) {
    const resolution = await resolveLeadByUsername(lead.username, sender.accessToken);
    const payload: Record<string, unknown> = {
      user_id: auth.userId,
      username: lead.username,
      display_name: lead.displayName ?? lead.username,
      status: "pending",
    };

    if (body.campaignId) {
      payload.campaign_id = body.campaignId;
    }

    if (resolution.ok) {
      payload.x_user_id = resolution.data.xUserId;
      payload.display_name = resolution.data.displayName;
      payload.status = resolution.data.receivesYourDm ? "resolved" : "failed";
      payload.failure_reason = resolution.data.receivesYourDm ? null : "recipient_not_dm_reachable";
    } else {
      payload.status = "failed";
      payload.failure_reason = resolution.error;
    }

    const { data, error } = await admin.from("leads").insert(payload).select("*").single();
    if (!error && data) {
      results.push(data);
    }
  }

  return Response.json({ imported: results.length, count: results.length, leads: results }, { status: 201 });
}
