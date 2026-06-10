import type { ReactNode } from "react";
import { cn } from "../lib/utils";

type FeatureCardProps = {
  eyebrow?: string;
  title: string;
  description: string;
  className?: string;
  children?: ReactNode;
};

export function FeatureCard({
  eyebrow,
  title,
  description,
  className,
  children,
}: FeatureCardProps) {
  return (
    <article
      className={cn(
        "rounded-3xl border border-white/10 bg-white/5 p-6 shadow-glow backdrop-blur-sm",
        className,
      )}
    >
      {eyebrow ? (
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.32em] text-amber-200/80">
          {eyebrow}
        </p>
      ) : null}
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-300">{description}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </article>
  );
}
