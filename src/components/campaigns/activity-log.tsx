"use client";

import { useEffect, useState } from "react";

type ActivityEvent = {
  id: string;
  event_type: string;
  message: string;
  created_at: string;
};

export function ActivityLog({ campaignId }: { campaignId: string }) {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchEvents() {
      try {
        const res = await fetch(`/api/campaigns/${campaignId}/activity`);
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setEvents(data.events ?? []);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    fetchEvents();
    const interval = setInterval(fetchEvents, 15000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [campaignId]);

  return (
    <section className="rounded-lg border border-white/10 bg-white/5 p-6">
      <h2 className="text-lg font-semibold text-white mb-4">Activity Log</h2>
      {isLoading ? (
        <p className="text-sm text-gray-400">Loading...</p>
      ) : events.length === 0 ? (
        <p className="text-sm text-gray-400">No activity recorded yet.</p>
      ) : (
        <ul className="space-y-3">
          {events.map((event) => (
            <li key={event.id} className="flex items-start justify-between gap-4 text-sm">
              <span className="text-gray-300">{event.message}</span>
              <span className="shrink-0 text-xs text-gray-500">
                {new Date(event.created_at).toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
