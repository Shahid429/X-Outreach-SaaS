import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import { decodeXSession, getXSessionCookieName } from "../../lib/x/session";
import { getXAuthContext } from "../../lib/auth/x-auth-context";
import { getAdminClient } from "../../lib/db/admin";
import { Sidebar } from "../../components/layout/sidebar";
import { TopNav } from "../../components/layout/top-nav";

async function fetchDashboardMetrics(admin: any, authUserId: string) {
  try {
    const results = await Promise.allSettled([
      admin.from("x_accounts").select("id", { count: "exact", head: true }).eq("user_id", authUserId),
      admin
        .from("campaigns")
        .select("id,name,status,created_at", { count: "exact" })
        .eq("user_id", authUserId)
        .order("created_at", { ascending: false })
        .limit(5),
      admin
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("user_id", authUserId),
      admin
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("user_id", authUserId)
        .eq("status", "sent"),
      admin
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("user_id", authUserId)
        .eq("status", "failed"),
      admin
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .eq("user_id", authUserId),
    ]);

    const [accountsRes, campaignsRes, leadsRes, sentRes, failedRes, repliesRes] = results.map((r) =>
      r.status === "fulfilled" ? r.value : null
    );

    return {
      accounts: accountsRes?.count ?? 0,
      campaigns: campaignsRes?.data ?? [],
      totalLeads: leadsRes?.count ?? 0,
      totalSent: sentRes?.count ?? 0,
      totalFailed: failedRes?.count ?? 0,
      totalReplies: repliesRes?.count ?? 0,
      error: null,
    };
  } catch (err) {
    return {
      accounts: 0,
      campaigns: [],
      totalLeads: 0,
      totalSent: 0,
      totalFailed: 0,
      totalReplies: 0,
      error: err instanceof Error ? err.message : "Failed to load dashboard metrics",
    };
  }
}

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const xSession = decodeXSession(cookieStore.get(getXSessionCookieName())?.value);

  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-black px-6 py-12">
        <div className="rounded-lg border border-white/10 bg-white/5 p-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-gray-400">
            Configuration needed
          </p>
          <h1 className="mt-4 text-2xl font-bold text-white">
            Set Supabase env vars to enable auth
          </h1>
          <p className="mt-4 max-w-2xl text-gray-300">
            Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to your .env.local file to start the auth flow.
          </p>
        </div>
      </div>
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !xSession) {
    redirect("/login");
  }

  const auth = await getXAuthContext();
  const admin = auth ? getAdminClient() : null;
  const authUserId = auth?.userId;

  const metrics = authUserId && admin
    ? await fetchDashboardMetrics(admin, authUserId)
    : {
        accounts: 0,
        campaigns: [],
        totalLeads: 0,
        totalSent: 0,
        totalFailed: 0,
        totalReplies: 0,
        error: "Unable to load metrics",
      };

  const replyRate = metrics.totalSent > 0 ? Math.round((metrics.totalReplies / metrics.totalSent) * 100) : 0;
  const successRate = metrics.totalLeads > 0 ? Math.round((metrics.totalSent / metrics.totalLeads) * 100) : 0;

  const metricCards = [
    { label: "Connected X accounts", value: String(metrics.accounts) },
    { label: "Total leads imported", value: String(metrics.totalLeads) },
    { label: "Messages sent", value: String(metrics.totalSent) },
    { label: "Messages failed", value: String(metrics.totalFailed) },
    { label: "Replies received", value: String(metrics.totalReplies) },
    { label: "Reply rate", value: `${replyRate}%` },
  ];

  return (
    <div className="flex min-h-screen bg-black">
      <Sidebar />
      
      <main className="ml-64 flex-1 flex flex-col">
        <TopNav user={user} xUsername={xSession?.username} />
        
        <div className="mt-20 flex-1 overflow-auto">
          <div className="p-8 space-y-8">
            {/* Error Alert */}
            {metrics.error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4">
                <p className="text-sm text-red-300">{metrics.error}</p>
              </div>
            )}

            {/* Metrics Grid */}
            <section>
              <h2 className="mb-6 text-xl font-semibold text-white">Overview</h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {metricCards.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-lg border border-white/10 bg-white/5 p-4 backdrop-blur-sm"
                  >
                    <p className="text-xs text-gray-400">{metric.label}</p>
                    <p className="mt-3 text-2xl font-bold text-white">{metric.value}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Campaign Management & Message Tracking */}
            <section>
              <h2 className="mb-6 text-xl font-semibold text-white">Recent Campaigns</h2>
              <div className="rounded-lg border border-white/10 bg-white/5 p-8 text-center">
                <p className="text-gray-400">View your campaigns from the Campaigns page</p>
                <Link 
                  href="/dashboard/campaigns"
                  className="mt-4 inline-block rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700 transition-colors"
                >
                  Go to Campaigns
                </Link>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
