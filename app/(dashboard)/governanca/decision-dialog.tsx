"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  createDecisionAction,
  updateDecisionAction,
  type DecisionActionState,
} from "./actions";

const INITIAL_STATE: DecisionActionState = {};

const STATUS_OPTIONS = [
  { value: "open", label: "Aberta" },
  { value: "done", label: "Concluída" },
  { value: "canceled", label: "Cancelada" },
];

export type DecisionRecord = {
  id: string;
  decision: string;
  branch_id: string | null;
  responsible_user_id: string | null;
  next_step: string | null;
  due_date: string | null;
  status: string;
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
  mode: "create" | "edit";
  weekStart: string;
  branches: { id: string; name: string }[];
  people: { id: string; name: string }[];
  decision?: DecisionRecord;
};

export function DecisionDialog({ mode, weekStart, branches, people, decision }: Props) {
  const isEdit = mode === "edit";
  const action = isEdit ? updateDecisionAction : createDecisionAction;
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(action, INITIAL_STATE);

  // Reset/close em resposta ao sucesso da action, ajustado durante o render
  // (mesmo padrão de advisor-dialog.tsx: evita o round-trip de um useEffect).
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
          <Button variant="secondary" size="sm">Editar</Button>
        ) : (
          <Button variant="primary">Nova decisão</Button>
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] max-w-[95vw] border border-[var(--border-strong)] rounded-[2px] bg-[var(--bg-surface)] p-0">
          <form action={formAction} className="flex flex-col">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <Dialog.Title className="text-[18px] font-normal leading-6 text-[var(--text)]">
                {isEdit ? "Editar decisão" : "Nova decisão"}
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                Registro de decisão da semana, com responsável, próximo passo e prazo.
              </Dialog.Description>
            </div>

            <div className="flex flex-col gap-4 px-5 py-5 max-h-[calc(90vh-126px)] overflow-y-auto">
            <input type="hidden" name="weekStart" value={weekStart} />
            {isEdit ? <input type="hidden" name="id" value={decision!.id} /> : null}

            <Field label="Decisão" htmlFor="decision">
              <Textarea
                id="decision"
                name="decision"
                required
                defaultValue={decision?.decision ?? ""}
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Praça" htmlFor="branchId">
                <Select
                  id="branchId"
                  name="branchId"
                  defaultValue={decision?.branch_id ?? ""}
                >
                  <option value="">Consolidada</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </Select>
              </Field>

              <Field label="Responsável" htmlFor="responsibleUserId">
                <Select
                  id="responsibleUserId"
                  name="responsibleUserId"
                  defaultValue={decision?.responsible_user_id ?? ""}
                >
                  <option value="">—</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </Select>
              </Field>

              <Field label="Próximo passo" htmlFor="nextStep">
                <Input
                  id="nextStep"
                  name="nextStep"
                  defaultValue={decision?.next_step ?? ""}
                />
              </Field>

              <Field label="Prazo" htmlFor="dueDate">
                <Input
                  id="dueDate"
                  name="dueDate"
                  type="date"
                  defaultValue={decision?.due_date ?? ""}
                />
              </Field>

              {isEdit ? (
                <Field label="Status" htmlFor="status">
                  <Select
                    id="status"
                    name="status"
                    defaultValue={decision?.status ?? "open"}
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </Select>
                </Field>
              ) : null}
            </div>

            {state.error ? (
              <p className="text-[12px] text-[var(--danger)]">{state.error}</p>
            ) : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--border)] bg-[var(--bg-surface-subtle)] px-5 py-3">
              <Dialog.Close asChild>
                <Button type="button" variant="ghost">Cancelar</Button>
              </Dialog.Close>
              <SubmitButton label={isEdit ? "Salvar alterações" : "Salvar decisão"} />
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
