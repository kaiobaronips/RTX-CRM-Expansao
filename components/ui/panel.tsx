import { type ReactNode } from "react";

type Props = {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function Panel({ title, actions, children, className = "" }: Props) {
  return (
    <section className={`min-w-0 border border-[var(--border)] rounded-[2px] bg-[var(--bg-surface)] ${className}`}>
      {title ? (
        <div className="flex min-h-[57px] items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg-surface-subtle)] px-4 py-[14px]">
          <h2 className="text-[16px] font-medium leading-[22px] text-[var(--text)]">{title}</h2>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className="p-4">{children}</div>
    </section>
  );
}
