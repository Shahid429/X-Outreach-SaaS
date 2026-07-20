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
import { Sidebar } from "../../../components/layout/sidebar";
import { TopNav } from "../../../components/layout/top-nav";
import { SectionHeader } from "../../../components/dashboard/section-header";

type AnalyticsSummary = {
  connectedAccounts: number;
  campaigns: number;
  leads: number;
  jobs: number;
  messagesSent: number;
  messagesFailed: number;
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

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/5 p-4">
      <p className="text-xs text-gray-400">{label}</p>
      <p className="mt-2 text-2xl font-bold text-white">{value}</p>
    </div>
  );
}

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

  const successRate =
    summary && summary.leads > 0 ? Math.round((summary.messagesSent / summary.leads) * 100) : 0;

  return (
    <div className="flex min-h-screen bg-black">
      <Sidebar />

      <main className="ml-64 flex-1 flex flex-col">
        <TopNav />

        <div className="mt-20 flex-1 overflow-auto">
          <div className="p-8 space-y-8">
            <SectionHeader
              title="Analytics"
              description="Campaign performance and insights"
            />

            {error && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-red-300">
                {error}
              </div>
            )}

            {isLoading ? (
              <div className="text-center text-gray-400">Loading analytics...</div>
            ) : (
              <>
                <section className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
                  <StatCard label="Connected accounts" value={summary?.connectedAccounts ?? 0} />
                  <StatCard label="Campaigns" value={summary?.campaigns ?? 0} />
                  <StatCard label="Leads" value={summary?.leads ?? 0} />
                  <StatCard label="Messages sent" value={summary?.messagesSent ?? 0} />
                  <StatCard label="Messages failed" value={summary?.messagesFailed ?? 0} />
                  <StatCard label="Success rate" value={`${successRate}%`} />
                </section>

                <section className="rounded-lg border border-white/10 bg-white/5 p-6">
                  <h2 className="mb-4 text-lg font-semibold text-white">Sends over the last 30 days</h2>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={series}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                        <XAxis
                          dataKey="date"
                          tick={{ fill: "#9ca3af", fontSize: 11 }}
                          tickFormatter={(value: string) => value.slice(5)}
                          minTickGap={20}
                        />
                        <YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} allowDecimals={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0a0a0a",
                            border: "1px solid rgba(255,255,255,0.1)",
                            borderRadius: 8,
                            fontSize: 12,
                          }}
                          labelStyle={{ color: "#e5e7eb" }}
                        />
                        <Line type="monotone" dataKey="sent" name="Sent" stroke="#34d399" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="failed" name="Failed" stroke="#f87171" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="blocked" name="Blocked" stroke="#fbbf24" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="rounded-lg border border-white/10 bg-white/5 overflow-hidden">
                  <div className="border-b border-white/10 px-6 py-4">
                    <h2 className="font-semibold text-white">Recent Activity</h2>
                  </div>
                  {recent.length === 0 ? (
                    <div className="p-6 text-center text-gray-400">No messages sent yet</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-white/10">
                            <th className="px-6 py-3 text-left font-medium text-gray-300">Campaign</th>
                            <th className="px-6 py-3 text-left font-medium text-gray-300">Lead</th>
                            <th className="px-6 py-3 text-left font-medium text-gray-300">Status</th>
                            <th className="px-6 py-3 text-left font-medium text-gray-300">When</th>
                          </tr>
                        </thead>
                        <tbody>
                          {recent.map((msg) => (
                            <tr key={msg.id} className="border-b border-white/5">
                              <td className="px-6 py-3 text-white">{msg.campaign_name}</td>
                              <td className="px-6 py-3 text-white">@{msg.lead_username}</td>
                              <td className="px-6 py-3">
                                <span
                                  className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${
                                    msg.status === "sent"
                                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                                      : msg.status === "blocked"
                                        ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                                        : "bg-red-500/20 text-red-300 border-red-500/30"
                                  }`}
                                >
                                  {msg.status}
                                </span>
                              </td>
                              <td className="px-6 py-3 text-xs text-gray-400">
                                {new Date(msg.sent_at ?? msg.created_at).toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
