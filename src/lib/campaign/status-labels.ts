// Single source of truth for how campaign and lead/message statuses are
// labeled and colored, so the campaigns list, campaign detail header, and the
// per-lead tracking table can never render the same status differently.

export const CAMPAIGN_STATUS_STYLES: Record<string, string> = {
  draft: "bg-gray-500/20 text-gray-300 border-gray-500/30",
  queued: "bg-sky-500/20 text-sky-300 border-sky-500/30",
  running: "bg-blue-500/20 text-blue-300 border-blue-500/30",
  paused: "bg-amber-500/20 text-amber-300 border-amber-500/30",
  stopped: "bg-rose-500/20 text-rose-300 border-rose-500/30",
  completed: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  failed: "bg-red-500/20 text-red-300 border-red-500/30",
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
  pending: "bg-slate-500/20 text-slate-300 border-slate-500/30",
  processing: "bg-blue-500/20 text-blue-300 border-blue-500/30 animate-pulse",
  sent: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  failed: "bg-red-500/20 text-red-300 border-red-500/30",
  blocked: "bg-amber-500/20 text-amber-300 border-amber-500/30",
  cancelled: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30",
  unresolved: "bg-orange-500/20 text-orange-300 border-orange-500/30",
};

export const LEAD_STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  processing: "Sending…",
  sent: "Sent",
  failed: "Failed",
  blocked: "Blocked",
  cancelled: "Cancelled",
  unresolved: "Unresolved",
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
