"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createOpportunity, type CrmActionState } from "./actions";

const SELECT_CLASS =
  "h-9 w-full px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

const INITIAL_STATE: CrmActionState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" disabled={pending}>
      {pending ? "Salvando…" : "Salvar oportunidade"}
    </Button>
  );
}

type Props = {
  leads: { id: string; full_name: string; branch_id: string }[];
  branches: { id: string; name: string }[];
};

export function OpportunityDialog({ leads, branches }: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(createOpportunity, INITIAL_STATE);

  const [lastHandledState, setLastHandledState] = useState(state);
  if (state !== lastHandledState) {
    setLastHandledState(state);
    if (state.ok) setOpen(false);
  }

  const branchNameById = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="primary">+ Nova Oportunidade</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] max-w-[95vw] max-h-[85vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6">
          <Dialog.Title className="text-[16px] font-semibold text-[var(--text)] mb-4">
            Nova Oportunidade
          </Dialog.Title>
          <Dialog.Description className="sr-only">
            Cria uma oportunidade no funil a partir de um lead existente, na etapa inicial.
          </Dialog.Description>

          <form action={formAction} className="flex flex-col gap-4">
            <Field label="Lead" htmlFor="leadId">
              <select id="leadId" name="leadId" required defaultValue="" className={SELECT_CLASS}>
                <option value="" disabled>Selecione…</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.full_name} ({branchNameById.get(l.branch_id) ?? "—"})
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Valor potencial (R$)" htmlFor="potentialValue">
              <Input
                id="potentialValue"
                name="potentialValue"
                type="number"
                min={0.01}
                step="0.01"
                required
              />
            </Field>

            <Field label="Data prevista" htmlFor="expectedCloseDate">
              <Input id="expectedCloseDate" name="expectedCloseDate" type="date" />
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
