"use client";

import { useState, useEffect } from "react";
import { Sidebar } from "../../../components/layout/sidebar";
import { TopNav } from "../../../components/layout/top-nav";
import { SectionHeader } from "../../../components/dashboard/section-header";
import { CreateCampaignForm } from "../../../components/campaigns/create-campaign-form";

type Campaign = {
  id: string;
  name: string;
  status: string;
  message_template: string;
  created_at: string;
  lead_count?: number;
  sent_count?: number;
  failed_count?: number;
};

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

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
      const res = await fetch(`/api/campaigns/${campaignId}/start`, {
        method: "POST",
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        const errorMsg = data.details ? `${data.error}: ${data.details}` : data.error;
        throw new Error(errorMsg || "Failed to start campaign");
      }
      
      await fetchCampaigns();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to start campaign";
      alert(message);
      console.error("Campaign start error:", message);
    } finally {
      setActionLoading(null);
    }
  }

  async function handlePauseCampaign(campaignId: string) {
    setActionLoading(campaignId);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/pause`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed to pause campaign");
      await fetchCampaigns();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to pause campaign");
    } finally {
      setActionLoading(null);
    }
  }

  async function handleResumeCampaign(campaignId: string) {
    setActionLoading(campaignId);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/resume`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed to resume campaign");
      await fetchCampaigns();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to resume campaign");
    } finally {
      setActionLoading(null);
    }
  }

  function getStatusBadge(status: string) {
    const styles = {
      draft: "bg-gray-900 text-gray-300",
      queued: "bg-blue-900 text-blue-300",
      running: "bg-green-900 text-green-300",
      paused: "bg-yellow-900 text-yellow-300",
      completed: "bg-gray-700 text-gray-300",
      failed: "bg-red-900 text-red-300",
    };
    return (
      <span className={`px-3 py-1 rounded-full text-sm font-medium ${styles[status as keyof typeof styles] || "bg-gray-900 text-gray-300"}`}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  }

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
              <div className="mt-8 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-white/10">
                    <tr>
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
                          <a
                            href={`/dashboard/campaigns/${campaign.id}`}
                            className="font-medium text-white hover:text-orange-400 transition"
                          >
                            {campaign.name}
                          </a>
                        </td>
                        <td className="px-6 py-4">{getStatusBadge(campaign.status)}</td>
                        <td className="px-6 py-4 text-center text-gray-400">{campaign.lead_count || 0}</td>
                        <td className="px-6 py-4 text-center text-gray-400">{campaign.sent_count || 0}</td>
                        <td className="px-6 py-4 text-center text-gray-400">{campaign.failed_count || 0}</td>
                        <td className="px-6 py-4 text-gray-400">
                          {new Date(campaign.created_at).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex justify-end gap-2">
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
                              <button
                                onClick={() => handlePauseCampaign(campaign.id)}
                                disabled={actionLoading === campaign.id}
                                className="rounded px-3 py-1 bg-yellow-600 text-white text-xs font-medium hover:bg-yellow-700 transition disabled:opacity-50"
                              >
                                {actionLoading === campaign.id ? "Pausing..." : "Pause"}
                              </button>
                            )}
                            {campaign.status === "paused" && (
                              <button
                                onClick={() => handleResumeCampaign(campaign.id)}
                                disabled={actionLoading === campaign.id}
                                className="rounded px-3 py-1 bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition disabled:opacity-50"
                              >
                                {actionLoading === campaign.id ? "Resuming..." : "Resume"}
                              </button>
                            )}
                            <a
                              href={`/dashboard/campaigns/${campaign.id}`}
                              className="rounded px-3 py-1 bg-white/10 text-white text-xs font-medium hover:bg-white/20 transition"
                            >
                              View
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
