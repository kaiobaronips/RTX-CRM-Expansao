type Props = {
  title: string;
  description?: string;
};

export function EmptyState({ title, description }: Props) {
  return (
    <div className="py-10 text-center">
      <div className="text-[13px] font-medium text-[var(--text-secondary)]">{title}</div>
      {description ? (
        <div className="text-[12px] text-[var(--text-muted)] mt-1">{description}</div>
      ) : null}
    </div>
  );
}
