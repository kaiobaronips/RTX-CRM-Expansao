import { type ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
};

const styles: Record<string, string> = {
  primary: "bg-[var(--accent)] text-white border border-[var(--accent)] hover:bg-[var(--accent-hover)]",
  secondary: "bg-[var(--bg-surface)] text-[var(--text)] border border-[var(--border-strong)] hover:bg-[var(--bg-control)]",
  ghost: "bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-control)]",
  danger: "bg-transparent text-[var(--danger)] border border-[var(--danger)] hover:bg-[var(--bg-control)]",
};

export function Button({ variant = "secondary", size = "md", className = "", ...props }: Props) {
  const h = size === "sm" ? "h-7 px-2 text-[12px]" : "h-8 px-3 text-[14px]";
  return (
    <button
      className={`inline-flex items-center gap-2 font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1 ${h} ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
