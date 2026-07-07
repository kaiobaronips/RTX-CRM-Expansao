import { type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";

type FieldProps = {
  label: string;
  htmlFor: string;
  children: ReactNode;
  hint?: string;
};

export function Field({ label, htmlFor, children, hint }: FieldProps) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="block text-[12px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] mb-1"
      >
        {label}
      </label>
      {children}
      {hint ? <div className="text-[12px] text-[var(--text-muted)] mt-1">{hint}</div> : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ className = "", ...props }: InputProps) {
  return (
    <input
      className={`h-9 w-full px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1 ${className}`}
      {...props}
    />
  );
}

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Mesma linguagem visual do Input (border strong, focus outline), flat, sem radius. */
export function Textarea({ className = "", ...props }: TextareaProps) {
  return (
    <textarea
      className={`min-h-[80px] w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1 ${className}`}
      {...props}
    />
  );
}
