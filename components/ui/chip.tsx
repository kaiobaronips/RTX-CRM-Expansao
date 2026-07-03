import { type ReactNode } from "react";

type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

const styles: Record<Tone, string> = {
  neutral: "border-[var(--border-strong)] text-[var(--text-secondary)]",
  accent: "border-[var(--accent)] text-[var(--accent)]",
  success: "border-[var(--success)] text-[var(--success)]",
  warning: "border-[var(--warning)] text-[var(--warning)]",
  danger: "border-[var(--danger)] text-[var(--danger)]",
};

export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return (
    <span
      className={`inline-flex h-[22px] items-center px-2 text-[12px] font-semibold uppercase tracking-[0.28px] border bg-transparent ${styles[tone]}`}
    >
      {children}
    </span>
  );
}
