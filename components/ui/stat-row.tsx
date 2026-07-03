type Item = { value: string; label: string; sublabel?: string; accent?: boolean };

export function StatRow({ items }: { items: Item[] }) {
  return (
    <div className="flex bg-[var(--bg-surface)] border border-[var(--border)] divide-x divide-[var(--border)] overflow-x-auto">
      {items.map((it) => (
        <div key={it.label} className="flex-1 min-w-[140px] px-5 py-4">
          <div className={`text-[24px] font-bold leading-tight ${it.accent ? "text-[var(--accent)]" : "text-[var(--text)]"}`}>
            {it.value}
          </div>
          <div className="text-[14px] font-semibold text-[var(--text)] mt-1">{it.label}</div>
          {it.sublabel ? (
            <div className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)] mt-0.5">{it.sublabel}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
