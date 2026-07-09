"use client";

import { useActionState } from "react";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { updateProbabilitiesAction, type UpdateProbabilitiesState } from "./actions";
import { EDITABLE_STAGES } from "@/lib/data/stage-probabilities";

const STAGE_LABELS: Record<string, string> = {
  lead_generated: "Lead gerado",
  qualified: "Lead qualificado",
  meeting_done: "Reunião realizada",
  proposal_sent: "Proposta apresentada",
  closed_won: "Cotista integralizado",
};

type Props = {
  /** Mapa completo stage→probabilidade vindo de `getStageProbabilities` (server). */
  current: Record<string, number>;
};

const initialState: UpdateProbabilitiesState = {};

export function ProbabilitiesSection({ current }: Props) {
  const [state, formAction, pending] = useActionState(updateProbabilitiesAction, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {EDITABLE_STAGES.map((stage) => (
          <Field key={stage} label={STAGE_LABELS[stage] ?? stage} htmlFor={`prob_${stage}`}>
            <Input
              id={`prob_${stage}`}
              name={`prob_${stage}`}
              type="number"
              step="0.01"
              min={0}
              max={1}
              defaultValue={current[stage]}
              required
            />
          </Field>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending}>
          Salvar probabilidades
        </Button>
        {state.error ? (
          <span className="text-[12px] text-[var(--danger)]">{state.error}</span>
        ) : null}
        {state.ok ? (
          <span className="text-[12px] text-[var(--text-secondary)]">Probabilidades salvas.</span>
        ) : null}
      </div>
    </form>
  );
}
