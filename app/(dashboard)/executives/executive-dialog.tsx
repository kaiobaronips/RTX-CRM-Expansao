"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { EXECUTIVE_STATUS_OPTIONS } from "./status";
import { createExecutive, updateExecutive, type ExecutiveFormState } from "./actions";

const INITIAL_STATE: ExecutiveFormState = {};

export type ExecutiveRecord = {
  id: string;
  name: string;
  branch_id: string;
  status: string;
  start_date: string | null;
  management_fee_rate: number | null;
  commission_rate: number | null;
};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" disabled={pending}>
      {pending ? "Salvando…" : label}
    </Button>
  );
}

/** Converte taxa decimal do banco (0.002) para "% ao mês" exibido no form (0.2). */
function rateToPercentInput(rate: number | null): string {
  return rate === null || rate === undefined ? "" : String(rate * 100);
}

type Props = {
  branches: { id: string; name: string }[];
  executive?: ExecutiveRecord;
};

export function ExecutiveDialog({ branches, executive }: Props) {
  const isEdit = Boolean(executive);
  const action = isEdit ? updateExecutive : createExecutive;
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(action, INITIAL_STATE);

  // Reset/close em resposta ao sucesso da action, ajustado durante o render
  // (mesmo padrão de new-branch-dialog.tsx: evita o round-trip de um useEffect).
  const [lastHandledState, setLastHandledState] = useState(state);
  if (state !== lastHandledState) {
    setLastHandledState(state);
    if (state.ok) {
      setOpen(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        {isEdit ? (
          <Button variant="ghost" size="sm">Editar</Button>
        ) : (
          <Button variant="primary">+ Novo Executivo</Button>
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] max-w-[95vw] border border-[var(--border-strong)] rounded-[2px] bg-[var(--bg-surface)] p-0">
          <form action={formAction} className="flex flex-col">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <Dialog.Title className="text-[18px] font-normal leading-6 text-[var(--text)]">
                {isEdit ? "Editar Executivo" : "Novo Executivo"}
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                Cadastro de executivo responsável por uma praça.
              </Dialog.Description>
            </div>

            <div className="flex flex-col gap-4 px-5 py-5 max-h-[calc(90vh-126px)] overflow-y-auto">
            {isEdit ? <input type="hidden" name="id" value={executive!.id} /> : null}

            <div className="grid grid-cols-2 gap-4">
              <Field label="Nome" htmlFor="name">
                <Input id="name" name="name" required defaultValue={executive?.name ?? ""} />
              </Field>

              <Field label="Praça" htmlFor="branchId">
                <Select
                  id="branchId"
                  name="branchId"
                  required
                  defaultValue={executive?.branch_id ?? ""}
                >
                  <option value="" disabled>Selecione…</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </Select>
              </Field>

              <Field label="Status" htmlFor="status">
                <Select
                  id="status"
                  name="status"
                  defaultValue={executive?.status ?? "hiring"}
                >
                  {EXECUTIVE_STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </Select>
              </Field>

              <Field label="Data de início" htmlFor="startDate">
                <Input
                  id="startDate"
                  name="startDate"
                  type="date"
                  defaultValue={executive?.start_date ?? ""}
                />
              </Field>

              <Field label="Fee de gestão (% ao mês)" htmlFor="managementFeeRate">
                <Input
                  id="managementFeeRate"
                  name="managementFeeRate"
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={rateToPercentInput(executive?.management_fee_rate ?? null)}
                />
              </Field>

              <Field label="Comissão (% ao mês)" htmlFor="commissionRate">
                <Input
                  id="commissionRate"
                  name="commissionRate"
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={rateToPercentInput(executive?.commission_rate ?? null)}
                />
              </Field>
            </div>

            <label className="flex items-center gap-2 text-[14px] text-[var(--text)]">
              <input type="checkbox" name="makeResponsible" className="h-4 w-4" />
              Definir como responsável pela praça (se ainda não houver um)
            </label>

            {state.error ? (
              <p className="text-[12px] text-[var(--danger)]">{state.error}</p>
            ) : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--border)] bg-[var(--bg-surface-subtle)] px-5 py-3">
              <Dialog.Close asChild>
                <Button type="button" variant="ghost">Cancelar</Button>
              </Dialog.Close>
              <SubmitButton label={isEdit ? "Salvar alterações" : "Salvar executivo"} />
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
