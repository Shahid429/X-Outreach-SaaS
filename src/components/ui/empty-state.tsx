export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-line-strong px-6 py-12">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 max-w-md text-sm leading-6 text-mute">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Placeholder rows that hold the page's shape while data loads. */
export function LoadingRows({ rows = 4, label }: { rows?: number; label: string }) {
  return (
    <div role="status" className="panel divide-y">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-6 px-4 py-5">
          <div className="h-3 w-2/5 rounded bg-line" />
          <div className="h-3 w-1/5 rounded bg-line" />
          <div className="h-3 w-1/6 rounded bg-line" />
        </div>
      ))}
    </div>
  );
}
