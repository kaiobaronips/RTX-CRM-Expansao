import { type ReactNode } from "react";

type Props = {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function Panel({ title, actions, children, className = "" }: Props) {
  return (
    <section className={`bg-[var(--bg-surface)] border border-[var(--border)] ${className}`}>
      {title ? (
        <div className="px-5 h-12 flex items-center justify-between border-b border-[var(--border)]">
          <h2 className="text-[16px] font-semibold text-[var(--text)]">{title}</h2>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className="p-5">{children}</div>
    </section>
  );
}
