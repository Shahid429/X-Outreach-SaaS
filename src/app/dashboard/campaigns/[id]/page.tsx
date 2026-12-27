import Link from "next/link";
import { redirect } from "next/navigation";
import { getXAuthContext } from "../../../../lib/auth/x-auth-context";
import { getAdminClient } from "../../../../lib/db/admin";
import { getCampaignStats } from "../../../../lib/campaign/queries";
import { SectionHeader } from "../../../../components/dashboard/section-header";
import { MessageHistory } from "../../../../components/campaigns/message-history";
import { ActivityLog } from "../../../../components/campaigns/activity-log";
import { DeliveryTrack } from "../../../../components/ui/delivery-track";
import { EmptyState } from "../../../../components/ui/empty-state";
import { LocalTime } from "../../../../components/ui/local-time";
import { StatusBadge } from "../../../../components/ui/status-badge";
import CampaignDetailClient from "./campaign-detail-client";
import { DetailActions } from "./detail-actions";

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const auth = await getXAuthContext();
  if (!auth) {
    redirect("/login");
  }

  const { data: campaign } = await getAdminClient()
    .from("campaigns")
    .select("id,name,campaign_type,message_template,status,schedule_at,send_delay_ms,created_at")
    .eq("id", id)
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (!campaign) {
    return (
      <EmptyState
        title="Campaign not found"
        description="It may have been deleted, or it belongs to a different sign-in."
        action={<Link href="/dashboard/campaigns" className="btn-secondary">Back to campaigns</Link>}
      />
    );
  }

  const stats = await getCampaignStats(id, auth.userId);
  const undelivered = stats.failed + stats.blocked;

  return (
    <div className="space-y-10">
      <div>
        <Link href="/dashboard/campaigns" className="link text-sm text-mute">Campaigns</Link>
        <div className="mt-3">
          <SectionHeader
            title={campaign.name}
            action={<DetailActions campaign={{ id, name: campaign.name, status: campaign.status }} />}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-mute">
          <StatusBadge kind="campaign" status={campaign.status} />
          {campaign.status === "queued" && campaign.schedule_at ? (
            <span>Starts <LocalTime value={campaign.schedule_at} /></span>
          ) : (
            <span>Created <LocalTime value={campaign.created_at} format="date" /></span>
          )}
          <span>
            {campaign.send_delay_ms
              ? `${(campaign.send_delay_ms / 1000).toFixed(1)}s between messages`
              : "Default delay between messages"}
          </span>
        </div>
      </div>

      <section aria-label="Delivery" className="border-y py-6">
        <DeliveryTrack total={stats.total} sent={stats.sent} failed={undelivered} running={campaign.status === "running"} />
        <dl className="mt-5 grid grid-cols-2 gap-y-5 sm:grid-cols-4">
          {[
            ["Leads", stats.total],
            ["Sent", stats.sent],
            ["Failed", stats.failed],
            ["Blocked", stats.blocked],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-mute">{label}</dt>
              <dd className="mt-0.5 text-2xl font-semibold tracking-tight">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {campaign.campaign_type !== "custom_message" && (
        <section>
          <h2 className="text-lg font-semibold">Message</h2>
          <p className="panel mt-3 max-w-2xl whitespace-pre-wrap px-5 py-4 text-[15px] leading-7">
            {campaign.message_template}
          </p>
        </section>
      )}

      <CampaignDetailClient campaignId={id} />
      <MessageHistory campaignId={id} />
      <ActivityLog campaignId={id} />
    </div>
  );
}
