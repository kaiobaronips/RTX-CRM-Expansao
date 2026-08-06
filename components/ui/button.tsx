import { type ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
};

const styles: Record<string, string> = {
  primary:
    "border border-[var(--accent)] bg-[var(--accent)] text-white hover:border-[var(--accent-hover)] hover:bg-[var(--accent-hover)] disabled:border-[var(--disabled)] disabled:bg-[var(--disabled)] disabled:text-white",
  secondary:
    "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text)] hover:bg-[var(--bg-app)]",
  ghost:
    "border border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-app)]",
  danger:
    "border border-[var(--danger)] bg-transparent text-[var(--danger)] hover:bg-[var(--danger-bg)]",
};

export function Button({ variant = "secondary", size = "md", className = "", ...props }: Props) {
  const h =
    size === "sm"
      ? "h-5 min-h-5 min-w-[52px] px-2 text-[9px] leading-3"
      : "h-10 min-h-10 px-4 text-[13px] leading-[18px]";
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 font-normal cursor-pointer rounded-[2px] transition-colors duration-[120ms] disabled:opacity-100 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1 ${h} ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
