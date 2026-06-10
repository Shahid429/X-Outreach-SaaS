"use client";

import { useEffect, useState } from "react";

type LeadWithMessage = {
  lead_id: string;
  username: string;
  display_name: string;
  x_url: string;
  message_status: "sent" | "failed" | "blocked" | "pending";
  sent_at: string | null;
  error: string | null;
  has_reply: boolean;
};

type CampaignDetailClientProps = {
  campaignId: string;
};

export default function CampaignDetailClient({ campaignId }: CampaignDetailClientProps) {
  const [leads, setLeads] = useState<LeadWithMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leads");
      setLeads([]);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    fetchLeadsWithMessages();
    const interval = setInterval(fetchLeadsWithMessages, 15000); // Refresh every 15s
    return () => clearInterval(interval);
  }, [campaignId]);

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Per-Lead Tracking</h2>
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
                  <th className="px-6 py-4 text-left font-medium text-gray-300">Username</th>
                  <th className="px-6 py-4 text-left font-medium text-gray-300">Display Name</th>
                  <th className="px-6 py-4 text-left font-medium text-gray-300">Status</th>
                  <th className="px-6 py-4 text-left font-medium text-gray-300">Sent At</th>
                  <th className="px-6 py-4 text-left font-medium text-gray-300">Reply</th>
                  <th className="px-6 py-4 text-left font-medium text-gray-300">Error / Notes</th>
                  <th className="px-6 py-4 text-left font-medium text-gray-300">Action</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.lead_id} className="border-b border-white/10 hover:bg-white/5 transition">
                    <td className="px-6 py-4">
                      <a
                        href={lead.x_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-orange-400 hover:text-orange-300 transition"
                      >
                        @{lead.username}
                      </a>
                    </td>
                    <td className="px-6 py-4 text-white">{lead.display_name}</td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex px-3 py-1 rounded-full text-xs font-medium border ${
                          lead.message_status === "sent"
                            ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                            : lead.message_status === "failed"
                              ? "bg-red-500/20 text-red-300 border-red-500/30"
                              : lead.message_status === "blocked"
                                ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                                : "bg-blue-500/20 text-blue-300 border-blue-500/30"
                        }`}
                      >
                        {lead.message_status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-gray-400">
                      {lead.sent_at
                        ? new Date(lead.sent_at).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "—"}
                    </td>
                    <td className="px-6 py-4 text-xs">
                      {lead.has_reply ? (
                        <span className="inline-flex px-2 py-1 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                          Yes
                        </span>
                      ) : (
                        <span className="text-gray-500">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs text-gray-400">
                      <span title={lead.error || ""} className="line-clamp-2">
                        {lead.error || "—"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <a
                        href={lead.x_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-orange-400 hover:text-orange-300 transition"
                      >
                        View →
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-white/10 px-6 py-4 bg-white/5">
            <p className="text-xs text-gray-400">
              Showing {leads.length} lead{leads.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
