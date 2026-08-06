import { type SelectHTMLAttributes } from "react";

/** Select nativo com a aparência Carbon (trigger 40px, borda forte, foco azul). */
export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`h-10 rounded-none border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--text)] focus:outline-none focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1 ${className}`}
      {...props}
    />
  );
}
