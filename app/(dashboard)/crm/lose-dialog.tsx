"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { loseOpportunity, type CrmActionState } from "./actions";

const INITIAL_STATE: CrmActionState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="danger" disabled={pending}>
      {pending ? "Registrando…" : "Registrar perda"}
    </Button>
  );
}

type Props = {
  opportunityId: string;
  leadName: string;
};

export function LoseDialog({ opportunityId, leadName }: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(loseOpportunity, INITIAL_STATE);

  const [lastHandledState, setLastHandledState] = useState(state);
  if (state !== lastHandledState) {
    setLastHandledState(state);
    if (state.ok) setOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="ghost" size="sm">Perdeu</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] max-w-[95vw] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6">
          <Dialog.Title className="text-[16px] font-semibold text-[var(--text)] mb-4">
            Perda — {leadName}
          </Dialog.Title>
          <Dialog.Description className="sr-only">
            Encerra a oportunidade como perdida, com motivo opcional.
          </Dialog.Description>

          <form action={formAction} className="flex flex-col gap-4">
            <input type="hidden" name="id" value={opportunityId} />

            <Field label="Motivo da perda" htmlFor="lostReason">
              <Textarea id="lostReason" name="lostReason" />
            </Field>

            {state.error ? (
              <p className="text-[12px] text-[var(--danger)]">{state.error}</p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
              <Dialog.Close asChild>
                <Button type="button" variant="ghost">Cancelar</Button>
              </Dialog.Close>
              <SubmitButton />
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
