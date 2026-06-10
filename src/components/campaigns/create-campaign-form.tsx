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

      if (!messageTemplate.trim()) {
        throw new Error("Message template is required");
      }

      // Create campaign
      const campaignRes = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          messageTemplate: messageTemplate.trim(),
          senderAccountId,
        }),
      });

      if (!campaignRes.ok) {
        const body = await campaignRes.json();
        throw new Error(body.error ?? "Failed to create campaign");
      }

      const campaignData = await campaignRes.json();
      const campaignId = campaignData.campaign.id;

      // Import leads if CSV provided
      let leadCount = 0;
      if (csvText.trim()) {
        const importRes = await fetch("/api/leads/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ csvText: csvText.trim(), campaignId }),
        });

        if (!importRes.ok) {
          const body = await importRes.json();
          throw new Error(body.error ?? "Failed to import leads");
        }

        const importData = await importRes.json();
        leadCount = importData.count ?? 0;
      }

      setName("");
      setMessageTemplate("");
      setCsvText("");
      setImportedCount(leadCount);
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

      <div>
        <label className="block text-sm font-medium text-white">CSV leads (paste here)</label>
        <textarea
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder="username,display_name,x_url&#10;founder1,John Founder,https://x.com/founder1&#10;founder2,Jane Builder,https://x.com/founder2"
          rows={5}
          className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 font-mono text-sm text-white placeholder-gray-500 outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20 disabled:opacity-50 resize-none"
          disabled={isLoading}
        />
        <p className="mt-1.5 text-xs text-gray-400">Format: username,display_name,x_url (1 row per lead, CSV required)</p>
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
        disabled={isLoading || !name.trim() || !messageTemplate.trim() || !senderAccountId}
        className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isLoading ? "Creating..." : "Create campaign with leads"}
      </button>
    </form>
  );
}
