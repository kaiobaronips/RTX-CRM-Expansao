export function Topbar() {
  return (
    <header className="h-[58px] shrink-0 flex items-center gap-4 px-5 bg-[var(--bg-surface)] border-b border-[var(--border)] print:hidden">
      <input
        type="search"
        placeholder="Buscar…"
        disabled
        title="Disponível no M2"
        className="h-[42px] w-full max-w-[420px] px-3 bg-[var(--bg-control)] border border-[var(--border)] text-[14px] text-[var(--text)] placeholder:text-[var(--text-muted)] disabled:cursor-not-allowed focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1"
      />
      <div className="flex-1" />
    </header>
  );
}
