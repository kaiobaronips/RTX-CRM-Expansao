"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { winOpportunity, type CrmActionState } from "./actions";

const SELECT_CLASS =
  "h-9 w-full px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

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
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] max-w-[95vw] max-h-[85vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6">
          <Dialog.Title className="text-[16px] font-semibold text-[var(--text)] mb-4">
            Integralização — {leadName}
          </Dialog.Title>
          <Dialog.Description className="sr-only">
            Registra o aporte do cotista e converte a oportunidade em ganha.
          </Dialog.Description>

          <form action={formAction} className="flex flex-col gap-4">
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
              <select id="productId" name="productId" defaultValue="" className={SELECT_CLASS}>
                <option value="">— sem produto —</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </Field>

            <Field label="Assessor" htmlFor="advisorId">
              <select
                id="advisorId"
                name="advisorId"
                defaultValue={defaultAdvisorId ?? ""}
                className={SELECT_CLASS}
              >
                <option value="">— sem assessor —</option>
                {advisors.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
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
