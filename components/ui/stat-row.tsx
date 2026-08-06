type Item = { value: string; label: string; sublabel?: string; accent?: boolean };

export function StatRow({ items }: { items: Item[] }) {
  return (
    <div className="grid grid-cols-2 border-t border-l border-[var(--border)] md:grid-cols-3 lg:grid-cols-4">
      {items.map((it) => (
        <div
          key={it.label}
          className={`min-w-0 border-r border-b border-[var(--border)] bg-[var(--bg-surface)] p-3 ${
            it.accent ? "border-t-[3px] border-t-[var(--accent)] bg-[var(--accent-soft)] pt-[9px]" : ""
          }`}
        >
          <div className="text-[12px] leading-4 text-[var(--text-secondary)]">{it.label}</div>
          <div
            className={`mt-[5px] block text-[32px] font-normal leading-[38px] tabular-nums whitespace-nowrap ${
              it.accent ? "text-[var(--accent-text)]" : "text-[var(--text)]"
            }`}
          >
            {it.value}
          </div>
          {it.sublabel ? (
            <div className="mt-1 text-[12px] leading-4 text-[var(--text-muted)]">{it.sublabel}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
