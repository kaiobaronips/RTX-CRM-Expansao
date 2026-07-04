"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { monthLabels } from "@/lib/formulas/branch-goals";
import { createBranch, type CreateBranchState } from "./actions";

const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
  "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

const TIER_OPTIONS: { value: "A" | "B" | "C"; label: string }[] = [
  { value: "A", label: "A" },
  { value: "B", label: "B" },
  { value: "C", label: "C" },
];

const STATUS_OPTIONS: { value: "planning" | "deployment" | "active"; label: string }[] = [
  { value: "planning", label: "Planejamento" },
  { value: "deployment", label: "Implantação" },
  { value: "active", label: "Ativa" },
];

const SELECT_CLASS =
  "h-9 w-full px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

const INITIAL_STATE: CreateBranchState = {};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" disabled={pending}>
      {pending ? "Salvando…" : "Salvar praça"}
    </Button>
  );
}

type Props = {
  executives: { id: string; name: string }[];
};

export function NewBranchDialog({ executives }: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(createBranch, INITIAL_STATE);
  const [startDate, setStartDate] = useState(todayIso());
  const [defaultTarget, setDefaultTarget] = useState("");
  const [targets, setTargets] = useState<string[]>(() => Array(24).fill(""));

  const labels = useMemo(() => monthLabels(startDate || todayIso()), [startDate]);

  // Reset do formulário em resposta ao sucesso da action, ajustado durante o
  // render (padrão recomendado pelo React para reagir a mudança de props/estado
  // externo sem o round-trip extra de um useEffect — cada submit produz uma
  // nova referência de `state`, então isto roda no máximo uma vez por submit).
  const [lastHandledState, setLastHandledState] = useState(state);
  if (state !== lastHandledState) {
    setLastHandledState(state);
    if (state.ok) {
      setOpen(false);
      setStartDate(todayIso());
      setDefaultTarget("");
      setTargets(Array(24).fill(""));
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
        <Button variant="primary">Nova praça</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[720px] max-w-[95vw] max-h-[85vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6">
          <Dialog.Title className="text-[16px] font-semibold text-[var(--text)] mb-4">
            Nova Praça
          </Dialog.Title>
          <Dialog.Description className="sr-only">
            Cadastro de nova praça com metas mensais para os próximos 24 meses.
          </Dialog.Description>

          <form action={formAction} className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Nome" htmlFor="name">
                <Input id="name" name="name" required />
              </Field>

              <Field label="Estado (UF)" htmlFor="state">
                <select id="state" name="state" defaultValue="" className={SELECT_CLASS}>
                  <option value="">—</option>
                  {UFS.map((uf) => (
                    <option key={uf} value={uf}>{uf}</option>
                  ))}
                </select>
              </Field>

              <Field label="Classe" htmlFor="tier">
                <select id="tier" name="tier" required defaultValue="A" className={SELECT_CLASS}>
                  {TIER_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </Field>

              <Field label="Status" htmlFor="status">
                <select id="status" name="status" defaultValue="planning" className={SELECT_CLASS}>
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </Field>

              <Field label="Executivo responsável" htmlFor="executiveId">
                <select id="executiveId" name="executiveId" defaultValue="" className={SELECT_CLASS}>
                  <option value="">— depois —</option>
                  {executives.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
              </Field>

              <Field label="Data de início" htmlFor="startDate">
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
                      value={targets[i]}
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
