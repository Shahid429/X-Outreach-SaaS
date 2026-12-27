"use client";

import { useState, useEffect } from "react";
import Papa from "papaparse";
import { renderTemplate } from "../../lib/campaign/template";
import { Notice } from "../ui/notice";
import { useToast } from "../ui/toast";

const MAX_LEADS = 200;
// X pay-per-use list prices, December 2026: $0.010 per user lookup + $0.015 per DM sent.
const COST_PER_LEAD_USD = 0.025;
// X accepts 15 DMs per 15 minutes per account.
const DMS_PER_WINDOW = 15;

const MESSAGE_TYPES = [
  { value: "template", label: "Same message", detail: "One message, personalized with names." },
  { value: "custom_message", label: "Different per person", detail: "Each lead's message comes from your CSV." },
] as const;

function parseRows(csvText: string): string[][] {
  return Papa.parse<string[]>(csvText.trim(), { skipEmptyLines: true }).data;
}

function countLeads(csvText: string): number {
  if (!csvText.trim()) return 0;
  const rows = parseRows(csvText);
  const hasHeader = /user|handle/i.test(rows[0]?.[0] ?? "") && rows.length > 1;
  return hasHeader ? rows.length - 1 : rows.length;
}

function firstCustomMessage(csvText: string): string {
  if (!csvText.trim()) return "";
  return parseRows(csvText)[1]?.[1] ?? "";
}

function sendingTime(leads: number): string {
  const waits = Math.ceil(leads / DMS_PER_WINDOW) - 1;
  if (waits === 0) return "A few minutes";
  const minutes = waits * 15;
  if (minutes < 60) return `${minutes} minutes`;
  const hours = Math.round((minutes / 60) * 10) / 10;
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

type XAccount = {
  id: string;
  username: string;
  display_name: string | null;
  is_active: boolean;
};

type CreateCampaignFormProps = {
  onSuccess?: () => void;
};

function toLocalDatetimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function CreateCampaignForm({ onSuccess }: CreateCampaignFormProps) {
  const [campaignType, setCampaignType] = useState<"template" | "custom_message">("template");
  const [name, setName] = useState("");
  const [messageTemplate, setMessageTemplate] = useState("");
  const [csvText, setCsvText] = useState("");
  const [senderAccountId, setSenderAccountId] = useState<string>("");
  const [accounts, setAccounts] = useState<XAccount[]>([]);
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleAt, setScheduleAt] = useState<string>("");
  const [defaultScheduleDelayMinutes, setDefaultScheduleDelayMinutes] = useState(0);
  const [delaySeconds, setDelaySeconds] = useState(1.2);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountsLoaded, setAccountsLoaded] = useState(false);
  const [optedIn, setOptedIn] = useState(false);
  const toast = useToast();

  useEffect(() => {
    async function fetchAccountsAndSettings() {
      try {
        const [accountsRes, settingsRes] = await Promise.all([
          fetch("/api/x/accounts"),
          fetch("/api/settings"),
        ]);

        const accountsData = accountsRes.ok ? await accountsRes.json() : { accounts: [] };
        const fetchedAccounts = ((accountsData.accounts ?? []) as XAccount[]).filter((a) => a.is_active);
        setAccounts(fetchedAccounts);
        setAccountsLoaded(true);

        const settingsData = settingsRes.ok ? await settingsRes.json() : { settings: null };
        const defaultSenderAccountId: string | null = settingsData.settings?.defaultSenderAccountId ?? null;
        const delayMinutes: number = settingsData.settings?.defaultScheduleDelayMinutes ?? 0;
        setDefaultScheduleDelayMinutes(delayMinutes);
        const pacingMs: number = settingsData.settings?.sendPacingMs ?? 1200;
        setDelaySeconds(Math.round((pacingMs / 1000) * 10) / 10);

        const preferredAccount =
          (defaultSenderAccountId && fetchedAccounts.find((a) => a.id === defaultSenderAccountId)) ??
          fetchedAccounts[0];
        if (preferredAccount) {
          setSenderAccountId(preferredAccount.id);
        }
      } catch (err) {
        console.error("Failed to fetch accounts/settings:", err);
      }
    }
    fetchAccountsAndSettings();
  }, []);

  function handleToggleSchedule(enabled: boolean) {
    setScheduleEnabled(enabled);
    if (enabled && !scheduleAt) {
      const prefillDate = new Date(Date.now() + defaultScheduleDelayMinutes * 60_000);
      setScheduleAt(toLocalDatetimeInputValue(prefillDate));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    // Prevent double submission
    if (isLoading) {
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      if (!senderAccountId) {
        throw new Error("Please select an X account to send from");
      }

      if (!name.trim()) {
        throw new Error("Campaign name is required");
      }

      if (campaignType === "template" && !messageTemplate.trim()) {
        throw new Error("Message template is required");
      }

      if (!csvText.trim()) {
        throw new Error("CSV leads are required");
      }

      if (scheduleEnabled && !scheduleAt) {
        throw new Error("Choose a date and time to schedule this campaign");
      }

      // Create campaign
      const campaignRes = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          campaignType,
          messageTemplate: campaignType === "template" ? messageTemplate.trim() : "",
          senderAccountId,
          scheduleAt: scheduleEnabled && scheduleAt ? new Date(scheduleAt).toISOString() : null,
          sendDelayMs: Math.round(delaySeconds * 1000),
          recipientsOptedIn: optedIn,
        }),
      });

      if (!campaignRes.ok) {
        const body = await campaignRes.json();
        const detailText = Array.isArray(body.details) ? `: ${body.details.join(", ")}` : "";
        throw new Error((body.error ?? "Failed to create campaign") + detailText);
      }

      const campaignData = await campaignRes.json();
      const campaignId = campaignData.campaign.id;

      // Import leads
      const importEndpoint = campaignType === "custom_message" ? "/api/leads/import-custom" : "/api/leads/import";
      const importRes = await fetch(importEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText: csvText.trim(), campaignId }),
      });

      if (!importRes.ok) {
        const body = await importRes.json();
        const errorMsg = body.error || "Failed to import leads";
        const details = body.details ? `\n${body.details}` : "";
        const validationErrors = body.validation_errors?.length > 0
          ? `\n\nValidation errors:\n${body.validation_errors.slice(0, 3).join("\n")}${body.validation_errors.length > 3 ? `\n... and ${body.validation_errors.length - 3} more` : ""}`
          : "";
        throw new Error(errorMsg + details + validationErrors);
      }

      const importData = await importRes.json();
      const found = (importData.leads ?? []).filter((l: { status: string }) => l.status === "resolved").length;
      toast.success(`Campaign created. ${found} of ${importData.count ?? 0} leads can be messaged.`);
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }

  const leadCount = countLeads(csvText);
  const previewText =
    campaignType === "template"
      ? renderTemplate(messageTemplate, { username: "jordan", display_name: "Jordan Lee" })
      : firstCustomMessage(csvText);
  const sender = accounts.find((a) => a.id === senderAccountId);

  const ready =
    Boolean(name.trim() && senderAccountId && csvText.trim() && optedIn) &&
    (campaignType === "custom_message" || Boolean(messageTemplate.trim()));

  return (
    <form onSubmit={handleSubmit} className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <fieldset disabled={isLoading} className="min-w-0 space-y-8">
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor="campaign-name" className="label">Campaign name</label>
            <input
              id="campaign-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Beta waitlist, January"
              maxLength={200}
              required
              className="field mt-2"
            />
          </div>
          <div>
            <label htmlFor="campaign-sender" className="label">Send from</label>
            <select
              id="campaign-sender"
              value={senderAccountId}
              onChange={(e) => setSenderAccountId(e.target.value)}
              required
              disabled={accounts.length === 0}
              className="field mt-2"
            >
              <option value="">Choose an account</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>@{acc.username}</option>
              ))}
            </select>
            {accountsLoaded && accounts.length === 0 && (
              <p className="hint">
                No accounts connected. <a href="/api/x/auth/start" className="link text-ink">Connect one</a> first.
              </p>
            )}
          </div>
        </div>

        <fieldset>
          <legend className="label">Message</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {MESSAGE_TYPES.map((type) => (
              <label
                key={type.value}
                className={`flex cursor-pointer gap-3 rounded-md border bg-white p-3 text-sm ${
                  campaignType === type.value ? "border-ink ring-1 ring-ink" : "border-line-strong"
                }`}
              >
                <input
                  type="radio"
                  name="campaign-type"
                  value={type.value}
                  checked={campaignType === type.value}
                  onChange={() => setCampaignType(type.value)}
                  className="mt-0.5 h-4 w-4"
                />
                <span>
                  <span className="block font-semibold">{type.label}</span>
                  <span className="text-mute">{type.detail}</span>
                </span>
              </label>
            ))}
          </div>
          {campaignType === "template" && (
            <>
              <textarea
                aria-label="Message text"
                value={messageTemplate}
                onChange={(e) => setMessageTemplate(e.target.value)}
                placeholder={"Hi {{display_name}}, you asked us to let you know when the beta opened. It's live today."}
                required
                rows={6}
                maxLength={5000}
                className="field mt-3 leading-6"
              />
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-mute">
                Insert
                {["display_name", "username"].map((variable) => (
                  <button
                    key={variable}
                    type="button"
                    onClick={() => setMessageTemplate((text) => `${text}{{${variable}}}`)}
                    className="rounded border border-line-strong bg-white px-2 py-0.5 text-ink hover:bg-page"
                  >
                    {variable === "username" ? "Username" : "Display name"}
                  </button>
                ))}
              </div>
            </>
          )}
        </fieldset>

        <div>
          <div className="flex items-end justify-between gap-3">
            <label htmlFor="campaign-csv" className="label">Leads</label>
            <label className="link cursor-pointer text-sm focus-within:outline focus-within:outline-2 focus-within:outline-offset-2">
              Upload a CSV
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) setCsvText(await file.text());
                }}
              />
            </label>
          </div>
          <textarea
            id="campaign-csv"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={
              campaignType === "template"
                ? "username,display_name\njordan,Jordan Lee\nsam,Sam Ortiz"
                : 'username,custom_SMS\njordan,"Hi Jordan, your invite is ready."\nsam,"Hi Sam, your invite is ready."'
            }
            rows={7}
            className="field mt-2 leading-6"
          />
          <p className="hint">
            {campaignType === "template"
              ? "Start with a header row containing username. Up to 200 leads."
              : "Start with the header row username,custom_SMS. Up to 200 leads, 500 characters per message."}
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor="campaign-delay" className="label">Seconds between messages</label>
            <input
              id="campaign-delay"
              type="number"
              value={delaySeconds}
              onChange={(e) => setDelaySeconds(Number(e.target.value))}
              min={0.5}
              max={120}
              step={0.1}
              className="field mt-2"
            />
          </div>
          <div>
            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={scheduleEnabled}
                onChange={(e) => handleToggleSchedule(e.target.checked)}
                className="h-4 w-4"
              />
              Schedule the start
            </label>
            {scheduleEnabled && (
              <>
                <input
                  type="datetime-local"
                  aria-label="Start time"
                  value={scheduleAt}
                  onChange={(e) => setScheduleAt(e.target.value)}
                  className="field mt-2"
                />
                <p className="hint">Press Start on the campaign to confirm the schedule.</p>
              </>
            )}
          </div>
        </div>

        <label className="flex gap-3 border-t pt-6 text-sm leading-6">
          <input
            type="checkbox"
            checked={optedIn}
            onChange={(e) => setOptedIn(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0"
          />
          <span>
            <span className="font-semibold">Everyone on this list agreed to get messages from this account.</span>
            <span className="block text-mute">
              X requires consent before automated messages and can suspend accounts that send without it.
            </span>
          </span>
        </label>

        {error && <Notice tone="error">{error}</Notice>}

        <button type="submit" disabled={isLoading || !ready} className="btn-primary">
          {isLoading ? "Looking up leads on X…" : "Create campaign"}
        </button>
      </fieldset>

      <aside className="space-y-6 lg:sticky lg:top-10">
        <div>
          <h2 className="text-sm font-semibold">Preview</h2>
          <div className="on-ink mt-2 rounded-lg bg-ink p-5">
            <p className="text-sm text-bone/65">From {sender ? `@${sender.username}` : "your account"}</p>
            <p className="mt-3 max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-lg rounded-bl-none bg-bone px-4 py-3 text-[15px] leading-6 text-ink">
              {previewText || "Your message appears here."}
            </p>
          </div>
        </div>
        {leadCount > 0 && (
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-mute">Leads</dt><dd className="font-semibold">{leadCount}</dd></div>
            <div className="flex justify-between"><dt className="text-mute">Shortest sending time</dt><dd className="font-semibold">{sendingTime(leadCount)}</dd></div>
            <div className="flex justify-between"><dt className="text-mute">X API cost, about</dt><dd className="font-semibold">${(leadCount * COST_PER_LEAD_USD).toFixed(2)}</dd></div>
          </dl>
        )}
        {leadCount > MAX_LEADS && <Notice tone="warning">{`Imports are limited to ${MAX_LEADS} leads. Split this list into smaller campaigns.`}</Notice>}
      </aside>
    </form>
  );
}
