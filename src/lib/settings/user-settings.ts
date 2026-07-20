import { getAdminClient } from "../db/admin";

export type UserSettings = {
  defaultSenderAccountId: string | null;
  /** Milliseconds to wait between DM sends within a campaign run. */
  sendPacingMs: number;
  /** Minutes added to "now" to pre-fill the schedule field when creating a new campaign. */
  defaultScheduleDelayMinutes: number;
};

export const DEFAULT_USER_SETTINGS: UserSettings = {
  defaultSenderAccountId: null,
  sendPacingMs: 1200,
  defaultScheduleDelayMinutes: 0,
};

export async function getUserSettings(userId: string): Promise<UserSettings> {
  const admin = getAdminClient();
  const { data } = await admin
    .from("user_settings")
    .select("settings")
    .eq("user_id", userId)
    .maybeSingle();

  if (!data?.settings) {
    return DEFAULT_USER_SETTINGS;
  }

  return { ...DEFAULT_USER_SETTINGS, ...(data.settings as Partial<UserSettings>) };
}

export async function saveUserSettings(userId: string, settings: UserSettings): Promise<void> {
  const admin = getAdminClient();
  await admin.from("user_settings").upsert(
    { user_id: userId, settings, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );
}
