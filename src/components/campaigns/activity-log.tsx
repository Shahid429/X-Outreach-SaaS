"use client";

import { useEffect, useState } from "react";
import { LocalTime } from "../ui/local-time";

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

  if (isLoading || events.length === 0) return null;

  return (
    <section>
      <h2 className="text-lg font-semibold">Activity</h2>
      <ul className="mt-3 divide-y border-y">
        {events.map((event) => (
          <li key={event.id} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3 text-sm">
            <span>{event.message}</span>
            <span className="text-mute"><LocalTime value={event.created_at} /></span>
          </li>
        ))}
      </ul>
    </section>
  );
}
