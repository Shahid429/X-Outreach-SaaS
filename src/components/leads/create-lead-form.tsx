"use client";

import { useState } from "react";

type CreateLeadFormProps = {
  onSuccess?: () => void;
};

export function CreateLeadForm({ onSuccess }: CreateLeadFormProps) {
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setIsLoading(true);

    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.replace(/^@/, "").trim(),
          displayName: displayName.trim(),
        }),
      });

      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error ?? "Failed to add lead");
      }

      setUsername("");
      setDisplayName("");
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
    <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-6">
      <div>
        <label className="block text-sm font-medium text-slate-200">X username</label>
        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="@username or username"
          required
          className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-white outline-none focus:border-emerald-400"
          disabled={isLoading}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-200">Display name (optional)</label>
        <input
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Full name (auto-filled from X if not provided)"
          className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-white outline-none focus:border-emerald-400"
          disabled={isLoading}
        />
      </div>

      {error && <p className="text-sm text-rose-300">{error}</p>}
      {success && <p className="text-sm text-emerald-300">Lead added successfully!</p>}

      <button
        type="submit"
        disabled={isLoading || !username.trim()}
        className="w-full rounded-full bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoading ? "Adding..." : "Add lead"}
      </button>
    </form>
  );
}
