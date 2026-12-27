import { z } from "zod";

export const CAMPAIGN_STATUSES = [
  "draft",
  "queued",
  "running",
  "paused",
  "stopped",
  "completed",
  "failed",
] as const;

// Bounds mirror the global sendPacingMs setting (src/lib/validation/settings.ts) -
// a per-campaign override should be constrained the same way.
const sendDelayMsSchema = z.number().int().min(500, "delay must be at least 500ms").max(120000, "delay must be 120000ms or less");

export const createCampaignSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(200, "name must be 200 characters or less"),
  campaignType: z.enum(["template", "custom_message"]).optional().default("template"),
  messageTemplate: z.string().max(5000, "messageTemplate must be 5000 characters or less").optional().default(""),
  senderAccountId: z.string().uuid().nullable().optional(),
  scheduleAt: z.string().datetime().nullable().optional(),
  sendDelayMs: sendDelayMsSchema.nullable().optional(),
  // X requires explicit consent before automated DMs, so a campaign can't be
  // created without the sender vouching for its list.
  recipientsOptedIn: z.literal(true, {
    errorMap: () => ({ message: "confirm that everyone on the list agreed to receive messages" }),
  }),
});

export const updateCampaignSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  messageTemplate: z.string().max(5000).optional(),
  status: z.enum(CAMPAIGN_STATUSES).optional(),
  senderAccountId: z.string().uuid().nullable().optional(),
  scheduleAt: z.string().datetime().nullable().optional(),
  sendDelayMs: sendDelayMsSchema.nullable().optional(),
});
