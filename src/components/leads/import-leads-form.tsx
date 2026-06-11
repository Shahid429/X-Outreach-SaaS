"use client";

import { useState } from "react";

type ImportLeadsFormProps = {
  onSuccess?: (count: number) => void;
};

export function ImportLeadsForm({ onSuccess }: ImportLeadsFormProps) {
  const [csvText, setCsvText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [importedCount, setImportedCount] = useState(0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setIsLoading(true);

    try {
      const res = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csvText: csvText.trim(),
        }),
      });

      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error ?? "Failed to import leads");
      }

      const data = await res.json();
      setImportedCount(data.imported ?? data.count ?? 0);
      setCsvText("");
      setSuccess(true);
      onSuccess?.(data.imported || 0);
      setTimeout(() => setSuccess(false), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-6">
      <div>
        <label className="block text-sm font-medium text-slate-200">Import CSV</label>
        <textarea
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={`https://x.com/username1,\nhttps://x.com/username2,\nhttps://x.com/username3`}
          rows={6}
          className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 font-mono text-xs text-white outline-none focus:border-emerald-400"
          disabled={isLoading}
        />
        <p className="mt-1 text-xs text-slate-400">
          Paste X profile URLs separated by commas or newlines. Also accepts @username or plain username.
        </p>
      </div>

      {error && <p className="text-sm text-rose-300">{error}</p>}
      {success && (
        <p className="text-sm text-emerald-300">{importedCount} leads imported successfully!</p>
      )}

      <button
        type="submit"
        disabled={isLoading || !csvText.trim()}
        className="w-full rounded-full bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoading ? "Importing..." : "Import leads"}
      </button>
    </form>
  );
}
