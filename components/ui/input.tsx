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
      <label htmlFor={htmlFor} className="block text-[12px] font-medium leading-4 text-[var(--text)] mb-1">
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
      className={`h-10 w-full px-3 rounded-none bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1 ${className}`}
      {...props}
    />
  );
}

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Mesma linguagem visual do Input (border strong, focus outline), flat, sem radius. */
export function Textarea({ className = "", ...props }: TextareaProps) {
  return (
    <textarea
      className={`min-h-[80px] w-full px-3 py-2 rounded-none bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1 ${className}`}
      {...props}
    />
  );
}
