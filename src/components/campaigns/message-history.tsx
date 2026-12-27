"use client";

import { useCallback, useEffect, useState } from "react";
import { LocalTime } from "../ui/local-time";
import { Notice } from "../ui/notice";
import { StatusBadge } from "../ui/status-badge";

const VISIBLE = 10;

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
  const [error, setError] = useState<string | null>(null);

  const fetchMessageHistory = useCallback(async () => {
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
    }
  }, [campaignId]);

  useEffect(() => {
    fetchMessageHistory();
    const interval = setInterval(fetchMessageHistory, 15000); // Refresh every 15s
    return () => clearInterval(interval);
  }, [fetchMessageHistory]);

  // Nothing sent yet: the leads table above already says so.
  if (messages.length === 0 && !error) return null;

  return (
    <section>
      <h2 className="text-lg font-semibold">Latest messages</h2>
      <div className="mt-3">
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          <ul className="panel divide-y">
            {messages.slice(0, VISIBLE).map((msg) => (
              <li key={msg.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-semibold">@{msg.lead_username}</span>
                  <StatusBadge kind="lead" status={msg.status} />
                  {msg.sent_at && <span className="ml-auto text-mute"><LocalTime value={msg.sent_at} /></span>}
                </div>
                <p className="mt-2 line-clamp-3 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-mute">{msg.message_content}</p>
                {msg.error && <p className="mt-2 text-sm text-bad">{msg.error}</p>}
              </li>
            ))}
          </ul>
        )}
        {messages.length > VISIBLE && (
          <p className="mt-3 text-[13px] text-mute">Showing the latest {VISIBLE} of {messages.length}. Export the campaign to see all of them.</p>
        )}
      </div>
    </section>
  );
}
