"use client";

import { useEffect, useState } from "react";

type MessageRecord = {
  id: string;
  lead_username: string;
  lead_display_name: string;
  message_content: string;
  status: string;
  sent_at: string | null;
  error: string | null;
  dm_event_id: string | null;
};

type MessageHistoryProps = {
  campaignId: string;
};

export function MessageHistory({ campaignId }: MessageHistoryProps) {
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchMessageHistory() {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/campaigns/${campaignId}/messages`);
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to fetch message history");
      }
      const data = await res.json();
      setMessages(data.messages || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load message history");
      setMessages([]);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    fetchMessageHistory();
    const interval = setInterval(fetchMessageHistory, 15000); // Refresh every 15s
    return () => clearInterval(interval);
  }, [campaignId]);

  if (messages.length === 0 && !isLoading) {
    return (
      <section className="space-y-6">
        <h2 className="text-lg font-semibold text-white">Message History</h2>
        <div className="rounded-lg border border-white/10 bg-white/5 p-8 text-center">
          <p className="text-sm text-gray-400">No messages sent yet</p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Message History</h2>
        <button
          onClick={fetchMessageHistory}
          disabled={isLoading}
          className="text-xs text-gray-400 hover:text-white disabled:opacity-50 transition"
        >
          {isLoading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4">
          <p className="text-sm text-red-300">{error}</p>
        </div>
      )}

      <div className="space-y-4">
        {messages.slice(0, 10).map((msg) => (
          <div
            key={msg.id}
            className="rounded-lg border border-white/10 bg-white/5 p-6 hover:bg-white/10 transition"
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <p className="text-sm font-medium text-orange-400">
                  To: @{msg.lead_username}
                </p>
                <p className="text-xs text-gray-400">{msg.lead_display_name}</p>
              </div>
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
            </div>

            <div className="bg-black/30 rounded-lg p-4 mb-4 border border-white/5">
              <p className="text-sm text-gray-200 whitespace-pre-wrap">{msg.message_content}</p>
            </div>

            <div className="grid grid-cols-3 gap-4 text-xs">
              <div>
                <p className="text-gray-400">Sent At</p>
                <p className="text-white font-medium">
                  {msg.sent_at
                    ? new Date(msg.sent_at).toLocaleString()
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-gray-400">Event ID</p>
                <p className="text-white font-mono text-xs">
                  {msg.dm_event_id ? msg.dm_event_id.slice(0, 16) + "..." : "—"}
                </p>
              </div>
              <div>
                <p className="text-gray-400">Error</p>
                <p className="text-red-300 text-xs line-clamp-1">
                  {msg.error || "—"}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {messages.length > 10 && (
        <div className="text-center">
          <p className="text-xs text-gray-400">
            Showing 10 of {messages.length} messages
          </p>
        </div>
      )}
    </section>
  );
}
