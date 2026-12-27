import { z } from "zod";

export const updateSettingsSchema = z.object({
  defaultSenderAccountId: z.string().uuid().nullable().optional(),
  sendPacingMs: z.number().min(500, "sendPacingMs must be at least 500").max(60_000, "sendPacingMs must be at most 60000").optional(),
  defaultScheduleDelayMinutes: z
    .number()
    .min(0)
    .max(10_080, "defaultScheduleDelayMinutes must be at most 10080 (7 days)")
    .optional(),
  doNotContact: z
    .array(z.string().trim().transform((name) => name.replace(/^@/, "").toLowerCase()))
    .max(10_000, "The do-not-contact list can hold up to 10000 usernames")
    .transform((names) => [...new Set(names.filter(Boolean))])
    .optional(),
});
