"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { markPaidAction, type CommissionsActionState } from "./actions";

const INITIAL_STATE: CommissionsActionState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="secondary" size="sm" disabled={pending}>
      {pending ? "…" : "Baixar"}
    </Button>
  );
}

type Props = {
  id: string;
};

/** Ação de linha da tabela — renderizada só quando isAdmin && status === "pending". */
export function PayButton({ id }: Props) {
  const [state, formAction] = useActionState(markPaidAction, INITIAL_STATE);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <SubmitButton />
      {state.error ? <span className="text-[12px] text-[var(--danger)]">{state.error}</span> : null}
    </form>
  );
}
