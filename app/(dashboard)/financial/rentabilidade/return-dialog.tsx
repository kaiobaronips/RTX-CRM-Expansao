"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { updateReturnAction, type ReturnsActionState } from "./actions";

const INITIAL_STATE: ReturnsActionState = {};

const FIELD_CLASS =
  "h-9 w-full px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" disabled={pending}>
      {pending ? "Salvando…" : "Salvar"}
    </Button>
  );
}

type Props = {
  id: string;
  investorName: string;
  amount: number;
  disposition: "paid" | "reinvested";
};

export function ReturnDialog({ id, investorName, amount, disposition }: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(updateReturnAction, INITIAL_STATE);

  // Fecha em resposta ao sucesso da action, ajustado durante o render
  // (mesmo padrão de decision-dialog.tsx: evita o round-trip de um useEffect).
  const [lastHandledState, setLastHandledState] = useState(state);
  if (state !== lastHandledState) {
    setLastHandledState(state);
    if (state.ok) setOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="secondary" size="sm">Editar</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[460px] max-w-[95vw] border border-[var(--border-strong)] rounded-[2px] bg-[var(--bg-surface)] p-0">
          <form action={formAction} className="flex flex-col">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <Dialog.Title className="text-[18px] font-normal leading-6 text-[var(--text)]">
                Editar rentabilidade
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-[13px] text-[var(--text-secondary)]">
                {investorName}
              </Dialog.Description>
            </div>

            <div className="flex flex-col gap-4 px-5 py-5">
            <input type="hidden" name="id" value={id} />
            <label className="flex flex-col gap-1">
              <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
                Valor (R$)
              </span>
              <input
                name="amount"
                defaultValue={String(amount).replace(".", ",")}
                inputMode="decimal"
                className={FIELD_CLASS}
                required
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
                Destino
              </span>
              <Select name="disposition" defaultValue={disposition}>
                <option value="paid">Paga ao cotista</option>
                <option value="reinvested">Reinvestida no saldo</option>
              </Select>
            </label>
            {state.error ? (
              <span className="text-[12px] text-[var(--danger)]">{state.error}</span>
            ) : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--border)] bg-[var(--bg-surface-subtle)] px-5 py-3">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">Cancelar</Button>
              </Dialog.Close>
              <SubmitButton />
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
