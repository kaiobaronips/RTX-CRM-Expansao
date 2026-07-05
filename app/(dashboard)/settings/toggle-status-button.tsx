"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { toggleUserStatus, type ToggleUserState } from "./actions";

const INITIAL_STATE: ToggleUserState = {};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="secondary" size="sm" disabled={pending}>
      {pending ? "…" : label}
    </Button>
  );
}

type Props = {
  id: string;
  status: string;
};

/** Botão Ativar/Inativar por linha da tabela de usuários (Configurações). */
export function ToggleStatusButton({ id, status }: Props) {
  const [state, formAction] = useActionState(toggleUserStatus, INITIAL_STATE);
  const label = status === "active" ? "Inativar" : "Ativar";

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <SubmitButton label={label} />
      {state.error ? <span className="text-[12px] text-[var(--danger)]">{state.error}</span> : null}
    </form>
  );
}
