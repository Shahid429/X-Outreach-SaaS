"use client";

import { useEffect, useState } from "react";

type Message = {
  id: string;
  campaign_id: string;
  lead_id: string;
  dm_event_id: string | null;
  status: string;
  sent_at: string | null;
  error: string | null;
  campaign_name?: string;
  lead_username?: string;
};

export function MessagesTable() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchMessages() {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/messages");
      if (!res.ok) throw new Error("Failed to fetch messages");
      const data = await res.json();
      setMessages(data.messages || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    fetchMessages();
    const interval = setInterval(fetchMessages, 10000); // Refresh every 10s
    return () => clearInterval(interval);
  }, []);

  const sent = messages.filter((m) => m.status === "sent").length;
  const failed = messages.filter((m) => m.status === "failed").length;
  const blocked = messages.filter((m) => m.status === "blocked").length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">Message Activity</h3>
        <button
          onClick={fetchMessages}
          disabled={isLoading}
          className="text-xs text-gray-400 hover:text-white disabled:opacity-50 transition"
        >
          Refresh
        </button>
      </div>

      {messages.length > 0 && (
        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-gray-400">Sent</p>
            <p className="mt-2 text-2xl font-bold text-emerald-400">{sent}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-gray-400">Failed</p>
            <p className="mt-2 text-2xl font-bold text-red-400">{failed}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-gray-400">Blocked</p>
            <p className="mt-2 text-2xl font-bold text-amber-400">{blocked}</p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {messages.length === 0 ? (
        <div className="rounded-lg border border-white/10 bg-white/5 p-8 text-center">
          <p className="text-sm text-gray-400">No messages sent yet. Start a campaign to send DMs.</p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-white/10 rounded-lg bg-white/5">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/10">
                <th className="px-6 py-3 text-left font-medium text-gray-300">Campaign</th>
                <th className="px-6 py-3 text-left font-medium text-gray-300">Lead</th>
                <th className="px-6 py-3 text-left font-medium text-gray-300">Status</th>
                <th className="px-6 py-3 text-left font-medium text-gray-300">Sent</th>
                <th className="px-6 py-3 text-left font-medium text-gray-300">Error</th>
              </tr>
            </thead>
            <tbody>
              {messages.slice(0, 20).map((msg) => (
                <tr key={msg.id} className="border-b border-white/10 hover:bg-white/10 transition">
                  <td className="px-6 py-4 text-white font-medium">{msg.campaign_name || msg.campaign_id.slice(0, 8)}</td>
                  <td className="px-6 py-4 text-white">@{msg.lead_username || msg.lead_id.slice(0, 8)}</td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex px-3 py-1 rounded-full text-xs font-medium border ${
                        msg.status === "sent"
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                          : msg.status === "failed"
                            ? "bg-red-500/20 text-red-300 border-red-500/30"
                            : msg.status === "blocked"
                              ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                              : "bg-blue-500/20 text-blue-300 border-blue-500/30"
                      }`}
                    >
                      {msg.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-gray-400">
                    {msg.sent_at
                      ? new Date(msg.sent_at).toLocaleString("en-US", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "—"}
                  </td>
                  <td className="px-6 py-4 text-xs text-gray-400" title={msg.error || ""}>
                    <span className="line-clamp-2">{msg.error || "—"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
