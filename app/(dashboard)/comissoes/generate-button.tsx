"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { generateCommissionsAction, type CommissionsActionState } from "./actions";

const INITIAL_STATE: CommissionsActionState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" size="sm" disabled={pending}>
      {pending ? "Gerando…" : "Gerar comissões do mês"}
    </Button>
  );
}

type Props = {
  periodStart: string;
};

/** Botão do header do Panel — só renderizado quando isAdmin (decidido em page.tsx). */
export function GenerateButton({ periodStart }: Props) {
  const [state, formAction] = useActionState(generateCommissionsAction, INITIAL_STATE);

  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="periodStart" value={periodStart} />
      <SubmitButton />
      {state.error ? (
        <span className="text-[12px] text-[var(--danger)]">{state.error}</span>
      ) : null}
      {state.ok ? (
        <span className="text-[12px] text-[var(--text-secondary)]">
          {state.generated} comissões geradas
        </span>
      ) : null}
    </form>
  );
}
