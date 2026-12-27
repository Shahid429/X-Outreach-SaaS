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
    <form onSubmit={handleSubmit}>
      <label htmlFor="workspace-password" className="text-sm font-medium">
        Password
      </label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row">
        <input
          id="workspace-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          autoFocus
          required
          aria-describedby={error ? "unlock-error" : undefined}
          className="h-12 w-full rounded-md border border-white/25 bg-ink-raised px-4 text-base text-bone focus:border-lime focus:outline-none focus:ring-1 focus:ring-lime"
        />
        <button type="submit" disabled={loading || !password} className="btn-primary h-12 px-6 text-base">
          {loading ? "Checking…" : "Unlock"}
        </button>
      </div>
      {error ? (
        <p id="unlock-error" role="alert" className="mt-4 border-l-4 border-[#ff7a70] bg-ink-raised px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}
    </form>
  );
}
