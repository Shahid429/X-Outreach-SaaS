const TONES = {
  error: "border-bad/30 bg-bad/5 text-bad",
  warning: "border-warn/30 bg-warn/5 text-warn",
  info: "border-line-strong bg-white text-ink",
};

export function Notice({ tone = "info", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={`whitespace-pre-line rounded-md border px-4 py-3 text-sm leading-6 ${TONES[tone]}`}
    >
      {children}
    </div>
  );
}
