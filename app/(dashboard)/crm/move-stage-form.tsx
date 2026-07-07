"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { moveOpportunityStage, type CrmActionState } from "./actions";

const INITIAL_STATE: CrmActionState = {};

function MoveButton({
  direction,
  disabled,
  children,
}: {
  direction: "prev" | "next";
  disabled: boolean;
  children: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      name="direction"
      value={direction}
      variant="ghost"
      size="sm"
      disabled={disabled || pending}
    >
      {children}
    </Button>
  );
}

type Props = {
  opportunityId: string;
  canPrev: boolean;
  canNext: boolean;
};

/** Duas setas (‹ ›) num único form — o botão clicado define `direction` via seu `value`. */
export function MoveStageForm({ opportunityId, canPrev, canNext }: Props) {
  const [state, formAction] = useActionState(moveOpportunityStage, INITIAL_STATE);

  return (
    <form action={formAction} className="flex items-center gap-1">
      <input type="hidden" name="id" value={opportunityId} />
      <MoveButton direction="prev" disabled={!canPrev}>‹</MoveButton>
      <MoveButton direction="next" disabled={!canNext}>›</MoveButton>
      {state.error ? (
        <span className="text-[11px] text-[var(--danger)]">{state.error}</span>
      ) : null}
    </form>
  );
}
