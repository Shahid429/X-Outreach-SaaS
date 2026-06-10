"use client";

import { useEffect, useState } from "react";

type Lead = {
  id: string;
  username: string;
  x_user_id: string | null;
  display_name: string;
  status: string;
  failure_reason: string | null;
  created_at: string;
};

type LeadsTableProps = {
  refreshTrigger?: number;
};

export function LeadsTable({ refreshTrigger }: LeadsTableProps) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchLeads() {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/leads");
      if (!res.ok) throw new Error("Failed to fetch leads");
      const data = await res.json();
      setLeads(data.leads || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    fetchLeads();
  }, [refreshTrigger]);

  async function handleDelete(leadId: string) {
    if (!confirm("Delete this lead?")) return;

    try {
      const res = await fetch(`/api/leads/${leadId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete lead");
      fetchLeads();
    } catch (err) {
      console.error(err);
    }
  }

  const resolved = leads.filter((l) => l.status === "resolved").length;
  const failed = leads.filter((l) => l.status === "failed").length;

  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">Leads ({leads.length})</h3>
        <button
          onClick={fetchLeads}
          disabled={isLoading}
          className="text-sm text-slate-400 hover:text-white disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      {leads.length > 0 && (
        <div className="grid gap-2 rounded-lg bg-white/5 p-3 text-xs sm:grid-cols-3">
          <div>
            <p className="text-slate-400">Resolved</p>
            <p className="text-lg font-semibold text-emerald-400">{resolved}</p>
          </div>
          <div>
            <p className="text-slate-400">Failed</p>
            <p className="text-lg font-semibold text-rose-400">{failed}</p>
          </div>
          <div>
            <p className="text-slate-400">Pending</p>
            <p className="text-lg font-semibold text-amber-400">{leads.filter((l) => l.status === "pending").length}</p>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-rose-300">{error}</p>}

      {leads.length === 0 ? (
        <p className="text-sm text-slate-400">No leads yet. Create one above or import from CSV.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/10">
                <th className="px-4 py-2 text-left font-medium text-slate-300">Username</th>
                <th className="px-4 py-2 text-left font-medium text-slate-300">Display name</th>
                <th className="px-4 py-2 text-left font-medium text-slate-300">Status</th>
                <th className="px-4 py-2 text-left font-medium text-slate-300">Reason</th>
                <th className="px-4 py-2 text-left font-medium text-slate-300">Actions</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.id} className="border-b border-white/10 hover:bg-white/5">
                  <td className="px-4 py-3 text-slate-200">@{lead.username}</td>
                  <td className="px-4 py-3 text-slate-200">{lead.display_name}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-3 py-1 text-xs font-medium ${
                        lead.status === "resolved"
                          ? "bg-emerald-400/20 text-emerald-300"
                          : lead.status === "failed"
                            ? "bg-rose-400/20 text-rose-300"
                            : "bg-amber-400/20 text-amber-300"
                      }`}
                    >
                      {lead.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {lead.failure_reason ? lead.failure_reason.replace(/_/g, " ") : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleDelete(lead.id)}
                      className="text-xs font-medium text-rose-400 hover:text-rose-300"
                    >
                      Delete
                    </button>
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
