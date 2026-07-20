import { redirect } from "next/navigation";
import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";
import { Sidebar } from "../../../../components/layout/sidebar";
import { TopNav } from "../../../../components/layout/top-nav";
import { MessageHistory } from "../../../../components/campaigns/message-history";
import { ActivityLog } from "../../../../components/campaigns/activity-log";
import { campaignStatusLabel, campaignStatusStyle } from "../../../../lib/campaign/status-labels";
import CampaignDetailClient from "./campaign-detail-client";

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const auth = await getXAuthContext();
  if (!auth) {
    redirect("/login");
  }

  const admin = getAdminClient();

  // Fetch campaign details
  const { data: campaign, error: campaignError } = await admin
    .from("campaigns")
    .select(
      `
      id,
      name,
      message_template,
      status,
      sender_account_id,
      schedule_at,
      send_delay_ms,
      created_at,
      updated_at
    `
    )
    .eq("id", id)
    .eq("user_id", auth.userId)
    .single();

  if (campaignError || !campaign) {
    return (
      <div className="flex min-h-screen bg-black">
        <Sidebar />
        <main className="ml-64 flex-1 flex flex-col">
          <TopNav xUsername={auth.username} />
          <div className="mt-20 flex-1 flex items-center justify-center">
            <div className="text-center">
              <p className="text-gray-400">Campaign not found</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Fetch campaign statistics
  const [leadsRes, sentRes, failedRes, pendingRes] = await Promise.allSettled([
    admin
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", id),
    admin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", id)
      .eq("status", "sent"),
    admin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", id)
      .eq("status", "failed"),
    admin
      .from("jobs")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", id)
      .eq("status", "pending"),
  ]);

  const stats = {
    totalLeads:
      leadsRes.status === "fulfilled" ? (leadsRes.value.count ?? 0) : 0,
    sent: sentRes.status === "fulfilled" ? (sentRes.value.count ?? 0) : 0,
    failed: failedRes.status === "fulfilled" ? (failedRes.value.count ?? 0) : 0,
    pending: pendingRes.status === "fulfilled" ? (pendingRes.value.count ?? 0) : 0,
  };

  const successRate =
    stats.totalLeads > 0
      ? Math.round((stats.sent / stats.totalLeads) * 100)
      : 0;

  return (
    <div className="flex min-h-screen bg-black">
      <Sidebar />

      <main className="ml-64 flex-1 flex flex-col">
        <TopNav xUsername={auth.username} />

        <div className="mt-20 flex-1 overflow-auto">
          <div className="p-8 space-y-8">
            {/* Campaign Header */}
            <section>
              <div className="mb-6">
                <a
                  href="/dashboard"
                  className="text-sm text-orange-400 hover:text-orange-300 transition"
                >
                  ← Back to Dashboard
                </a>
              </div>
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h1 className="text-3xl font-bold text-white">{campaign.name}</h1>
                  <div className="flex gap-2">
                    <a
                      href={`/api/campaigns/${id}/export?format=csv`}
                      className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-gray-300 hover:bg-white/10 transition"
                    >
                      Export CSV
                    </a>
                    <a
                      href={`/api/campaigns/${id}/export?format=json`}
                      className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-gray-300 hover:bg-white/10 transition"
                    >
                      Export JSON
                    </a>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span
                    className={`inline-flex px-3 py-1 rounded-full text-sm font-medium border ${campaignStatusStyle(campaign.status)}`}
                  >
                    {campaignStatusLabel(campaign.status)}
                  </span>
                  {campaign.status === "queued" && campaign.schedule_at ? (
                    <p className="text-sm text-gray-400">
                      Scheduled for {new Date(campaign.schedule_at).toLocaleString()}
                    </p>
                  ) : (
                    <p className="text-sm text-gray-400">
                      Created {new Date(campaign.created_at).toLocaleDateString()}
                    </p>
                  )}
                  <p className="text-sm text-gray-400">
                    {campaign.send_delay_ms
                      ? `Delay: ${(campaign.send_delay_ms / 1000).toFixed(1)}s between messages (campaign override)`
                      : "Delay: using your account-wide pacing setting"}
                  </p>
                </div>
              </div>
            </section>

            {/* Message Template */}
            <section className="rounded-lg border border-white/10 bg-white/5 p-6">
              <h2 className="text-lg font-semibold text-white mb-4">Message Template</h2>
              <div className="bg-black/50 rounded-lg p-4 border border-white/10">
                <p className="text-sm text-gray-300 whitespace-pre-wrap font-mono">
                  {campaign.message_template}
                </p>
              </div>
            </section>

            {/* Campaign Analytics */}
            <section>
              <h2 className="text-lg font-semibold text-white mb-4">Campaign Analytics</h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-gray-400">Total Leads</p>
                  <p className="mt-2 text-2xl font-bold text-white">{stats.totalLeads}</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-gray-400">Sent</p>
                  <p className="mt-2 text-2xl font-bold text-emerald-400">{stats.sent}</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-gray-400">Failed</p>
                  <p className="mt-2 text-2xl font-bold text-red-400">{stats.failed}</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-gray-400">Pending</p>
                  <p className="mt-2 text-2xl font-bold text-amber-400">{stats.pending}</p>
                </div>
              </div>
            </section>

            {/* Success Rate */}
            <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-white/10 bg-white/5 p-6">
                <p className="text-sm text-gray-400">Success Rate</p>
                <p className="mt-4 text-4xl font-bold text-emerald-400">{successRate}%</p>
                <p className="mt-2 text-xs text-gray-400">
                  {stats.sent} sent out of {stats.totalLeads} leads
                </p>
              </div>
            </section>

            {/* Per-Lead Tracking Table */}
            <CampaignDetailClient campaignId={id} />

            {/* Message History */}
            <MessageHistory campaignId={id} />

            {/* Activity Log */}
            <ActivityLog campaignId={id} />
          </div>
        </div>
      </main>
    </div>
  );
}
