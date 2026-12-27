interface SectionHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

/** Page title row. One per page. */
export function SectionHeader({ title, description, action }: SectionHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1.5 text-[15px] text-mute">{description}</p>}
      </div>
      {action}
    </div>
  );
}
