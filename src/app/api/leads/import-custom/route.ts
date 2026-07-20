import Papa from "papaparse";
import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";
import { resolveLeadByUsername } from "../../../../lib/leads/resolve";
import { getPrimarySenderAccount } from "../../../../lib/x/account-store";
import { RATE_LIMITS, rateLimitResponse } from "../../../../lib/security/rate-limit";
import { importCustomLeadsSchema } from "../../../../lib/validation/leads";
import { apiError, UNAUTHORIZED, validationErrorResponse } from "../../../../lib/http/api-error";

// Bounds a single import request's execution time - each row triggers one live
// X API lookup, sequentially.
const MAX_ROWS = 200;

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

  const parsedBody = importCustomLeadsSchema.safeParse(await request.json());
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }
  const body = parsedBody.data;

  // Parse CSV
  const parsed = Papa.parse(body.csvText.trim(), { header: true, skipEmptyLines: true });

  if (!Array.isArray(parsed.data) || parsed.data.length === 0) {
    return apiError("No valid rows in CSV", 400, "no_leads_found");
  }

  if (parsed.data.length > MAX_ROWS) {
    return apiError(
      `Too many rows (${parsed.data.length}). Import at most ${MAX_ROWS} leads per request.`,
      400,
      "too_many_rows",
    );
  }

  const results: Array<Record<string, unknown>> = [];
  const errors: string[] = [];
  const admin = getAdminClient();

  // Only these exact header spellings are accepted for the per-lead message column -
  // a fuzzy "contains custom or sms" fallback used to risk silently picking the wrong
  // column on unexpected CSV shapes (e.g. a column literally named "sms_opt_out").
  const CUSTOM_MESSAGE_HEADERS = ["custom_SMS", "custom_sms", "Custom SMS", "custom message"] as const;

  for (let i = 0; i < parsed.data.length; i++) {
    const row = parsed.data[i] as Record<string, string>;

    // Normalize and extract username
    const username = (row.username || "").replace(/^@/, "").trim();

    // Find custom message column - only exact accepted header spellings
    let customSms = "";
    for (const header of CUSTOM_MESSAGE_HEADERS) {
      if (row[header]) {
        customSms = row[header].trim();
        break;
      }
    }

    // Validate
    if (!username) {
      errors.push(`Row ${i + 1}: username is required`);
      continue;
    }
    if (!customSms) {
      errors.push(`Row ${i + 1}: custom_SMS is required (accepted headers: ${CUSTOM_MESSAGE_HEADERS.join(", ")})`);
      continue;
    }
    if (customSms.length > 500) {
      errors.push(`Row ${i + 1}: custom_SMS must be 500 characters or less (got ${customSms.length})`);
      continue;
    }

    // Resolve username to x_user_id
    const resolution = await resolveLeadByUsername(username, sender.accessToken);
    const payload: Record<string, unknown> = {
      user_id: auth.userId,
      username,
      custom_sms: customSms,
      display_name: row.display_name?.trim() ?? username,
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

  if (results.length === 0 && errors.length > 0) {
    return Response.json({
      error: "All rows failed validation",
      validation_errors: errors,
      details: "Make sure your CSV has 'username' and 'custom_SMS' columns. Example: username,custom_SMS"
    }, { status: 400 });
  }

  return Response.json({
    imported: results.length,
    count: results.length,
    leads: results,
    validation_errors: errors.length > 0 ? errors : undefined,
    summary: `${results.length} rows imported${errors.length > 0 ? `, ${errors.length} rows failed` : ""}`
  }, { status: 201 });
}
