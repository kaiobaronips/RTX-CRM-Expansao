"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { createOpportunity, type CrmActionState } from "./actions";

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
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] max-w-[95vw] border border-[var(--border-strong)] rounded-[2px] bg-[var(--bg-surface)] p-0">
          <form action={formAction} className="flex flex-col">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <Dialog.Title className="text-[18px] font-normal leading-6 text-[var(--text)]">
                Nova Oportunidade
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                Cria uma oportunidade no funil a partir de um lead existente, na etapa inicial.
              </Dialog.Description>
            </div>

            <div className="flex flex-col gap-4 px-5 py-5">
            <Field label="Lead" htmlFor="leadId">
              <Select id="leadId" name="leadId" required defaultValue="">
                <option value="" disabled>Selecione…</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.full_name} ({branchNameById.get(l.branch_id) ?? "—"})
                  </option>
                ))}
              </Select>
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
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--border)] bg-[var(--bg-surface-subtle)] px-5 py-3">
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
