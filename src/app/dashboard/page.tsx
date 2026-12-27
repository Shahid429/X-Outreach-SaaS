import { redirect } from "next/navigation";
import Link from "next/link";
import { Check } from "lucide-react";
import { getXAuthContext } from "../../lib/auth/x-auth-context";
import { getAdminClient } from "../../lib/db/admin";
import { getCampaignStats } from "../../lib/campaign/queries";
import { SectionHeader } from "../../components/dashboard/section-header";
import { DeliveryTrack } from "../../components/ui/delivery-track";
import { StatusBadge } from "../../components/ui/status-badge";

const RECENT_LIMIT = 5;

async function loadHome(userId: string) {
  const admin = getAdminClient();
  const countMessages = (status: string) =>
    admin.from("messages").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", status);

  const [accounts, campaigns, leads, sent, failed, blocked] = await Promise.all([
    admin.from("x_accounts").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_active", true),
    admin
      .from("campaigns")
      .select("id,name,status")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(RECENT_LIMIT),
    admin.from("leads").select("id", { count: "exact", head: true }).eq("user_id", userId),
    countMessages("sent"),
    countMessages("failed"),
    countMessages("blocked"),
  ]);

  const recent = await Promise.all(
    (campaigns.data ?? []).map(async (campaign) => ({
      id: campaign.id as string,
      name: campaign.name as string,
      status: campaign.status as string,
      stats: await getCampaignStats(campaign.id, userId),
    })),
  );

  return {
    accounts: accounts.count ?? 0,
    leads: leads.count ?? 0,
    sent: sent.count ?? 0,
    undelivered: (failed.count ?? 0) + (blocked.count ?? 0),
    recent,
  };
}

export default async function DashboardPage() {
  const auth = await getXAuthContext();
  if (!auth) {
    redirect("/login");
  }

  const home = await loadHome(auth.userId);

  const steps = [
    { done: home.accounts > 0, title: "Connect an X account", detail: "Messages are sent from this account.", href: "/dashboard/accounts", cta: "Connect account" },
    { done: home.recent.length > 0, title: "Create a campaign", detail: "Write the message and add people who asked to hear from you.", href: "/dashboard/campaigns?new=1", cta: "Create campaign" },
    { done: home.sent > 0, title: "Start sending", detail: "Open the campaign, check the preview, then press Start.", href: "/dashboard/campaigns", cta: "Open campaigns" },
  ] as const;
  const nextStep = steps.findIndex((step) => !step.done);

  return (
    <div className="space-y-10">
      <SectionHeader
        title="Home"
        action={
          <Link href="/dashboard/campaigns?new=1" className="btn-primary">
            New campaign
          </Link>
        }
      />

      {nextStep !== -1 && (
        <section aria-labelledby="setup-heading">
          <h2 id="setup-heading" className="text-lg font-semibold">Finish setting up</h2>
          <ol className="panel mt-3 divide-y">
            {steps.map((step, i) => (
              <li key={step.title} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${
                    step.done ? "bg-ink text-lime" : "border border-line-strong text-mute"
                  }`}
                >
                  {step.done ? <Check size={15} aria-label="Done" /> : i + 1}
                </span>
                <div className="min-w-0 flex-1 basis-52">
                  <p className={`font-semibold ${step.done ? "text-mute" : ""}`}>{step.title}</p>
                  {!step.done && <p className="text-sm text-mute">{step.detail}</p>}
                </div>
                {i === nextStep && (
                  <Link href={step.href} className="btn-secondary btn-sm">{step.cta}</Link>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      <dl className="grid grid-cols-2 gap-y-6 border-y py-6 sm:grid-cols-4">
        {[
          ["Messages sent", home.sent],
          ["Not delivered", home.undelivered],
          ["Leads", home.leads],
          ["Active X accounts", home.accounts],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-mute">{label}</dt>
            <dd className="mt-1 text-3xl font-semibold tracking-tight">{value.toLocaleString("en-US")}</dd>
          </div>
        ))}
      </dl>

      {home.recent.length > 0 && (
        <section aria-labelledby="recent-heading">
          <div className="flex items-baseline justify-between">
            <h2 id="recent-heading" className="text-lg font-semibold">Recent campaigns</h2>
            <Link href="/dashboard/campaigns" className="link text-sm">All campaigns</Link>
          </div>
          <ul className="panel mt-3 divide-y">
            {home.recent.map(({ id, name, status, stats }) => (
              <li key={id}>
                <Link
                  href={`/dashboard/campaigns/${id}`}
                  className="grid items-center gap-x-6 gap-y-3 px-5 py-4 transition-colors hover:bg-page sm:grid-cols-[minmax(0,1fr)_6rem_minmax(0,1fr)_6rem]"
                >
                  <span className="truncate font-semibold">{name}</span>
                  <span><StatusBadge kind="campaign" status={status} /></span>
                  <DeliveryTrack
                    total={stats.total}
                    sent={stats.sent}
                    failed={stats.failed + stats.blocked}
                    running={status === "running"}
                  />
                  <span className="text-sm text-mute sm:text-right">{stats.sent} of {stats.total}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
