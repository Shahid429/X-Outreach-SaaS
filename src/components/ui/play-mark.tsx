/** The play triangle from the HypeCraft mark. Marks "you are here" and live progress. */
export function PlayMark({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg viewBox="0 0 10 12" fill="currentColor" aria-hidden className={className}>
      <path d="M0 0 10 6 0 12Z" />
    </svg>
  );
}
