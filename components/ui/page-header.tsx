import { type ReactNode } from "react";

type Props = {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
};

/** Cabeçalho padrão de página (Carbon): título grande e leve, descrição opcional
 *  e ações à direita, separado do conteúdo por uma linha. */
export function PageHeader({ eyebrow, title, description, actions }: Props) {
  return (
    <div className="flex min-h-[84px] items-start justify-between gap-5 border-b border-[var(--border)] pb-5">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="m-0 mb-[6px] text-[12px] leading-4 text-[var(--text-muted)]">{eyebrow}</p>
        ) : null}
        <h1 className="m-0 text-[32px] font-normal leading-10 text-[var(--text)]">{title}</h1>
        {description ? (
          <p className="mt-[6px] mb-0 max-w-[680px] text-[14px] leading-5 text-[var(--text-secondary)]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
