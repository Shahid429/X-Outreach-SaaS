"use client";

import { useEffect, useState } from "react";
import { SectionHeader } from "../../../components/dashboard/section-header";
import { LoadingRows } from "../../../components/ui/empty-state";
import { Notice } from "../../../components/ui/notice";
import { useToast } from "../../../components/ui/toast";

type XAccount = {
  id: string;
  username: string;
  display_name: string | null;
};

type UserSettings = {
  defaultSenderAccountId: string | null;
  sendPacingMs: number;
  defaultScheduleDelayMinutes: number;
  doNotContact: string[];
};

export default function SettingsPage() {
  const toast = useToast();
  const [accounts, setAccounts] = useState<XAccount[]>([]);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [doNotContactText, setDoNotContactText] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const [accountsRes, settingsRes] = await Promise.all([
          fetch("/api/x/accounts"),
          fetch("/api/settings"),
        ]);
        if (!accountsRes.ok || !settingsRes.ok) {
          throw new Error("Failed to load settings");
        }
        const accountsData = await accountsRes.json();
        const settingsData = await settingsRes.json();
        setAccounts(accountsData.accounts ?? []);
        setSettings(settingsData.settings);
        setDoNotContactText(settingsData.settings.doNotContact.join("\n"));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load settings");
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;

    setIsSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...settings, doNotContact: doNotContactText.split(/[\s,]+/).filter(Boolean) }),
      });
      if (!res.ok) {
        const body = await res.json();
        const detailText = Array.isArray(body.details) ? `: ${body.details.join(", ")}` : "";
        throw new Error((body.error ?? "Failed to save settings") + detailText);
      }
      const data = await res.json();
      setSettings(data.settings);
      setDoNotContactText(data.settings.doNotContact.join("\n"));
      toast.success("Settings saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <SectionHeader title="Settings" />

      {error && <Notice tone="error">{error}</Notice>}

      {isLoading ? (
        <LoadingRows label="Loading settings" />
      ) : settings ? (
        <form onSubmit={handleSave} className="max-w-2xl space-y-8">
          <div>
            <label htmlFor="default-sender" className="label">Default X account</label>
            <select
              id="default-sender"
              value={settings.defaultSenderAccountId ?? ""}
              onChange={(e) => setSettings({ ...settings, defaultSenderAccountId: e.target.value || null })}
              className="field mt-2"
            >
              <option value="">First connected account</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>@{acc.username}</option>
              ))}
            </select>
            <p className="hint">Selected for you when you create a campaign.</p>
          </div>

          <div className="grid gap-8 sm:grid-cols-2">
            <div>
              <label htmlFor="pacing" className="label">Seconds between messages</label>
              <input
                id="pacing"
                type="number"
                min={0.5}
                max={60}
                step={0.1}
                value={settings.sendPacingMs / 1000}
                onChange={(e) => setSettings({ ...settings, sendPacingMs: Math.round(Number(e.target.value) * 1000) })}
                className="field mt-2"
              />
              <p className="hint">X accepts 15 messages every 15 minutes per account. Campaigns wait for the next window on their own.</p>
            </div>
            <div>
              <label htmlFor="schedule-delay" className="label">Default start delay, in minutes</label>
              <input
                id="schedule-delay"
                type="number"
                min={0}
                max={10080}
                step={5}
                value={settings.defaultScheduleDelayMinutes}
                onChange={(e) => setSettings({ ...settings, defaultScheduleDelayMinutes: Number(e.target.value) })}
                className="field mt-2"
              />
              <p className="hint">Fills in the start time when you schedule a campaign.</p>
            </div>
          </div>

          <div>
            <label htmlFor="do-not-contact" className="label">Do not contact</label>
            <textarea
              id="do-not-contact"
              rows={6}
              value={doNotContactText}
              onChange={(e) => setDoNotContactText(e.target.value)}
              placeholder={"@username\n@another"}
              className="field mt-2"
            />
            <p className="hint">
              One username per line. No campaign will message these people, including campaigns already running. Add anyone who asks you to stop.
            </p>
          </div>

          <button type="submit" disabled={isSaving} className="btn-primary">
            {isSaving ? "Saving…" : "Save settings"}
          </button>
        </form>
      ) : null}
    </div>
  );
}
