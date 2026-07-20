"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "../../../components/layout/sidebar";
import { TopNav } from "../../../components/layout/top-nav";
import { SectionHeader } from "../../../components/dashboard/section-header";
import { ConfirmDialog } from "../../../components/ui/confirm-dialog";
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
};

function TokenStatusBadge({ status }: { status: XAccount["token_status"] }) {
  const styles: Record<XAccount["token_status"], string> = {
    valid: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    expiring: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    expired: "bg-red-500/20 text-red-300 border-red-500/30",
    unknown: "bg-slate-500/20 text-slate-300 border-slate-500/30",
    disconnected: "bg-gray-700/40 text-gray-400 border-gray-600/40",
  };
  const labels: Record<XAccount["token_status"], string> = {
    valid: "Connected",
    expiring: "Expiring soon",
    expired: "Expired",
    unknown: "Unknown",
    disconnected: "Disconnected",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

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
    <div className="flex min-h-screen bg-black">
      <Sidebar />

      <main className="ml-64 flex-1 flex flex-col">
        <TopNav />

        <div className="mt-20 flex-1 overflow-auto">
          <div className="p-8">
            <div className="flex items-center justify-between">
              <SectionHeader
                title="X Accounts"
                description="Connect and manage your X accounts"
              />
              <a
                href="/api/x/auth/start"
                className="rounded-lg bg-gradient-to-r from-orange-500 to-orange-600 px-6 py-2 font-medium text-white hover:from-orange-600 hover:to-orange-700 transition"
              >
                Connect account
              </a>
            </div>

            {error && (
              <div className="mt-8 rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-red-300">
                {error}
              </div>
            )}

            {isLoading ? (
              <div className="mt-8 text-center text-gray-400">Loading accounts...</div>
            ) : accounts.length === 0 ? (
              <div className="mt-8 rounded-lg border border-white/10 bg-white/5 p-8 text-center">
                <p className="text-gray-400 mb-4">No X accounts connected yet</p>
                <a
                  href="/api/x/auth/start"
                  className="inline-block rounded-lg border border-orange-500 px-4 py-2 text-orange-500 hover:bg-orange-500/10 transition"
                >
                  Connect your first account
                </a>
              </div>
            ) : (
              <div className="mt-8 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-white/10">
                    <tr>
                      <th className="px-6 py-3 text-left font-semibold text-gray-300">Account</th>
                      <th className="px-6 py-3 text-left font-semibold text-gray-300">Status</th>
                      <th className="px-6 py-3 text-center font-semibold text-gray-300">Campaigns</th>
                      <th className="px-6 py-3 text-left font-semibold text-gray-300">Connected</th>
                      <th className="px-6 py-3 text-right font-semibold text-gray-300">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {accounts.map((account) => (
                      <tr key={account.id} className="hover:bg-white/5 transition">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            {account.profile_image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={account.profile_image}
                                alt=""
                                className="h-8 w-8 rounded-full"
                              />
                            ) : (
                              <div className="h-8 w-8 rounded-full bg-white/10" />
                            )}
                            <div>
                              <p className="font-medium text-white">@{account.username}</p>
                              {account.display_name && (
                                <p className="text-xs text-gray-500">{account.display_name}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <TokenStatusBadge status={account.token_status} />
                        </td>
                        <td className="px-6 py-4 text-center text-gray-400">{account.campaign_count}</td>
                        <td className="px-6 py-4 text-gray-400">
                          {new Date(account.created_at).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 text-right">
                          {account.is_active ? (
                            <button
                              onClick={() => setPendingDisconnect(account)}
                              disabled={disconnectingId === account.id}
                              className="rounded px-3 py-1 bg-red-600/20 text-red-400 border border-red-600/30 text-xs font-medium hover:bg-red-600/30 transition disabled:opacity-50"
                            >
                              {disconnectingId === account.id ? "Disconnecting..." : "Disconnect"}
                            </button>
                          ) : (
                            <a
                              href="/api/x/auth/start"
                              className="rounded px-3 py-1 bg-orange-600/20 text-orange-300 border border-orange-600/30 text-xs font-medium hover:bg-orange-600/30 transition"
                              title="Reconnecting will find and reactivate this same X account"
                            >
                              Reconnect
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>

      <ConfirmDialog
        open={pendingDisconnect !== null}
        title="Disconnect account?"
        message={
          pendingDisconnect
            ? `Disconnect @${pendingDisconnect.username}? Campaigns using it as a sender will need a new sender account before they can send again. Its send history is kept.`
            : ""
        }
        confirmLabel="Disconnect"
        danger
        loading={disconnectingId !== null}
        onConfirm={handleDisconnect}
        onCancel={() => setPendingDisconnect(null)}
      />
    </div>
  );
}
