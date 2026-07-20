"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "../../../components/layout/sidebar";
import { TopNav } from "../../../components/layout/top-nav";
import { SectionHeader } from "../../../components/dashboard/section-header";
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
};

export default function SettingsPage() {
  const toast = useToast();
  const [accounts, setAccounts] = useState<XAccount[]>([]);
  const [settings, setSettings] = useState<UserSettings | null>(null);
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
        body: JSON.stringify(settings),
      });
      if (!res.ok) {
        const body = await res.json();
        const detailText = Array.isArray(body.details) ? `: ${body.details.join(", ")}` : "";
        throw new Error((body.error ?? "Failed to save settings") + detailText);
      }
      const data = await res.json();
      setSettings(data.settings);
      toast.success("Settings saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-black">
      <Sidebar />

      <main className="ml-64 flex-1 flex flex-col">
        <TopNav />

        <div className="mt-20 flex-1 overflow-auto">
          <div className="p-8">
            <SectionHeader
              title="Settings"
              description="Defaults applied when creating and running campaigns"
            />

            {error && (
              <div className="mt-8 rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-red-300">
                {error}
              </div>
            )}

            {isLoading || !settings ? (
              <div className="mt-8 text-center text-gray-400">Loading settings...</div>
            ) : (
              <form onSubmit={handleSave} className="mt-8 max-w-xl space-y-6">
                <div className="rounded-lg border border-white/10 bg-white/5 p-6 space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-white">Default sender account</label>
                    <select
                      value={settings.defaultSenderAccountId ?? ""}
                      onChange={(e) =>
                        setSettings({ ...settings, defaultSenderAccountId: e.target.value || null })
                      }
                      className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-white outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20"
                    >
                      <option value="">No default (use first connected account)</option>
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          @{acc.username} {acc.display_name ? `(${acc.display_name})` : ""}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-xs text-gray-400">
                      Pre-selected automatically when creating a new campaign.
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-white">Send pacing (ms between DMs)</label>
                    <input
                      type="number"
                      min={500}
                      max={60000}
                      step={100}
                      value={settings.sendPacingMs}
                      onChange={(e) =>
                        setSettings({ ...settings, sendPacingMs: Number(e.target.value) })
                      }
                      className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-white outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20"
                    />
                    <p className="mt-1.5 text-xs text-gray-400">
                      How long the sender waits between each DM within a running campaign. Default 1200ms (~1/sec). Range: 500–60000ms.
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-white">Default schedule delay (minutes)</label>
                    <input
                      type="number"
                      min={0}
                      max={10080}
                      step={5}
                      value={settings.defaultScheduleDelayMinutes}
                      onChange={(e) =>
                        setSettings({ ...settings, defaultScheduleDelayMinutes: Number(e.target.value) })
                      }
                      className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-white outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20"
                    />
                    <p className="mt-1.5 text-xs text-gray-400">
                      When you enable scheduling on a new campaign, its start time is pre-filled to this many minutes from now. Range: 0–10080 (7 days).
                    </p>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-lg bg-gradient-to-r from-orange-500 to-orange-600 px-6 py-2 font-medium text-white hover:from-orange-600 hover:to-orange-700 transition disabled:opacity-50"
                >
                  {isSaving ? "Saving..." : "Save settings"}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
