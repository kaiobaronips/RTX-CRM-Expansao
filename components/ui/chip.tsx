import { type ReactNode } from "react";

type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

const styles: Record<Tone, string> = {
  neutral: "bg-[var(--neutral-bg)] text-[var(--neutral)]",
  accent: "bg-[var(--accent-soft)] text-[var(--accent-text)]",
  success: "bg-[var(--success-bg)] text-[var(--success)]",
  warning: "bg-[var(--warning-bg)] text-[var(--warning)]",
  danger: "bg-[var(--danger-bg)] text-[var(--danger)]",
};

export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return (
    <span
      className={`inline-flex items-center gap-[6px] rounded-[12px] px-2 py-[3px] text-[12px] leading-4 before:h-[6px] before:w-[6px] before:rounded-full before:bg-current before:content-[''] ${styles[tone]}`}
    >
      {children}
    </span>
  );
}
