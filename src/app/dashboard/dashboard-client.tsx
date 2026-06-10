"use client";

import { useState } from "react";
import { CreateCampaignForm } from "../../components/campaigns/create-campaign-form";
import { SectionHeader } from "../../components/dashboard/section-header";

export function DashboardClient() {
  const [refreshCampaigns, setRefreshCampaigns] = useState(0);

  function handleCampaignSuccess() {
    setRefreshCampaigns((prev) => prev + 1);
  }

  return (
    <div className="space-y-8">
      {/* Campaign Management Section */}
      <section className="space-y-6">
        <SectionHeader
          title="Campaign Builder"
          description="Create and manage your outreach campaigns"
        />

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="rounded-lg border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
              <CreateCampaignForm onSuccess={handleCampaignSuccess} />
            </div>
          </div>
          
          <div className="rounded-lg border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
            <h3 className="text-sm font-semibold text-white">Getting Started</h3>
            <ol className="mt-4 space-y-3 text-xs text-gray-400">
              <li className="flex gap-3">
                <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-orange-400 font-semibold">1</span>
                <span>Connect your X account</span>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-orange-400 font-semibold">2</span>
                <span>Create campaign name</span>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-orange-400 font-semibold">3</span>
                <span>Write message template</span>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-orange-400 font-semibold">4</span>
                <span>Import CSV leads</span>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-orange-400 font-semibold">5</span>
                <span>Start campaign</span>
              </li>
            </ol>
          </div>
        </div>

        <div className="rounded-lg border border-white/10 bg-white/5 backdrop-blur-sm overflow-hidden">
          <div className="border-b border-white/10 px-6 py-4">
            <h3 className="font-semibold text-white">Recent Campaigns</h3>
          </div>
          <div className="p-6 text-center">
            <p className="text-gray-400">View and manage campaigns from the Campaigns page</p>
          </div>
        </div>
      </section>

      {/* Message Tracking Section */}
      <section className="space-y-6">
        <SectionHeader
          title="Message Tracking"
          description="Monitor DM delivery, status, and replies"
        />

        <div className="rounded-lg border border-white/10 bg-white/5 backdrop-blur-sm overflow-hidden">
          <div className="border-b border-white/10 px-6 py-4">
            <h3 className="font-semibold text-white">Message Activity</h3>
          </div>
          <div className="p-6 text-center overflow-x-auto">
            <p className="text-gray-400">Message activity will appear here after campaigns are sent</p>
          </div>
        </div>
      </section>

      {/* CSV Format Reference */}
      <section className="space-y-6">
        <SectionHeader
          title="CSV Format Guide"
          description="Import leads in the correct format"
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
            <h3 className="font-semibold text-white mb-4">Example CSV</h3>
            <div className="rounded-lg bg-black/50 p-4 overflow-x-auto">
              <pre className="text-xs text-gray-300 font-mono">
{`username,display_name,x_url
founder1,John Founder,https://x.com/founder1
founder2,Jane Builder,https://x.com/founder2
founder3,Bob Visionary,https://x.com/bob`}
              </pre>
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
            <h3 className="font-semibold text-white mb-4">Template Variables</h3>
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-gray-400">
                  <code className="text-orange-400 font-mono">{"{{username}}"}</code>
                </p>
                <p className="text-xs text-gray-500 mt-1">X handle (e.g., founder1)</p>
              </div>
              <div>
                <p className="text-gray-400">
                  <code className="text-orange-400 font-mono">{"{{display_name}}"}</code>
                </p>
                <p className="text-xs text-gray-500 mt-1">Display name (e.g., John Founder)</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
