import { PlayMark } from "./play-mark";

type DeliveryTrackProps = {
  total: number;
  sent: number;
  /** Failed plus blocked. */
  failed: number;
  running?: boolean;
};

/** A campaign's delivery as one bar: sent, then not delivered, then still to go. */
export function DeliveryTrack({ total, sent, failed, running = false }: DeliveryTrackProps) {
  const percent = (n: number) => (total > 0 ? Math.min(100, (n / total) * 100) : 0);
  const sentPercent = percent(sent);
  const donePercent = Math.min(100, sentPercent + percent(failed));

  return (
    <div
      role="img"
      aria-label={`${sent} of ${total} sent, ${failed} not delivered`}
      className="relative h-3 w-full"
    >
      <div className="absolute inset-x-0 top-1 h-1 bg-line" />
      <div className="absolute left-0 top-1 h-1 bg-bad" style={{ width: `${donePercent}%` }} />
      <div className="absolute left-0 top-1 h-1 bg-ink" style={{ width: `${sentPercent}%` }} />
      {total > 0 && (
        <span className="absolute top-0" style={{ left: `calc(${donePercent}% - ${donePercent / 10}px)` }}>
          <PlayMark
            className={`h-3 w-2.5 ${running ? "text-lime [&_path]:stroke-ink" : "text-ink"} overflow-visible`}
          />
        </span>
      )}
    </div>
  );
}
