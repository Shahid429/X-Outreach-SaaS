"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useToast } from "../../../../components/ui/toast";
import { EmptyState, LoadingRows } from "../../../../components/ui/empty-state";
import { LocalTime } from "../../../../components/ui/local-time";
import { Notice } from "../../../../components/ui/notice";
import { StatusBadge } from "../../../../components/ui/status-badge";
import { LEAD_STATUS_LABELS } from "../../../../lib/campaign/status-labels";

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

export default function CampaignDetailClient({ campaignId }: CampaignDetailClientProps) {
  const toast = useToast();
  const [leads, setLeads] = useState<LeadWithMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leads");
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
      toast.success("Message sent.");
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
      toast.success("Message sent.");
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

  const hasCustomMessages = leads.some((l) => l.custom_sms);
  const unresolved = leads.filter((l) => !l.x_user_id).length;

  function sortableHeader(column: SortColumn, label: string) {
    const active = sortColumn === column;
    return (
      <th aria-sort={active ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>
        <button type="button" onClick={() => toggleSort(column)} className="inline-flex items-center gap-1 hover:text-ink">
          {label}
          {active && (sortDirection === "asc" ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />)}
        </button>
      </th>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Leads</h2>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leads"
            aria-label="Search leads"
            className="field flex-1 sm:w-52"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="field w-auto"
          >
            <option value="all">All statuses</option>
            {Object.entries(LEAD_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <a href={`/api/campaigns/${campaignId}/export?format=csv`} className="btn-secondary">Export CSV</a>
          <a href={`/api/campaigns/${campaignId}/export?format=json`} className="btn-secondary">Export JSON</a>
        </div>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      {unresolved > 0 && (
        <Notice tone="warning">
          {unresolved === 1 ? "1 username wasn't found on X and will be skipped." : `${unresolved} usernames weren't found on X and will be skipped.`}
        </Notice>
      )}

      {leads.length === 0 ? (
        isLoading ? (
          <LoadingRows label="Loading leads" />
        ) : (
          !error && <EmptyState title="No leads in this campaign" description="Leads are added when you create a campaign. Create a new one with your list." />
        )
      ) : (
        <>
          <div className="panel relative overflow-x-auto">
            <table className="table-base min-w-[52rem]">
              <thead>
                <tr>
                  {sortableHeader("username", "Lead")}
                  {hasCustomMessages && <th>Message</th>}
                  {sortableHeader("message_status", "Status")}
                  {sortableHeader("sent_at", "Sent")}
                  <th>Notes</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead) => {
                  const busy = actionLeadId === lead.lead_id;
                  return (
                    <tr key={lead.lead_id}>
                      <td>
                        <a href={lead.x_url} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">
                          @{lead.username}
                        </a>
                        <p className="text-[13px] text-mute">{lead.display_name}</p>
                      </td>
                      {hasCustomMessages && (
                        <td className="max-w-xs text-mute">
                          <p className="line-clamp-2" title={lead.custom_sms ?? undefined}>{lead.custom_sms}</p>
                        </td>
                      )}
                      <td><StatusBadge kind="lead" status={lead.message_status} /></td>
                      <td className="whitespace-nowrap text-mute">{lead.sent_at && <LocalTime value={lead.sent_at} />}</td>
                      <td className="max-w-xs text-mute">
                        {lead.error && <p className="line-clamp-2" title={lead.error}>{lead.error}</p>}
                      </td>
                      <td className="text-right">
                        {lead.x_user_id && lead.lead_status === "resolved" && lead.message_status === "pending" && (
                          <button type="button" onClick={() => handleManualSend(lead.lead_id)} disabled={busy} className="btn-secondary btn-sm">
                            {busy ? "Sending…" : "Send"}
                          </button>
                        )}
                        {lead.lead_status === "resolved" && (lead.message_status === "failed" || lead.message_status === "blocked") && (
                          <button type="button" onClick={() => handleManualRetry(lead.lead_id)} disabled={busy} className="btn-secondary btn-sm">
                            {busy ? "Retrying…" : "Retry"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[13px] text-mute">
            {filteredLeads.length === leads.length ? `${leads.length} leads` : `${filteredLeads.length} of ${leads.length} leads`}
          </p>
        </>
      )}
    </section>
  );
}
