import Papa from "papaparse";
import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";
import { resolveLeadByUsername } from "../../../../lib/leads/resolve";
import { getPrimarySenderAccount } from "../../../../lib/x/account-store";

type ImportBody = {
  csvText?: string;
  campaignId?: string;
};

function extractUsernameFromUrl(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  
  if (trimmed.startsWith("https://x.com/") || trimmed.startsWith("http://x.com/")) {
    return trimmed.split("/").pop() || null;
  }
  if (trimmed.startsWith("x.com/")) {
    return trimmed.replace("x.com/", "").trim() || null;
  }
  if (trimmed.startsWith("@")) {
    return trimmed.slice(1);
  }
  if (!trimmed.includes(" ") && !trimmed.includes("/")) {
    return trimmed;
  }
  return null;
}

export async function POST(request: Request) {
  const auth = await getXAuthContext();
  if (!auth) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const sender = await getPrimarySenderAccount(auth.userId);
  if (!sender) {
    return Response.json({ error: "no_sender_account" }, { status: 400 });
  }

  const body = (await request.json()) as ImportBody;
  
  if (!body.csvText?.trim()) {
    return Response.json({ error: "CSV text is required" }, { status: 400 });
  }

  // Parse CSV
  const parsed = Papa.parse(body.csvText.trim(), { header: true, skipEmptyLines: true });
  
  if (!Array.isArray(parsed.data) || parsed.data.length === 0) {
    return Response.json({ error: "No valid rows in CSV" }, { status: 400 });
  }

  const results: Array<Record<string, unknown>> = [];
  const errors: string[] = [];
  const admin = getAdminClient();

  for (let i = 0; i < parsed.data.length; i++) {
    const row = parsed.data[i] as Record<string, any>;
    
    // Normalize and extract username
    const username = (row.username || "").replace(/^@/, "").trim();
    
    // Find custom message column - try multiple variations
    let customSms = "";
    if (row.custom_SMS) customSms = (row.custom_SMS || "").trim();
    else if (row.custom_sms) customSms = (row.custom_sms || "").trim();
    else if (row["Custom SMS"]) customSms = (row["Custom SMS"] || "").trim();
    else if (row["custom message"]) customSms = (row["custom message"] || "").trim();
    else {
      // Try to find any column with "custom" or "sms" in the name
      const customKey = Object.keys(row).find(
        k => k.toLowerCase().includes("custom") || k.toLowerCase().includes("sms")
      );
      if (customKey) customSms = (row[customKey] || "").trim();
    }

    // Validate
    if (!username) {
      errors.push(`Row ${i + 1}: username is required`);
      continue;
    }
    if (!customSms) {
      errors.push(`Row ${i + 1}: custom_SMS is required (tried: custom_SMS, custom_sms, Custom SMS, custom message)`);
      continue;
    }
    if (customSms.length > 5000) {
      errors.push(`Row ${i + 1}: custom_SMS must be 280 characters or less (got ${customSms.length})`);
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
