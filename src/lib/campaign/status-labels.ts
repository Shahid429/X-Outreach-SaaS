// Single source of truth for how campaign and lead/message statuses are
// labeled and colored, so the campaigns list, campaign detail header, and the
// per-lead tracking table can never render the same status differently.

export const CAMPAIGN_STATUS_STYLES: Record<string, string> = {
  draft: "bg-ink/5 text-mute",
  queued: "bg-ink/10 text-ink",
  running: "bg-lime text-ink",
  paused: "bg-warn/10 text-warn",
  stopped: "bg-ink/5 text-mute",
  completed: "bg-good/10 text-good",
  failed: "bg-bad/10 text-bad",
};

export const CAMPAIGN_STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  queued: "Scheduled",
  running: "Running",
  paused: "Paused",
  stopped: "Stopped",
  completed: "Completed",
  failed: "Failed",
};

export const LEAD_STATUS_STYLES: Record<string, string> = {
  pending: "bg-ink/5 text-mute",
  processing: "bg-lime text-ink",
  sent: "bg-good/10 text-good",
  failed: "bg-bad/10 text-bad",
  blocked: "bg-warn/10 text-warn",
  cancelled: "bg-ink/5 text-mute",
  unresolved: "bg-warn/10 text-warn",
};

export const LEAD_STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  processing: "Sending…",
  sent: "Sent",
  failed: "Failed",
  blocked: "Blocked",
  cancelled: "Cancelled",
  unresolved: "Not found",
};

export function campaignStatusStyle(status: string): string {
  return CAMPAIGN_STATUS_STYLES[status] ?? CAMPAIGN_STATUS_STYLES.draft;
}

export function campaignStatusLabel(status: string): string {
  return CAMPAIGN_STATUS_LABELS[status] ?? status;
}

export function leadStatusStyle(status: string): string {
  return LEAD_STATUS_STYLES[status] ?? LEAD_STATUS_STYLES.pending;
}

export function leadStatusLabel(status: string): string {
  return LEAD_STATUS_LABELS[status] ?? status;
}
