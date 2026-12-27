import {
  campaignStatusLabel,
  campaignStatusStyle,
  leadStatusLabel,
  leadStatusStyle,
} from "../../lib/campaign/status-labels";

export function StatusBadge({ kind, status }: { kind: "campaign" | "lead"; status: string }) {
  const style = kind === "campaign" ? campaignStatusStyle(status) : leadStatusStyle(status);
  const label = kind === "campaign" ? campaignStatusLabel(status) : leadStatusLabel(status);
  return (
    <span className={`inline-flex whitespace-nowrap rounded px-2 py-0.5 text-[13px] font-medium ${style}`}>
      {label}
    </span>
  );
}
