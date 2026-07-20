"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useToast } from "../../../../components/ui/toast";
import { leadStatusLabel, leadStatusStyle } from "../../../../lib/campaign/status-labels";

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
  job_attempts: number;
};

type CampaignDetailClientProps = {
  campaignId: string;
};

type SortColumn = "username" | "message_status" | "sent_at";
type SortDirection = "asc" | "desc";

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${leadStatusStyle(status)}`}>
      {leadStatusLabel(status)}
    </span>
  );
}

export default function CampaignDetailClient({ campaignId }: CampaignDetailClientProps) {
  const toast = useToast();
  const [leads, setLeads] = useState<LeadWithMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortColumn, setSortColumn] = useState<SortColumn>("username");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [actionLeadId, setActionLeadId] = useState<string | null>(null);

  const fetchLeadsWithMessages = useCallback(async () => {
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
  }, [campaignId]);

  useEffect(() => {
    fetchLeadsWithMessages();
    const interval = setInterval(fetchLeadsWithMessages, 8000); // Refresh every 8s while running
    return () => clearInterval(interval);
  }, [fetchLeadsWithMessages]);

  async function handleManualSend(leadId: string) {
    setActionLeadId(leadId);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/leads/${leadId}/send`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send DM");
      toast.success("DM sent.");
      await fetchLeadsWithMessages();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send DM");
    } finally {
      setActionLeadId(null);
    }
  }

  async function handleManualRetry(leadId: string) {
    setActionLeadId(leadId);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/leads/${leadId}/retry`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to retry DM");
      toast.success("Retry sent.");
      await fetchLeadsWithMessages();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to retry DM");
    } finally {
      setActionLeadId(null);
    }
  }

  function toggleSort(column: SortColumn) {
    if (sortColumn === column) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortColumn(column);
      setSortDirection("asc");
    }
  }

  const filteredLeads = useMemo(() => {
    const query = search.trim().toLowerCase();
    let result = leads;

    if (query) {
      result = result.filter(
        (l) => l.username.toLowerCase().includes(query) || l.display_name.toLowerCase().includes(query),
      );
    }

    if (statusFilter !== "all") {
      result = result.filter((l) => l.message_status === statusFilter);
    }

    const sorted = [...result].sort((a, b) => {
      let cmp = 0;
      if (sortColumn === "username") {
        cmp = a.username.localeCompare(b.username);
      } else if (sortColumn === "message_status") {
        cmp = a.message_status.localeCompare(b.message_status);
      } else {
        cmp = (a.sent_at ?? "").localeCompare(b.sent_at ?? "");
      }
      return sortDirection === "asc" ? cmp : -cmp;
    });

    return sorted;
  }, [leads, search, statusFilter, sortColumn, sortDirection]);

  const unresolved = leads.filter((l) => !l.x_user_id).length;
  const processing = leads.filter((l) => l.message_status === "processing").length;

  function sortIndicator(column: SortColumn) {
    if (sortColumn !== column) return null;
    return sortDirection === "asc" ? " ▲" : " ▼";
  }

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

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by username or name..."
          className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-gray-500 outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20"
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="processing">Sending</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
          <option value="blocked">Blocked</option>
          <option value="cancelled">Cancelled</option>
          <option value="unresolved">Unresolved</option>
        </select>
      </div>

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
                  <th
                    className="px-4 py-3 text-left font-medium text-gray-300 cursor-pointer select-none"
                    onClick={() => toggleSort("username")}
                  >
                    Username{sortIndicator("username")}
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-gray-300">Message</th>
                  <th
                    className="px-4 py-3 text-left font-medium text-gray-300 cursor-pointer select-none"
                    onClick={() => toggleSort("message_status")}
                  >
                    Status{sortIndicator("message_status")}
                  </th>
                  <th
                    className="px-4 py-3 text-left font-medium text-gray-300 cursor-pointer select-none"
                    onClick={() => toggleSort("sent_at")}
                  >
                    Sent At{sortIndicator("sent_at")}
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-gray-300">Error / Notes</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-300">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead) => (
                  <tr key={lead.lead_id} className="border-b border-white/10 hover:bg-white/5 transition">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-white">@{lead.username}</span>
                        <a
                          href={lead.x_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="View X profile"
                          className="text-orange-400 hover:text-orange-300 transition"
                        >
                          <ExternalLink size={13} />
                        </a>
                      </div>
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
                    <td className="px-4 py-3 text-xs text-gray-400 max-w-xs">
                      <span title={lead.error || ""} className="line-clamp-2">
                        {lead.error || "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {lead.x_user_id && lead.lead_status === "resolved" && lead.message_status === "pending" && (
                        <button
                          onClick={() => handleManualSend(lead.lead_id)}
                          disabled={actionLeadId === lead.lead_id}
                          className="rounded px-2.5 py-1 bg-green-600 text-white text-xs font-medium hover:bg-green-700 transition disabled:opacity-50"
                        >
                          {actionLeadId === lead.lead_id ? "Sending..." : "Send"}
                        </button>
                      )}
                      {(lead.message_status === "failed" || lead.message_status === "blocked") && (
                        <button
                          onClick={() => handleManualRetry(lead.lead_id)}
                          disabled={actionLeadId === lead.lead_id}
                          className="rounded px-2.5 py-1 bg-orange-600 text-white text-xs font-medium hover:bg-orange-700 transition disabled:opacity-50"
                        >
                          {actionLeadId === lead.lead_id ? "Retrying..." : "Retry"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-white/10 px-4 py-3 bg-white/5 flex gap-4 text-xs text-gray-500">
            <span>{filteredLeads.length} of {leads.length} leads shown</span>
            <span>{leads.filter((l) => l.message_status === "sent").length} sent</span>
            <span>{leads.filter((l) => l.message_status === "failed").length} failed</span>
            <span>{leads.filter((l) => l.message_status === "unresolved").length} unresolved</span>
          </div>
        </div>
      )}
    </section>
  );
}
