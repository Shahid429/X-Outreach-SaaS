"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SectionHeader } from "../../../components/dashboard/section-header";
import { CampaignActions } from "../../../components/campaigns/campaign-actions";
import { CreateCampaignForm } from "../../../components/campaigns/create-campaign-form";
import { ConfirmDialog } from "../../../components/ui/confirm-dialog";
import { DeliveryTrack } from "../../../components/ui/delivery-track";
import { EmptyState, LoadingRows } from "../../../components/ui/empty-state";
import { LocalTime } from "../../../components/ui/local-time";
import { Notice } from "../../../components/ui/notice";
import { StatusBadge } from "../../../components/ui/status-badge";
import { useToast } from "../../../components/ui/toast";

type Campaign = {
  id: string;
  name: string;
  status: string;
  created_at: string;
  schedule_at?: string | null;
  lead_count?: number;
  sent_count?: number;
  failed_count?: number;
};

export default function CampaignsPage() {
  const toast = useToast();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchCampaigns = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/campaigns");
      if (!res.ok) throw new Error();
      const loaded: Campaign[] = (await res.json()).campaigns ?? [];
      setCampaigns(loaded);
      setSelected((prev) => new Set(loaded.filter((c) => prev.has(c.id)).map((c) => c.id)));
    } catch {
      setError("Campaigns didn't load. Refresh the page to try again.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCampaigns();
    if (new URLSearchParams(window.location.search).has("new")) setCreating(true);
  }, [fetchCampaigns]);

  // Keep the delivery bars moving while something is sending.
  const anyRunning = campaigns.some((c) => c.status === "running");
  useEffect(() => {
    if (!anyRunning) return;
    const interval = setInterval(fetchCampaigns, 8000);
    return () => clearInterval(interval);
  }, [anyRunning, fetchCampaigns]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function deleteSelected() {
    setDeleting(true);
    try {
      const res = await fetch("/api/campaigns/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selected) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(`Deleted ${data.deleted} campaign${data.deleted === 1 ? "" : "s"}.`);
      setConfirmDelete(false);
      await fetchCampaigns();
    } catch (err) {
      toast.error((err instanceof Error && err.message) || "Campaigns weren't deleted. Try again.");
    } finally {
      setDeleting(false);
    }
  }

  const allSelected = campaigns.length > 0 && selected.size === campaigns.length;

  return (
    <div className="space-y-8">
      <SectionHeader
        title={creating ? "New campaign" : "Campaigns"}
        action={
          <button type="button" onClick={() => setCreating(!creating)} className={creating ? "btn-secondary" : "btn-primary"}>
            {creating ? "Back to campaigns" : "New campaign"}
          </button>
        }
      />

      {creating ? (
        <CreateCampaignForm
          onSuccess={() => {
            setCreating(false);
            fetchCampaigns();
          }}
        />
      ) : (
        <>
          {error && <Notice tone="error">{error}</Notice>}

          {isLoading ? (
            <LoadingRows label="Loading campaigns" />
          ) : campaigns.length === 0 && !error ? (
            <EmptyState
              title="No campaigns yet"
              description="A campaign is one message, or one message per person, sent to a list of people on X."
              action={
                <button type="button" onClick={() => setCreating(true)} className="btn-primary">
                  Create campaign
                </button>
              }
            />
          ) : campaigns.length > 0 ? (
            <div className="space-y-3">
              {selected.size > 0 && (
                <div className="flex items-center gap-3 text-sm">
                  <span>{selected.size} selected</span>
                  <button type="button" onClick={() => setConfirmDelete(true)} className="btn-secondary btn-sm text-bad">
                    Delete selected
                  </button>
                </div>
              )}
              <div className="panel relative overflow-x-auto">
                <table className="table-base min-w-[56rem]">
                  <thead>
                    <tr>
                      <th className="w-10">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={() => setSelected(allSelected ? new Set() : new Set(campaigns.map((c) => c.id)))}
                          className="block h-4 w-4"
                          aria-label="Select all campaigns"
                        />
                      </th>
                      <th>Name</th>
                      <th>Status</th>
                      <th className="w-64">Delivery</th>
                      <th>Created</th>
                      <th><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaigns.map((campaign) => (
                      <tr key={campaign.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selected.has(campaign.id)}
                            onChange={() => toggle(campaign.id)}
                            className="block h-4 w-4"
                            aria-label={`Select ${campaign.name}`}
                          />
                        </td>
                        <td className="max-w-xs">
                          <Link href={`/dashboard/campaigns/${campaign.id}`} className="block truncate font-semibold hover:underline">
                            {campaign.name}
                          </Link>
                        </td>
                        <td>
                          <StatusBadge kind="campaign" status={campaign.status} />
                          {campaign.status === "queued" && campaign.schedule_at && (
                            <p className="mt-1 whitespace-nowrap text-[13px] text-mute">
                              Starts <LocalTime value={campaign.schedule_at} />
                            </p>
                          )}
                        </td>
                        <td>
                          <DeliveryTrack
                            total={campaign.lead_count ?? 0}
                            sent={campaign.sent_count ?? 0}
                            failed={campaign.failed_count ?? 0}
                            running={campaign.status === "running"}
                          />
                          <p className="mt-1 text-[13px] text-mute">
                            {campaign.sent_count ?? 0} of {campaign.lead_count ?? 0} sent
                            {campaign.failed_count ? `, ${campaign.failed_count} not delivered` : ""}
                          </p>
                        </td>
                        <td className="whitespace-nowrap text-mute">
                          <LocalTime value={campaign.created_at} format="date" />
                        </td>
                        <td>
                          <CampaignActions campaign={campaign} onChanged={fetchCampaigns} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${selected.size} campaign${selected.size === 1 ? "" : "s"}?`}
        message="Their leads and message history will be permanently deleted."
        confirmLabel="Delete selected"
        danger
        loading={deleting}
        onConfirm={deleteSelected}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
