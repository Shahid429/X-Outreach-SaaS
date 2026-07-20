"use client";

import { useState } from "react";

type UnlockFormProps = {
  next: string;
};

export function UnlockForm({ next }: UnlockFormProps) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: "Something went wrong." }));
        setError(body.error ?? "Something went wrong.");
        setLoading(false);
        return;
      }

      // A full navigation (rather than router.push) so the browser sends the
      // freshly-set cookie on the next request and middleware re-evaluates cleanly.
      window.location.href = next;
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password"
        autoFocus
        required
        className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-4 text-lg text-white placeholder:text-gray-500 focus:border-orange-500 focus:outline-none"
      />

      <button
        type="submit"
        disabled={loading || !password}
        className="mt-4 inline-flex w-full items-center justify-center rounded-lg bg-orange-500 px-6 py-4 text-lg font-semibold text-white transition hover:bg-orange-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "Checking..." : "Unlock"}
      </button>

      {error ? (
        <div className="mt-6 rounded-lg border border-orange-300/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-100">
          {error}
        </div>
      ) : null}
    </form>
  );
}
