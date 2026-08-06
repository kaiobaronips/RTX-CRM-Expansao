"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ADVISOR_STATUS_OPTIONS, ADVISOR_COMMISSION_OPTIONS } from "./status";
import { createAdvisor, updateAdvisor, type AdvisorFormState } from "./actions";

const INITIAL_STATE: AdvisorFormState = {};

export type AdvisorRecord = {
  id: string;
  name: string;
  branch_id: string;
  executive_id: string | null;
  status: string;
  onboarding_start_date: string | null;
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

type Props = {
  branches: { id: string; name: string }[];
  executives: { id: string; name: string; branch_id: string }[];
  advisor?: AdvisorRecord;
};

export function AdvisorDialog({ branches, executives, advisor }: Props) {
  const isEdit = Boolean(advisor);
  const action = isEdit ? updateAdvisor : createAdvisor;
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(action, INITIAL_STATE);
  const [branchId, setBranchId] = useState(advisor?.branch_id ?? "");
  const [executiveId, setExecutiveId] = useState(advisor?.executive_id ?? "");

  // Reset/close em resposta ao sucesso da action, ajustado durante o render
  // (mesmo padrão de new-branch-dialog.tsx: evita o round-trip de um useEffect).
  const [lastHandledState, setLastHandledState] = useState(state);
  if (state !== lastHandledState) {
    setLastHandledState(state);
    if (state.ok) {
      setOpen(false);
      // Reset dos selects controlados para os defaults (no modo criação,
      // reabrir o dialog não deve manter a última praça/executivo escolhidos).
      setBranchId(advisor?.branch_id ?? "");
      setExecutiveId(advisor?.executive_id ?? "");
    }
  }

  function handleBranchChange(nextBranchId: string) {
    setBranchId(nextBranchId);
    // Executivo depende da praça: trocar a praça invalida a seleção anterior.
    setExecutiveId("");
  }

  const executivesForBranch = useMemo(
    () => executives.filter((e) => e.branch_id === branchId),
    [executives, branchId],
  );

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        {isEdit ? (
          <Button variant="ghost" size="sm">Editar</Button>
        ) : (
          <Button variant="primary">+ Novo Assessor</Button>
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] max-w-[95vw] border border-[var(--border-strong)] rounded-[2px] bg-[var(--bg-surface)] p-0">
          <form action={formAction} className="flex flex-col">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <Dialog.Title className="text-[18px] font-normal leading-6 text-[var(--text)]">
                {isEdit ? "Editar Assessor" : "Novo Assessor"}
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                Cadastro de assessor vinculado a uma praça e a um executivo responsável.
              </Dialog.Description>
            </div>

            <div className="flex flex-col gap-4 px-5 py-5 max-h-[calc(90vh-126px)] overflow-y-auto">
            {isEdit ? <input type="hidden" name="id" value={advisor!.id} /> : null}

            <div className="grid grid-cols-2 gap-4">
              <Field label="Nome" htmlFor="name">
                <Input id="name" name="name" required defaultValue={advisor?.name ?? ""} />
              </Field>

              <Field label="Praça" htmlFor="branchId">
                <Select
                  id="branchId"
                  name="branchId"
                  required
                  value={branchId}
                  onChange={(e) => handleBranchChange(e.target.value)}
                >
                  <option value="" disabled>Selecione…</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </Select>
              </Field>

              <Field label="Executivo responsável" htmlFor="executiveId">
                <Select
                  id="executiveId"
                  name="executiveId"
                  value={executiveId}
                  onChange={(e) => setExecutiveId(e.target.value)}
                  disabled={!branchId}
                >
                  <option value="">— sem executivo —</option>
                  {executivesForBranch.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </Select>
              </Field>

              <Field label="Status" htmlFor="status">
                <Select
                  id="status"
                  name="status"
                  defaultValue={advisor?.status ?? "active"}
                >
                  {ADVISOR_STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </Select>
              </Field>

              <Field label="Data de entrada" htmlFor="onboardingStartDate">
                <Input
                  id="onboardingStartDate"
                  name="onboardingStartDate"
                  type="date"
                  defaultValue={advisor?.onboarding_start_date ?? ""}
                />
              </Field>

              <Field label="Comissão" htmlFor="commissionRate">
                <Select
                  id="commissionRate"
                  name="commissionRate"
                  defaultValue={advisor?.commission_rate != null ? String(advisor.commission_rate) : ""}
                >
                  <option value="">—</option>
                  {ADVISOR_COMMISSION_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </Select>
              </Field>
            </div>

            {state.error ? (
              <p className="text-[12px] text-[var(--danger)]">{state.error}</p>
            ) : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--border)] bg-[var(--bg-surface-subtle)] px-5 py-3">
              <Dialog.Close asChild>
                <Button type="button" variant="ghost">Cancelar</Button>
              </Dialog.Close>
              <SubmitButton label={isEdit ? "Salvar alterações" : "Salvar assessor"} />
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
