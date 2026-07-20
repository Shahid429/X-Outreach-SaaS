import { getAdminClient } from "../db/admin";
import { createLogger } from "../logging/logger";

const log = createLogger("activity-log");

export type ActivityEventType =
  | "campaign_created"
  | "campaign_started"
  | "campaign_scheduled"
  | "campaign_schedule_cancelled"
  | "campaign_paused"
  | "campaign_resumed"
  | "campaign_stopped"
  | "campaign_completed"
  | "campaign_duplicated"
  | "lead_manual_send"
  | "lead_manual_retry";

/**
 * Records a campaign lifecycle event or manual per-lead action. Deliberately
 * NOT called per automatic DM send/failure — that's already fully captured by
 * the messages table; this log stays short and meaningful instead of
 * duplicating it. Best-effort: a logging failure never blocks the action that
 * triggered it.
 */
export async function logActivity(
  userId: string,
  campaignId: string | null,
  eventType: ActivityEventType,
  message: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  try {
    const admin = getAdminClient();
    await admin.from("activity_log").insert({
      user_id: userId,
      campaign_id: campaignId,
      event_type: eventType,
      message,
      metadata: metadata ?? null,
    });
  } catch (err) {
    log.error("Failed to record activity", {
      eventType,
      error: err instanceof Error ? err.message : "unknown_error",
    });
  }
}
