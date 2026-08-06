"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { winOpportunity, type CrmActionState } from "./actions";

const INITIAL_STATE: CrmActionState = {};

function todayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" disabled={pending}>
      {pending ? "Registrando…" : "Registrar integralização"}
    </Button>
  );
}

type Props = {
  opportunityId: string;
  leadName: string;
  branchId: string;
  defaultValue: number;
  products: { id: string; name: string }[];
  advisors: { id: string; name: string }[];
  defaultAdvisorId?: string | null;
};

export function WinDialog({
  opportunityId,
  leadName,
  branchId,
  defaultValue,
  products,
  advisors,
  defaultAdvisorId,
}: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(winOpportunity, INITIAL_STATE);

  const [lastHandledState, setLastHandledState] = useState(state);
  if (state !== lastHandledState) {
    setLastHandledState(state);
    if (state.ok) setOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="primary" size="sm">Ganhou</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] max-w-[95vw] border border-[var(--border-strong)] rounded-[2px] bg-[var(--bg-surface)] p-0">
          <form action={formAction} className="flex flex-col">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <Dialog.Title className="text-[18px] font-normal leading-6 text-[var(--text)]">
                Integralização — {leadName}
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                Registra o aporte do cotista e converte a oportunidade em ganha.
              </Dialog.Description>
            </div>

            <div className="flex flex-col gap-4 px-5 py-5">
            <input type="hidden" name="opportunityId" value={opportunityId} />
            <input type="hidden" name="branchId" value={branchId} />

            <Field label="Valor do aporte (R$)" htmlFor="amount">
              <Input
                id="amount"
                name="amount"
                type="number"
                min={0.01}
                step="0.01"
                required
                defaultValue={defaultValue > 0 ? String(defaultValue) : ""}
              />
            </Field>

            <Field label="Data do aporte" htmlFor="contributionDate">
              <Input
                id="contributionDate"
                name="contributionDate"
                type="date"
                required
                defaultValue={todayISO()}
              />
            </Field>

            <Field label="Produto" htmlFor="productId">
              <Select id="productId" name="productId" defaultValue="">
                <option value="">— sem produto —</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>

            <Field label="Assessor" htmlFor="advisorId">
              <Select
                id="advisorId"
                name="advisorId"
                defaultValue={defaultAdvisorId ?? ""}
              >
                <option value="">— sem assessor —</option>
                {advisors.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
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
