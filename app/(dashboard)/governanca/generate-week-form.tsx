"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { generateWeeklyAction, type WeeklyActionState } from "./actions";

const INITIAL_STATE: WeeklyActionState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" size="sm" disabled={pending}>
      {pending ? "Gerando…" : "Gerar one-pager da semana"}
    </Button>
  );
}

type Props = {
  defaultWeekStart: string;
  canGenerate: boolean;
};

/** Form do header do Panel — só renderizado quando canGenerate (decidido em page.tsx). */
export function GenerateWeekForm({ defaultWeekStart, canGenerate }: Props) {
  const [state, formAction] = useActionState(generateWeeklyAction, INITIAL_STATE);

  if (!canGenerate) {
    return (
      <p className="text-[13px] text-[var(--text-secondary)]">
        Somente a diretoria gera o one-pager.
      </p>
    );
  }

  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="date" name="weekStart" defaultValue={defaultWeekStart} className="h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1" />
      <SubmitButton />
      {state.error ? (
        <span className="text-[12px] text-[var(--danger)]">{state.error}</span>
      ) : null}
      {state.ok ? (
        <span className="text-[12px] text-[var(--text-secondary)]">
          {state.generated} praças
        </span>
      ) : null}
    </form>
  );
}
