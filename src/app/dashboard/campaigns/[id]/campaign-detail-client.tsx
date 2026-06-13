"use client";

import { useEffect, useState } from "react";

type LeadWithMessage = {
  lead_id: string;
  username: string;
  display_name: string;
  x_url: string;
  lead_status: string;
  failure_reason: string | null;
  x_user_id: string | null;
  custom_sms: string | null;
  message_status: string;
  sent_at: string | null;
  error: string | null;
  has_reply: boolean;
  job_attempts: number;
};

type CampaignDetailClientProps = {
  campaignId: string;
};

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    sent: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    failed: "bg-red-500/20 text-red-300 border-red-500/30",
    blocked: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    processing: "bg-blue-500/20 text-blue-300 border-blue-500/30 animate-pulse",
    pending: "bg-slate-500/20 text-slate-300 border-slate-500/30",
    unresolved: "bg-orange-500/20 text-orange-300 border-orange-500/30",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${styles[status] ?? "bg-slate-500/20 text-slate-300 border-slate-500/30"}`}>
      {status}
    </span>
  );
}

export default function CampaignDetailClient({ campaignId }: CampaignDetailClientProps) {
  const [leads, setLeads] = useState<LeadWithMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  async function fetchLeadsWithMessages() {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/campaigns/${campaignId}/leads`);
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to fetch leads");
      }
      const data = await res.json();
      setLeads(data.leads || []);
      setLastRefresh(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leads");
      setLeads([]);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    fetchLeadsWithMessages();
    const interval = setInterval(fetchLeadsWithMessages, 8000); // Refresh every 8s while running
    return () => clearInterval(interval);
  }, [campaignId]);

  const unresolved = leads.filter(l => !l.x_user_id).length;
  const processing = leads.filter(l => l.message_status === "processing").length;

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">Per-Lead Tracking</h2>
          {lastRefresh && (
            <p className="text-xs text-slate-500">
              Last updated {lastRefresh.toLocaleTimeString()} · auto-refreshes every 8s
            </p>
          )}
        </div>
        <button
          onClick={fetchLeadsWithMessages}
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

      {unresolved > 0 && (
        <div className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-200">
          <span className="font-semibold">⚠ {unresolved} lead{unresolved > 1 ? "s" : ""} unresolved</span>
          {" "}— username lookup failed. These leads will be skipped when sending. Check the Error column for details.
        </div>
      )}

      {processing > 0 && (
        <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-200 animate-pulse">
          ⚡ {processing} DM{processing > 1 ? "s" : ""} currently being sent…
        </div>
      )}

      {leads.length === 0 ? (
        <div className="rounded-lg border border-white/10 bg-white/5 p-8 text-center">
          <p className="text-sm text-gray-400">
            {isLoading ? "Loading leads..." : "No leads found for this campaign"}
          </p>
        </div>
      ) : (
        <div className="rounded-lg border border-white/10 bg-white/5 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-white/5">
                  <th className="px-4 py-3 text-left font-medium text-gray-300">Username</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-300">Message</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-300">Status</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-300">Sent At</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-300">Reply</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-300">Error / Notes</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.lead_id} className="border-b border-white/10 hover:bg-white/5 transition">
                    <td className="px-4 py-3">
                      <a
                        href={lead.x_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-orange-400 hover:text-orange-300 transition"
                      >
                        @{lead.username}
                      </a>
                      <p className="text-xs text-slate-500">{lead.display_name}</p>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <p className="text-xs text-gray-300 line-clamp-2" title={lead.custom_sms || ""}>
                        {lead.custom_sms || "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={lead.message_status} />
                      {lead.job_attempts > 0 && lead.message_status !== "sent" && (
                        <p className="text-xs text-slate-500 mt-0.5">{lead.job_attempts} attempt{lead.job_attempts > 1 ? "s" : ""}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-400">
                      {lead.sent_at
                        ? new Date(lead.sent_at).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {lead.has_reply ? (
                        <span className="inline-flex px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">Yes</span>
                      ) : (
                        <span className="text-gray-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-400 max-w-xs">
                      <span title={lead.error || ""} className="line-clamp-2">
                        {lead.error || "—"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-white/10 px-4 py-3 bg-white/5 flex gap-4 text-xs text-gray-500">
            <span>{leads.length} leads</span>
            <span>{leads.filter(l => l.message_status === "sent").length} sent</span>
            <span>{leads.filter(l => l.message_status === "failed").length} failed</span>
            <span>{leads.filter(l => l.message_status === "unresolved").length} unresolved</span>
          </div>
        </div>
      )}
    </section>
  );
}
