"use client";

import { useState, useEffect } from "react";

type XAccount = {
  id: string;
  username: string;
  display_name: string | null;
};

type CreateCampaignFormProps = {
  onSuccess?: () => void;
};

export function CreateCampaignForm({ onSuccess }: CreateCampaignFormProps) {
  const [campaignType, setCampaignType] = useState<"template" | "custom_message">("template");
  const [name, setName] = useState("");
  const [messageTemplate, setMessageTemplate] = useState("");
  const [csvText, setCsvText] = useState("");
  const [senderAccountId, setSenderAccountId] = useState<string>("");
  const [accounts, setAccounts] = useState<XAccount[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [importedCount, setImportedCount] = useState(0);

  useEffect(() => {
    async function fetchAccounts() {
      try {
        const res = await fetch("/api/x/accounts");
        if (!res.ok) throw new Error("Failed to fetch accounts");
        const data = await res.json();
        setAccounts(data.accounts || []);
        if (data.accounts?.[0]) {
          setSenderAccountId(data.accounts[0].id);
        }
      } catch (err) {
        console.error("Failed to fetch X accounts:", err);
      }
    }
    fetchAccounts();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    
    // Prevent double submission
    if (isLoading) {
      return;
    }

    setError(null);
    setSuccess(false);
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

      // Create campaign
      const campaignRes = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          campaignType,
          messageTemplate: campaignType === "template" ? messageTemplate.trim() : "",
          senderAccountId,
        }),
      });

      if (!campaignRes.ok) {
        const body = await campaignRes.json();
        throw new Error(body.error ?? "Failed to create campaign");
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
      setImportedCount(importData.count ?? 0);

      setName("");
      setMessageTemplate("");
      setCsvText("");
      setCampaignType("template");
      setSuccess(true);
      onSuccess?.();
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label className="block text-sm font-medium text-white">Campaign type</label>
        <div className="mt-2 space-y-3">
          <label className="flex items-center space-x-3 cursor-pointer">
            <input
              type="radio"
              value="template"
              checked={campaignType === "template"}
              onChange={(e) => setCampaignType(e.target.value as "template" | "custom_message")}
              disabled={isLoading}
              className="w-4 h-4"
            />
            <div>
              <span className="text-sm font-medium text-white">Template Campaign</span>
              <p className="text-xs text-gray-400">Use same message for all recipients</p>
            </div>
          </label>
          <label className="flex items-center space-x-3 cursor-pointer">
            <input
              type="radio"
              value="custom_message"
              checked={campaignType === "custom_message"}
              onChange={(e) => setCampaignType(e.target.value as "template" | "custom_message")}
              disabled={isLoading}
              className="w-4 h-4"
            />
            <div>
              <span className="text-sm font-medium text-white">Custom Message Campaign</span>
              <p className="text-xs text-gray-400">Each recipient gets a custom message from CSV</p>
            </div>
          </label>
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-white">X Account to send from</label>
        <select
          value={senderAccountId}
          onChange={(e) => setSenderAccountId(e.target.value)}
          required
          className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-gray-500 outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20 disabled:opacity-50"
          disabled={isLoading || accounts.length === 0}
        >
          <option value="">Select an account...</option>
          {accounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              @{acc.username} {acc.display_name ? `(${acc.display_name})` : ""}
            </option>
          ))}
        </select>
        {accounts.length === 0 && (
          <p className="mt-1.5 text-xs text-red-400">No X accounts connected. Connect one first.</p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-white">Campaign name</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Q4 AI Founders Outreach"
          required
          className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-gray-500 outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20 disabled:opacity-50"
          disabled={isLoading}
        />
      </div>

      {campaignType === "template" && (
        <div>
          <label className="block text-sm font-medium text-white">Message template</label>
          <textarea
            value={messageTemplate}
            onChange={(e) => setMessageTemplate(e.target.value)}
            placeholder="Hello {{display_name}},&#10;&#10;I came across your profile and wanted to connect."
            required
            rows={4}
            className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-gray-500 outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20 disabled:opacity-50 resize-none"
            disabled={isLoading}
          />
          <p className="mt-1.5 text-xs text-gray-400">Available vars: <code className="text-orange-400 font-mono">{"{{username}}"}</code>, <code className="text-orange-400 font-mono">{"{{display_name}}"}</code></p>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-white">
          {campaignType === "template" ? "CSV leads (paste here)" : "CSV with custom messages (paste here)"}
        </label>
        <textarea
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={
            campaignType === "template"
              ? "username,display_name,x_url\nfounder1,John Founder,https://x.com/founder1\nfounder2,Jane Builder,https://x.com/founder2"
              : "username,custom_SMS\nuser1,\"Hey! I loved your latest AI content!\"\nuser2,\"Hi there, wanted to discuss a partnership.\""
          }
          rows={5}
          className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 font-mono text-sm text-white placeholder-gray-500 outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20 disabled:opacity-50 resize-none"
          disabled={isLoading}
        />
        <p className="mt-1.5 text-xs text-gray-400">
          {campaignType === "template"
            ? "Format: username,display_name,x_url (1 row per lead)"
            : "Format: username,custom_SMS (1 row per lead, max 5000 chars per message)"}
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-sm text-emerald-300">
          Campaign created! {importedCount > 0 && `${importedCount} leads imported.`}
        </div>
      )}

      <button
        type="submit"
        disabled={isLoading || !name.trim() || (campaignType === "template" && !messageTemplate.trim()) || !senderAccountId || !csvText.trim()}
        className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isLoading ? "Creating..." : "Create campaign with leads"}
      </button>
    </form>
  );
}
