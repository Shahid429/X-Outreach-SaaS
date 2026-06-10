"use client";

import { useEffect, useState } from "react";

type Campaign = {
  id: string;
  name: string;
  message_template: string;
  status: string;
  sender_account_id: string | null;
  schedule_at: string | null;
  created_at: string;
  updated_at: string;
};

type CampaignsTableProps = {
  refreshTrigger?: number;
};

export function CampaignsTable({ refreshTrigger }: CampaignsTableProps) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function fetchCampaigns() {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/campaigns");
      if (!res.ok) throw new Error("Failed to fetch campaigns");
      const data = await res.json();
      setCampaigns(data.campaigns || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    fetchCampaigns();
  }, [refreshTrigger]);

  async function handleAction(campaignId: string, action: "start" | "pause" | "resume") {
    setActionLoading(campaignId);
    setActionError(null);

    try {
      const res = await fetch(`/api/campaigns/${campaignId}/${action}`, { method: "POST" });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error ?? `Failed to ${action} campaign`);
      }
      fetchCampaigns();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setActionLoading(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">Your Campaigns</h3>
        <button
          onClick={fetchCampaigns}
          disabled={isLoading}
          className="text-xs text-gray-400 hover:text-white disabled:opacity-50 transition"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {actionError && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
          {actionError}
        </div>
      )}

      {campaigns.length === 0 ? (
        <div className="rounded-lg border border-white/10 bg-white/5 p-8 text-center">
          <p className="text-sm text-gray-400">No campaigns yet. Create one to get started.</p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-white/10 rounded-lg bg-white/5">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/10">
                <th className="px-6 py-3 text-left font-medium text-gray-300">Name</th>
                <th className="px-6 py-3 text-left font-medium text-gray-300">Status</th>
                <th className="px-6 py-3 text-left font-medium text-gray-300">Created</th>
                <th className="px-6 py-3 text-left font-medium text-gray-300">Actions</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((campaign) => (
                <tr
                  key={campaign.id}
                  className="border-b border-white/10 hover:bg-white/10 transition"
                >
                  <td className="px-6 py-4 text-white font-medium">
                    <a
                      href={`/dashboard/campaigns/${campaign.id}`}
                      className="text-orange-400 hover:text-orange-300 transition"
                    >
                      {campaign.name}
                    </a>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex px-3 py-1 rounded-full text-xs font-medium border ${
                        campaign.status === "draft"
                          ? "bg-gray-500/20 text-gray-300 border-gray-500/30"
                          : campaign.status === "running"
                          ? "bg-blue-500/20 text-blue-300 border-blue-500/30"
                          : campaign.status === "paused"
                          ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                          : campaign.status === "completed"
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                          : "bg-red-500/20 text-red-300 border-red-500/30"
                      }`}
                    >
                      {campaign.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-gray-400">
                    {new Date(campaign.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex gap-2">
                      <a
                        href={`/dashboard/campaigns/${campaign.id}`}
                        className="text-xs font-medium px-3 py-1.5 rounded-lg bg-blue-500/20 text-blue-400 border border-blue-500/30 hover:bg-blue-500/30 transition"
                      >
                        View
                      </a>
                      {campaign.status === "draft" && (
                        <button
                          onClick={() => handleAction(campaign.id, "start")}
                          disabled={actionLoading === campaign.id}
                          className="text-xs font-medium px-3 py-1.5 rounded-lg bg-orange-500/20 text-orange-400 border border-orange-500/30 hover:bg-orange-500/30 disabled:opacity-50 disabled:cursor-not-allowed transition"
                        >
                          {actionLoading === campaign.id ? "Starting..." : "Start"}
                        </button>
                      )}
                      {(campaign.status === "queued" || campaign.status === "running") && (
                        <button
                          onClick={() => handleAction(campaign.id, "pause")}
                          disabled={actionLoading === campaign.id}
                          className="text-xs font-medium px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30 hover:bg-amber-500/30 disabled:opacity-50 disabled:cursor-not-allowed transition"
                        >
                          {actionLoading === campaign.id ? "Pausing..." : "Pause"}
                        </button>
                      )}
                      {campaign.status === "paused" && (
                        <button
                          onClick={() => handleAction(campaign.id, "resume")}
                          disabled={actionLoading === campaign.id}
                          className="text-xs font-medium px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed transition"
                        >
                          {actionLoading === campaign.id ? "Resuming..." : "Resume"}
                        </button>
                      )}
                    </div>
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
