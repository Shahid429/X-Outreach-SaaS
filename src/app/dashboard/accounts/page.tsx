"use client";

import { useEffect, useState } from "react";
import { SectionHeader } from "../../../components/dashboard/section-header";
import { ConfirmDialog } from "../../../components/ui/confirm-dialog";
import { EmptyState, LoadingRows } from "../../../components/ui/empty-state";
import { Notice } from "../../../components/ui/notice";
import { useToast } from "../../../components/ui/toast";

type XAccount = {
  id: string;
  x_user_id: string;
  username: string;
  display_name: string | null;
  profile_image: string | null;
  created_at: string;
  is_active: boolean;
  token_status: "valid" | "expiring" | "expired" | "unknown" | "disconnected";
  campaign_count: number;
  /** Connected before X Chat support, so it can't send encrypted messages yet. */
  needs_reconnect: boolean;
};

const TOKEN_STATUS: Record<XAccount["token_status"], { label: string; style: string }> = {
  valid: { label: "Connected", style: "bg-good/10 text-good" },
  // Access tokens last about two hours and are renewed automatically before each send.
  expiring: { label: "Connected", style: "bg-good/10 text-good" },
  expired: { label: "Renews on next send", style: "bg-ink/5 text-mute" },
  unknown: { label: "Unknown", style: "bg-ink/5 text-mute" },
  disconnected: { label: "Disconnected", style: "bg-bad/10 text-bad" },
};

export default function AccountsPage() {
  const toast = useToast();
  const [accounts, setAccounts] = useState<XAccount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);
  const [pendingDisconnect, setPendingDisconnect] = useState<XAccount | null>(null);

  async function fetchAccounts() {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/x/accounts");
      if (!res.ok) throw new Error("Failed to fetch accounts");
      const data = await res.json();
      setAccounts(data.accounts ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load accounts");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    fetchAccounts();
  }, []);

  async function handleDisconnect() {
    if (!pendingDisconnect) return;
    const account = pendingDisconnect;
    setDisconnectingId(account.id);
    try {
      const res = await fetch(`/api/x/accounts/${account.id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error ?? "Failed to disconnect account");
      }
      toast.success(`@${account.username} disconnected.`);
      setPendingDisconnect(null);
      await fetchAccounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to disconnect account");
    } finally {
      setDisconnectingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <SectionHeader
        title="X accounts"
        description="Campaigns send from the accounts you connect here."
        action={<a href="/api/x/auth/start" className="btn-primary">Connect account</a>}
      />

      {error && <Notice tone="error">{error}</Notice>}
      {accounts.some((account) => account.needs_reconnect) && (
        <Notice tone="warning">
          X is moving conversations to encrypted X Chat. Reconnect the marked accounts so they can keep messaging
          people who have switched. When X asks, sign in as the account you&apos;re reconnecting.
        </Notice>
      )}

      {isLoading ? (
        <LoadingRows rows={2} label="Loading accounts" />
      ) : accounts.length === 0 ? (
        !error && (
          <EmptyState
            title="No X accounts connected"
            description="Connect the account you want to send from. X will ask you to approve reading your profile, and reading and sending messages."
            action={<a href="/api/x/auth/start" className="btn-primary">Connect account</a>}
          />
        )
      ) : (
        <ul className="panel divide-y">
          {accounts.map((account) => {
            const status = account.needs_reconnect
              ? { label: "Reconnect for X Chat", style: "bg-warn/10 text-warn" }
              : TOKEN_STATUS[account.token_status];
            return (
              <li key={account.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                  {account.profile_image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={account.profile_image} alt="" className="h-10 w-10 rounded-full" />
                  ) : (
                    <span className="h-10 w-10 rounded-full bg-line" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{account.display_name ?? account.username}</p>
                    <p className="truncate text-sm text-mute">@{account.username}</p>
                  </div>
                </div>
                <span className={`rounded px-2 py-0.5 text-[13px] font-medium ${status.style}`}>{status.label}</span>
                <span className="text-sm text-mute">
                  {account.campaign_count === 1 ? "1 campaign" : `${account.campaign_count} campaigns`}
                </span>
                {(account.needs_reconnect || !account.is_active) && (
                  <a href="/api/x/auth/start" className="btn-secondary btn-sm">Reconnect</a>
                )}
                {account.is_active && (
                  <button
                    type="button"
                    onClick={() => setPendingDisconnect(account)}
                    disabled={disconnectingId === account.id}
                    className="btn-secondary btn-sm"
                  >
                    Disconnect
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={pendingDisconnect !== null}
        title={`Disconnect @${pendingDisconnect?.username ?? ""}?`}
        message="Campaigns that send from this account will stop sending until you choose another one. Message history is kept."
        confirmLabel="Disconnect"
        danger
        loading={disconnectingId !== null}
        onConfirm={handleDisconnect}
        onCancel={() => setPendingDisconnect(null)}
      />
    </div>
  );
}
