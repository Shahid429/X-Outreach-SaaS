import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";
import { apiError, UNAUTHORIZED } from "../../../../lib/http/api-error";
import { createLogger } from "../../../../lib/logging/logger";

const log = createLogger("api/analytics/timeseries");

const DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

type DayBucket = { sent: number; failed: number; blocked: number };

export async function GET() {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const admin = getAdminClient();
  const since = new Date(Date.now() - DAYS * DAY_MS).toISOString();

  const { data, error } = await admin
    .from("messages")
    .select("status,created_at")
    .eq("user_id", auth.userId)
    .gte("created_at", since);

  if (error) {
    log.error("Query error", { error: error.message });
    return apiError("Failed to load analytics", 500, "db_error");
  }

  const dayBuckets = new Map<string, DayBucket>();
  for (const row of data ?? []) {
    const day = String(row.created_at).slice(0, 10); // YYYY-MM-DD
    const bucket = dayBuckets.get(day) ?? { sent: 0, failed: 0, blocked: 0 };
    if (row.status === "sent") bucket.sent++;
    else if (row.status === "failed") bucket.failed++;
    else if (row.status === "blocked") bucket.blocked++;
    dayBuckets.set(day, bucket);
  }

  // Fill in every day in the range (even zero-activity days) so the chart has no gaps.
  const series = [];
  for (let i = DAYS - 1; i >= 0; i--) {
    const day = new Date(Date.now() - i * DAY_MS).toISOString().slice(0, 10);
    const bucket = dayBuckets.get(day) ?? { sent: 0, failed: 0, blocked: 0 };
    series.push({ date: day, ...bucket });
  }

  return Response.json({ series });
}
