import { z } from "zod";

export const createLeadSchema = z.object({
  username: z.string().trim().min(1, "username is required").max(100, "username must be 100 characters or less"),
  displayName: z.string().trim().max(200, "displayName must be 200 characters or less").optional(),
});

// Defensive upper bound on raw CSV payload size, independent of the per-row
// count checked later in the route (MAX_ROWS) - keeps oversized request bodies
// from being parsed at all.
const MAX_CSV_TEXT_LENGTH = 500_000;

export const importLeadsSchema = z.object({
  entries: z
    .array(z.object({ username: z.string().optional(), displayName: z.string().optional() }))
    .max(200)
    .optional(),
  csvText: z.string().max(MAX_CSV_TEXT_LENGTH, "csvText is too large").optional(),
  campaignId: z.string().uuid().optional(),
});

export const importCustomLeadsSchema = z.object({
  csvText: z.string().min(1, "csvText is required").max(MAX_CSV_TEXT_LENGTH, "csvText is too large"),
  campaignId: z.string().uuid().optional(),
});
