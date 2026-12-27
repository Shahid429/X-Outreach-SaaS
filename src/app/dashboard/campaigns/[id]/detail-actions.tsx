"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { CampaignActions } from "../../../../components/campaigns/campaign-actions";

export function DetailActions({ campaign }: { campaign: { id: string; name: string; status: string } }) {
  const router = useRouter();

  // The header and delivery bar are server-rendered, so refresh them while sending.
  useEffect(() => {
    if (campaign.status !== "running") return;
    const interval = setInterval(() => router.refresh(), 8000);
    return () => clearInterval(interval);
  }, [campaign.status, router]);

  return (
    <CampaignActions
      campaign={campaign}
      onChanged={() => router.refresh()}
      onDeleted={() => router.push("/dashboard/campaigns")}
    />
  );
}
