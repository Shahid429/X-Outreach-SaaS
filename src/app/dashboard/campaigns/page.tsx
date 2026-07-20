"use client";

import { useState, useEffect } from "react";
import { Sidebar } from "../../../components/layout/sidebar";
import { TopNav } from "../../../components/layout/top-nav";
import { SectionHeader } from "../../../components/dashboard/section-header";
import { CreateCampaignForm } from "../../../components/campaigns/create-campaign-form";
import { ConfirmDialog } from "../../../components/ui/confirm-dialog";
import { useToast } from "../../../components/ui/toast";
import { campaignStatusLabel, campaignStatusStyle } from "../../../lib/campaign/status-labels";

type Campaign = {
  id: string;
  name: string;
  status: string;
  message_template: string;
  created_at: string;
  schedule_at?: string | null;
  send_delay_ms?: number | null;
  lead_count?: number;
  sent_count?: number;
  failed_count?: number;
};

type PendingAction =
  | { type: "delete"; id: string; name: string }
  | { type: "stop"; id: string; name: string }
  | { type: "bulk-delete"; ids: string[] }
  | { type: "delete-all"; ids: string[] };

export default function CampaignsPage() {
  const toast = useToast();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [dialogLoading, setDialogLoading] = useState(false);

  useEffect(() => {
    fetchCampaigns();
  }, []);

  async function fetchCampaigns() {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/campaigns");
      if (!res.ok) throw new Error("Failed to fetch campaigns");
      const data = await res.json();
      setCampaigns(data.campaigns || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load campaigns");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleStartCampaign(campaignId: string) {
    setActionLoading(campaignId);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/start`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        const errorMsg = data.details ? `${data.error}: ${data.details}` : data.error;
        throw new Error(errorMsg || "Failed to start campaign");
      }
      toast.success(data.message || "Campaign started.");
      await fetchCampaigns();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start campaign");
    } finally {
      setActionLoading(null);
    }
  }

  async function handlePauseCampaign(campaignId: string) {
    setActionLoading(campaignId);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/pause`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to pause campaign");
      toast.success("Campaign paused.");
      await fetchCampaigns();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to pause campaign");
    } finally {
      setActionLoading(null);
    }
  }

  async function handleResumeCampaign(campaignId: string) {
    setActionLoading(campaignId);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/resume`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to resume campaign");
      toast.success("Campaign resumed.");
      await fetchCampaigns();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to resume campaign");
    } finally {
      setActionLoading(null);
    }
  }

  async function handleCancelSchedule(campaignId: string) {
    setActionLoading(campaignId);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "draft" }),
      });
      if (!res.ok) throw new Error("Failed to cancel schedule");
      toast.success("Schedule cancelled.");
      await fetchCampaigns();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel schedule");
    } finally {
      setActionLoading(null);
    }
  }

  async function handleDuplicateCampaign(campaignId: string) {
    setActionLoading(campaignId);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/duplicate`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to duplicate campaign");
      toast.success(`Duplicated as "${data.campaign.name}".`);
      await fetchCampaigns();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to duplicate campaign");
    } finally {
      setActionLoading(null);
    }
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectAll() {
    setSelected((prev) => (prev.size === campaigns.length ? new Set() : new Set(campaigns.map((c) => c.id))));
  }

  async function runPendingAction() {
    if (!pendingAction) return;
    setDialogLoading(true);
    try {
      if (pendingAction.type === "delete") {
        const res = await fetch(`/api/campaigns/${pendingAction.id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Failed to delete campaign");
        toast.success(`"${pendingAction.name}" deleted.`);
      } else if (pendingAction.type === "stop") {
        const res = await fetch(`/api/campaigns/${pendingAction.id}/stop`, { method: "POST" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to stop campaign");
        toast.success(`"${pendingAction.name}" stopped.`);
      } else {
        const res = await fetch("/api/campaigns/bulk-delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: pendingAction.ids }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to delete campaigns");
        toast.success(`Deleted ${data.deleted} campaign${data.deleted === 1 ? "" : "s"}.`);
        setSelected(new Set());
      }
      setPendingAction(null);
      await fetchCampaigns();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setDialogLoading(false);
    }
  }

  const dialogCopy = (() => {
    if (!pendingAction) return null;
    switch (pendingAction.type) {
      case "delete":
        return {
          title: "Delete campaign?",
          message: `This permanently deletes "${pendingAction.name}" and all of its leads, jobs, and message history. This cannot be undone.`,
          confirmLabel: "Delete",
        };
      case "stop":
        return {
          title: "Stop campaign?",
          message: `This permanently stops "${pendingAction.name}". Remaining DMs will be cancelled and cannot be resumed — you'd need to duplicate the campaign to relaunch it.`,
          confirmLabel: "Stop campaign",
        };
      case "bulk-delete":
        return {
          title: "Delete selected campaigns?",
          message: `This permanently deletes ${pendingAction.ids.length} campaign${pendingAction.ids.length === 1 ? "" : "s"} and all associated leads, jobs, and message history. This cannot be undone.`,
          confirmLabel: "Delete selected",
        };
      case "delete-all":
        return {
          title: "Delete all campaigns?",
          message: `This permanently deletes all ${pendingAction.ids.length} campaigns and all associated leads, jobs, and message history. This cannot be undone.`,
          confirmLabel: "Delete all",
        };
    }
  })();

  return (
    <div className="flex min-h-screen bg-black">
      <Sidebar />

      <main className="ml-64 flex-1 flex flex-col">
        <TopNav />

        <div className="mt-20 flex-1 overflow-auto">
          <div className="p-8">
            <div className="flex items-center justify-between">
              <SectionHeader
                title="Campaigns"
                description="Create and manage your outreach campaigns"
              />
              <button
                onClick={() => setShowCreateForm(!showCreateForm)}
                className="rounded-lg bg-gradient-to-r from-orange-500 to-orange-600 px-6 py-2 font-medium text-white hover:from-orange-600 hover:to-orange-700 transition"
              >
                {showCreateForm ? "Cancel" : "New Campaign"}
              </button>
            </div>

            {showCreateForm && (
              <div className="mt-8 rounded-lg border border-orange-500/20 bg-orange-500/5 p-6">
                <h3 className="mb-6 text-lg font-semibold">Create New Campaign</h3>
                <CreateCampaignForm
                  onSuccess={() => {
                    setShowCreateForm(false);
                    fetchCampaigns();
                  }}
                />
              </div>
            )}

            {error && (
              <div className="mt-8 rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-red-300">
                {error}
              </div>
            )}

            {isLoading ? (
              <div className="mt-8 text-center text-gray-400">Loading campaigns...</div>
            ) : campaigns.length === 0 ? (
              <div className="mt-8 rounded-lg border border-white/10 bg-white/5 p-8 text-center">
                <p className="text-gray-400 mb-4">No campaigns yet</p>
                <button
                  onClick={() => setShowCreateForm(true)}
                  className="rounded-lg border border-orange-500 px-4 py-2 text-orange-500 hover:bg-orange-500/10 transition"
                >
                  Create Your First Campaign
                </button>
              </div>
            ) : (
              <>
                <div className="mt-8 flex items-center justify-between">
                  <div className="flex items-center gap-3 text-sm text-gray-400">
                    {selected.size > 0 && (
                      <>
                        <span>{selected.size} selected</span>
                        <button
                          onClick={() => setPendingAction({ type: "bulk-delete", ids: Array.from(selected) })}
                          className="rounded px-3 py-1 bg-red-600 text-white text-xs font-medium hover:bg-red-700 transition"
                        >
                          Delete selected ({selected.size})
                        </button>
                      </>
                    )}
                  </div>
                  <button
                    onClick={() => setPendingAction({ type: "delete-all", ids: campaigns.map((c) => c.id) })}
                    className="rounded px-3 py-1.5 border border-red-500/30 text-red-300 text-xs font-medium hover:bg-red-500/10 transition"
                  >
                    Delete all
                  </button>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-white/10">
                      <tr>
                        <th className="px-6 py-3 text-left">
                          <input
                            type="checkbox"
                            checked={selected.size === campaigns.length && campaigns.length > 0}
                            onChange={toggleSelectAll}
                            className="w-4 h-4"
                            aria-label="Select all campaigns"
                          />
                        </th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-300">Campaign Name</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-300">Status</th>
                        <th className="px-6 py-3 text-center font-semibold text-gray-300">Leads</th>
                        <th className="px-6 py-3 text-center font-semibold text-gray-300">Sent</th>
                        <th className="px-6 py-3 text-center font-semibold text-gray-300">Failed</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-300">Created</th>
                        <th className="px-6 py-3 text-right font-semibold text-gray-300">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {campaigns.map((campaign) => (
                        <tr key={campaign.id} className="hover:bg-white/5 transition">
                          <td className="px-6 py-4">
                            <input
                              type="checkbox"
                              checked={selected.has(campaign.id)}
                              onChange={() => toggleSelected(campaign.id)}
                              className="w-4 h-4"
                              aria-label={`Select ${campaign.name}`}
                            />
                          </td>
                          <td className="px-6 py-4">
                            <a
                              href={`/dashboard/campaigns/${campaign.id}`}
                              className="font-medium text-white hover:text-orange-400 transition"
                            >
                              {campaign.name}
                            </a>
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex px-3 py-1 rounded-full text-xs font-medium border ${campaignStatusStyle(campaign.status)}`}
                            >
                              {campaignStatusLabel(campaign.status)}
                            </span>
                            {campaign.status === "queued" && campaign.schedule_at && (
                              <p className="mt-1 text-xs text-gray-500">
                                Scheduled for {new Date(campaign.schedule_at).toLocaleString()}
                              </p>
                            )}
                          </td>
                          <td className="px-6 py-4 text-center text-gray-400">{campaign.lead_count || 0}</td>
                          <td className="px-6 py-4 text-center text-gray-400">{campaign.sent_count || 0}</td>
                          <td className="px-6 py-4 text-center text-gray-400">{campaign.failed_count || 0}</td>
                          <td className="px-6 py-4 text-gray-400">
                            {new Date(campaign.created_at).toLocaleDateString()}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex justify-end gap-2 flex-wrap">
                              {campaign.status === "draft" && (
                                <button
                                  onClick={() => handleStartCampaign(campaign.id)}
                                  disabled={actionLoading === campaign.id}
                                  className="rounded px-3 py-1 bg-green-600 text-white text-xs font-medium hover:bg-green-700 transition disabled:opacity-50"
                                >
                                  {actionLoading === campaign.id ? "Starting..." : "Start"}
                                </button>
                              )}
                              {campaign.status === "running" && (
                                <>
                                  <button
                                    onClick={() => handlePauseCampaign(campaign.id)}
                                    disabled={actionLoading === campaign.id}
                                    className="rounded px-3 py-1 bg-yellow-600 text-white text-xs font-medium hover:bg-yellow-700 transition disabled:opacity-50"
                                  >
                                    {actionLoading === campaign.id ? "Pausing..." : "Pause"}
                                  </button>
                                  <button
                                    onClick={() => setPendingAction({ type: "stop", id: campaign.id, name: campaign.name })}
                                    disabled={actionLoading === campaign.id}
                                    className="rounded px-3 py-1 bg-red-600/80 text-white text-xs font-medium hover:bg-red-700 transition disabled:opacity-50"
                                  >
                                    Stop
                                  </button>
                                </>
                              )}
                              {campaign.status === "paused" && (
                                <>
                                  <button
                                    onClick={() => handleResumeCampaign(campaign.id)}
                                    disabled={actionLoading === campaign.id}
                                    className="rounded px-3 py-1 bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition disabled:opacity-50"
                                  >
                                    {actionLoading === campaign.id ? "Resuming..." : "Resume"}
                                  </button>
                                  <button
                                    onClick={() => setPendingAction({ type: "stop", id: campaign.id, name: campaign.name })}
                                    disabled={actionLoading === campaign.id}
                                    className="rounded px-3 py-1 bg-red-600/80 text-white text-xs font-medium hover:bg-red-700 transition disabled:opacity-50"
                                  >
                                    Stop
                                  </button>
                                </>
                              )}
                              {campaign.status === "queued" && (
                                <>
                                  <button
                                    onClick={() => handleStartCampaign(campaign.id)}
                                    disabled={actionLoading === campaign.id}
                                    className="rounded px-3 py-1 bg-green-600 text-white text-xs font-medium hover:bg-green-700 transition disabled:opacity-50"
                                  >
                                    {actionLoading === campaign.id ? "Starting..." : "Start now"}
                                  </button>
                                  <button
                                    onClick={() => handleCancelSchedule(campaign.id)}
                                    disabled={actionLoading === campaign.id}
                                    className="rounded px-3 py-1 bg-white/10 text-white text-xs font-medium hover:bg-white/20 transition disabled:opacity-50"
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}
                              <button
                                onClick={() => handleDuplicateCampaign(campaign.id)}
                                disabled={actionLoading === campaign.id}
                                className="rounded px-3 py-1 bg-white/10 text-white text-xs font-medium hover:bg-white/20 transition disabled:opacity-50"
                              >
                                Duplicate
                              </button>
                              <a
                                href={`/dashboard/campaigns/${campaign.id}`}
                                className="rounded px-3 py-1 bg-white/10 text-white text-xs font-medium hover:bg-white/20 transition"
                              >
                                View
                              </a>
                              <button
                                onClick={() => setPendingAction({ type: "delete", id: campaign.id, name: campaign.name })}
                                disabled={actionLoading === campaign.id}
                                className="rounded px-3 py-1 border border-red-500/30 text-red-300 text-xs font-medium hover:bg-red-500/10 transition disabled:opacity-50"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      <ConfirmDialog
        open={pendingAction !== null}
        title={dialogCopy?.title ?? ""}
        message={dialogCopy?.message ?? ""}
        confirmLabel={dialogCopy?.confirmLabel}
        danger
        loading={dialogLoading}
        onConfirm={runPendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
