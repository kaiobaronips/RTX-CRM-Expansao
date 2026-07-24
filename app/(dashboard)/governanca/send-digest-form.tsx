"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { sendDigestAction, type SendDigestState } from "./actions";

const INITIAL_STATE: SendDigestState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="secondary" size="sm" disabled={pending}>
      {pending ? "Enviando…" : "Enviar digest à diretoria"}
    </Button>
  );
}

type Props = {
  week: string;
  canManage: boolean;
};

/** Botão de envio do digest — só renderizado quando canManage (decidido em page.tsx). */
export function SendDigestForm({ week, canManage }: Props) {
  const [state, formAction] = useActionState(sendDigestAction, INITIAL_STATE);

  if (!canManage) return null;

  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="weekStart" value={week} />
      <SubmitButton />
      {state.error ? (
        <span className="text-[12px] text-[var(--danger)]">{state.error}</span>
      ) : null}
      {state.ok ? (
        <span className="text-[12px] text-[var(--text-secondary)]">
          Enviado para {state.recipients} destinatários
        </span>
      ) : null}
    </form>
  );
}
