import { formatDateBR } from "@/lib/format";
import { MoveStageForm } from "./move-stage-form";
import { WinDialog } from "./win-dialog";
import { LoseDialog } from "./lose-dialog";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export type OpportunityCardData = {
  id: string;
  leadName: string;
  branchId: string;
  potentialValue: number;
  probability: number;
  expectedCloseDate: string | null;
  executiveName: string | null;
  advisorId: string | null;
  advisorName: string | null;
  canPrev: boolean;
  canNext: boolean;
};

type Props = {
  opportunity: OpportunityCardData;
  products: { id: string; name: string }[];
  advisors: { id: string; name: string }[];
};

/** Card flat do funil kanban — sem sombra/radius, cor semântica via var(--*). */
export function OpportunityCard({ opportunity, products, advisors }: Props) {
  const peopleLine =
    [opportunity.executiveName, opportunity.advisorName].filter(Boolean).join(" · ") || "—";

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border)] p-3 flex flex-col gap-2">
      <span className="text-[14px] font-semibold text-[var(--accent)]">{opportunity.leadName}</span>
      <span className="text-[14px] font-semibold text-[var(--text)]">
        {currency.format(opportunity.potentialValue)}
      </span>
      <span className="text-[12px] text-[var(--text-secondary)]">
        prob. {(opportunity.probability * 100).toFixed(0)}%
      </span>
      <span className="text-[12px] text-[var(--text-secondary)]">
        {formatDateBR(opportunity.expectedCloseDate)}
      </span>
      <span className="text-[12px] text-[var(--text-muted)]">{peopleLine}</span>

      <div className="flex items-center justify-between pt-1 border-t border-[var(--border)]">
        <MoveStageForm
          opportunityId={opportunity.id}
          canPrev={opportunity.canPrev}
          canNext={opportunity.canNext}
        />
        <div className="flex items-center gap-1">
          <WinDialog
            opportunityId={opportunity.id}
            leadName={opportunity.leadName}
            branchId={opportunity.branchId}
            defaultValue={opportunity.potentialValue}
            products={products}
            advisors={advisors}
            defaultAdvisorId={opportunity.advisorId}
          />
          <LoseDialog opportunityId={opportunity.id} leadName={opportunity.leadName} />
        </div>
      </div>
    </div>
  );
}
