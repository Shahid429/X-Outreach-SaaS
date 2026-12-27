"use client";

import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SectionHeader } from "../../../components/dashboard/section-header";
import { LoadingRows } from "../../../components/ui/empty-state";
import { LocalTime } from "../../../components/ui/local-time";
import { Notice } from "../../../components/ui/notice";
import { StatusBadge } from "../../../components/ui/status-badge";

type AnalyticsSummary = {
  connectedAccounts: number;
  campaigns: number;
  leads: number;
  jobs: number;
  messagesSent: number;
  messagesFailed: number;
  messagesBlocked: number;
};

type DayPoint = { date: string; sent: number; failed: number; blocked: number };

type RecentMessage = {
  id: string;
  campaign_name: string;
  lead_username: string;
  status: string;
  sent_at: string | null;
  created_at: string;
  error: string | null;
};

function formatDay(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const SERIES = [
  { key: "sent", label: "Sent", color: "#0d0f10" },
  { key: "failed", label: "Failed", color: "#b3261e" },
  { key: "blocked", label: "Blocked", color: "#b87a14" },
] as const;

export default function AnalyticsPage() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [series, setSeries] = useState<DayPoint[]>([]);
  const [recent, setRecent] = useState<RecentMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const [summaryRes, seriesRes, messagesRes] = await Promise.all([
          fetch("/api/analytics"),
          fetch("/api/analytics/timeseries"),
          fetch("/api/messages"),
        ]);

        if (!summaryRes.ok || !seriesRes.ok || !messagesRes.ok) {
          throw new Error("Failed to load analytics");
        }

        const summaryData = await summaryRes.json();
        const seriesData = await seriesRes.json();
        const messagesData = await messagesRes.json();

        setSummary(summaryData);
        setSeries(seriesData.series ?? []);
        setRecent((messagesData.messages ?? []).slice(0, 10));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load analytics");
      } finally {
        setIsLoading(false);
      }
    }

    load();
  }, []);

  const attempted = summary ? summary.messagesSent + summary.messagesFailed + summary.messagesBlocked : 0;
  const deliveryRate = summary && attempted > 0 ? `${Math.round((summary.messagesSent / attempted) * 100)}%` : "None yet";

  return (
    <div className="space-y-10">
      <SectionHeader title="Analytics" />

      {error && <Notice tone="error">{error}</Notice>}

      {isLoading ? (
        <LoadingRows label="Loading analytics" />
      ) : summary ? (
        <>
          <dl className="grid grid-cols-2 gap-y-6 border-y py-6 sm:grid-cols-4">
            {[
              ["Delivery rate", deliveryRate],
              ["Sent", summary.messagesSent],
              ["Failed", summary.messagesFailed],
              ["Blocked", summary.messagesBlocked],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-mute">{label}</dt>
                <dd className="mt-1 text-3xl font-semibold tracking-tight">{value}</dd>
              </div>
            ))}
          </dl>

          <section>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold">Last 30 days</h2>
              <ul className="flex gap-4 text-[13px] text-mute">
                {SERIES.map((s) => (
                  <li key={s.key} className="flex items-center gap-1.5">
                    <span className="h-0.5 w-4" style={{ background: s.color }} />
                    {s.label}
                  </li>
                ))}
              </ul>
            </div>
            <div className="panel mt-3 h-72 p-4 pl-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="#e0e2da" />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "#5f635d", fontSize: 12 }}
                    tickFormatter={formatDay}
                    tickLine={false}
                    axisLine={{ stroke: "#c4c7bd" }}
                    minTickGap={32}
                  />
                  <YAxis tick={{ fill: "#5f635d", fontSize: 12 }} tickLine={false} axisLine={false} allowDecimals={false} width={44} />
                  <Tooltip
                    labelFormatter={(label) => formatDay(String(label))}
                    contentStyle={{ background: "#fff", border: "1px solid #c4c7bd", borderRadius: 6, fontSize: 13 }}
                  />
                  {SERIES.map((s) => (
                    <Line key={s.key} type="linear" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} isAnimationActive={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          {recent.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold">Latest messages</h2>
              <div className="panel relative mt-3 overflow-x-auto">
                <table className="table-base min-w-[36rem]">
                  <thead>
                    <tr><th>Lead</th><th>Campaign</th><th>Status</th><th>When</th></tr>
                  </thead>
                  <tbody>
                    {recent.map((msg) => (
                      <tr key={msg.id}>
                        <td className="font-semibold">@{msg.lead_username}</td>
                        <td className="text-mute">{msg.campaign_name}</td>
                        <td><StatusBadge kind="lead" status={msg.status} /></td>
                        <td className="whitespace-nowrap text-mute"><LocalTime value={msg.sent_at ?? msg.created_at} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
