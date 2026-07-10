"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { monthLabels } from "@/lib/formulas/branch-goals";
import { saveDimensionGoalsAction, type SaveGoalsState } from "./actions";

const INITIAL_STATE: SaveGoalsState = {};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" disabled={pending}>
      {pending ? "Salvando…" : "Salvar metas"}
    </Button>
  );
}

type Props = {
  branchId: string;
  executiveId: string | null;
  advisorId: string | null;
  dimensionLabel: string;
  entityName: string;
  defaultStartDate?: string;
  defaultTargets?: string[];
};

export function GoalsDialog({
  branchId,
  executiveId,
  advisorId,
  dimensionLabel,
  entityName,
  defaultStartDate,
  defaultTargets,
}: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(saveDimensionGoalsAction, INITIAL_STATE);
  const [startDate, setStartDate] = useState(defaultStartDate || todayIso());
  const [defaultTarget, setDefaultTarget] = useState("");
  const [targets, setTargets] = useState<string[]>(
    () => defaultTargets ?? Array(24).fill(""),
  );

  const labels = useMemo(() => monthLabels(startDate || todayIso()), [startDate]);

  // Mesmo padrão de app/(dashboard)/branches/new-branch-dialog.tsx: reage à
  // troca de referência de `state` (um novo submit) durante o render, sem o
  // round-trip extra de um useEffect.
  const [lastHandledState, setLastHandledState] = useState(state);
  if (state !== lastHandledState) {
    setLastHandledState(state);
    if (state.ok) {
      setOpen(false);
    }
  }

  function applyToAll() {
    if (defaultTarget === "") return;
    setTargets(Array(24).fill(defaultTarget));
  }

  function setTargetAt(index: number, value: string) {
    setTargets((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="primary">Definir metas</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[720px] max-w-[95vw] max-h-[85vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6">
          <Dialog.Title className="text-[16px] font-semibold text-[var(--text)] mb-1">
            Definir metas
          </Dialog.Title>
          <Dialog.Description className="text-[12px] text-[var(--text-secondary)] mb-4">
            {dimensionLabel} — {entityName}
          </Dialog.Description>

          <form action={formAction} className="flex flex-col gap-4">
            <input type="hidden" name="branchId" value={branchId} />
            <input type="hidden" name="executiveId" value={executiveId ?? ""} />
            <input type="hidden" name="advisorId" value={advisorId ?? ""} />

            <div className="grid grid-cols-2 gap-4">
              <Field label="Mês de início" htmlFor="startDate">
                <Input
                  id="startDate"
                  name="startDate"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </Field>
            </div>

            <div className="border-t border-[var(--border)] pt-4">
              <div className="flex items-end gap-3 mb-3">
                <div className="flex-1">
                  <Field label="Meta mensal padrão (R$)" htmlFor="defaultTarget">
                    <Input
                      id="defaultTarget"
                      type="number"
                      min={0}
                      step="0.01"
                      value={defaultTarget}
                      onChange={(e) => setDefaultTarget(e.target.value)}
                    />
                  </Field>
                </div>
                <Button type="button" variant="secondary" onClick={applyToAll}>
                  Aplicar aos 24 meses
                </Button>
              </div>

              <div className="grid grid-cols-4 gap-3">
                {labels.map((label, i) => (
                  <Field key={i} label={label} htmlFor={`meta-${i}`}>
                    <Input
                      id={`meta-${i}`}
                      name={`metas[${i}]`}
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      value={targets[i] ?? ""}
                      onChange={(e) => setTargetAt(i, e.target.value)}
                    />
                  </Field>
                ))}
              </div>
            </div>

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
