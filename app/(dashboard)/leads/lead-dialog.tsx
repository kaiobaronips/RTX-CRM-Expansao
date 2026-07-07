"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  FUNNEL_STAGE_OPTIONS,
  LEAD_STATUS_OPTIONS,
  TEMPERATURE_OPTIONS,
} from "./status";
import { createLead, updateLead, type LeadFormState } from "./actions";

const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
  "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

const PERSON_TYPE_OPTIONS: { value: "pf" | "pj"; label: string }[] = [
  { value: "pf", label: "Pessoa física" },
  { value: "pj", label: "Pessoa jurídica" },
];

const SELECT_CLASS =
  "h-9 w-full px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

const INITIAL_STATE: LeadFormState = {};

export type LeadRecord = {
  id: string;
  full_name: string;
  person_type: string;
  document_number: string | null;
  city: string | null;
  state: string | null;
  branch_id: string;
  origin: string | null;
  channel: string | null;
  profile: string | null;
  estimated_capacity: string | null;
  potential_ticket: number | null;
  product_id: string | null;
  advisor_id: string | null;
  executive_id: string | null;
  funnel_stage: string;
  lead_status: string;
  temperature: string;
  next_action: string | null;
  next_action_date: string | null;
  commercial_notes: string | null;
  compliance_notes: string | null;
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
  advisors: { id: string; name: string; branch_id: string }[];
  products: { id: string; name: string }[];
  lead?: LeadRecord;
};

export function LeadDialog({ branches, executives, advisors, products, lead }: Props) {
  const isEdit = Boolean(lead);
  const action = isEdit ? updateLead : createLead;
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(action, INITIAL_STATE);
  const [branchId, setBranchId] = useState(lead?.branch_id ?? "");
  const [executiveId, setExecutiveId] = useState(lead?.executive_id ?? "");
  const [advisorId, setAdvisorId] = useState(lead?.advisor_id ?? "");

  // Reset/close em resposta ao sucesso da action, ajustado durante o render
  // (mesmo padrão de advisor-dialog.tsx: evita o round-trip de um useEffect).
  const [lastHandledState, setLastHandledState] = useState(state);
  if (state !== lastHandledState) {
    setLastHandledState(state);
    if (state.ok) {
      setOpen(false);
      setBranchId(lead?.branch_id ?? "");
      setExecutiveId(lead?.executive_id ?? "");
      setAdvisorId(lead?.advisor_id ?? "");
    }
  }

  function handleBranchChange(nextBranchId: string) {
    setBranchId(nextBranchId);
    // Executivo e assessor dependem da praça: trocar a praça invalida as
    // seleções anteriores.
    setExecutiveId("");
    setAdvisorId("");
  }

  const executivesForBranch = useMemo(
    () => executives.filter((e) => e.branch_id === branchId),
    [executives, branchId],
  );
  const advisorsForBranch = useMemo(
    () => advisors.filter((a) => a.branch_id === branchId),
    [advisors, branchId],
  );

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        {isEdit ? (
          <Button variant="ghost" size="sm">Editar</Button>
        ) : (
          <Button variant="primary">+ Novo Lead</Button>
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[760px] max-w-[95vw] max-h-[85vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6">
          <Dialog.Title className="text-[16px] font-semibold text-[var(--text)] mb-4">
            {isEdit ? "Editar Lead" : "Novo Lead"}
          </Dialog.Title>
          <Dialog.Description className="sr-only">
            Cadastro de lead vinculado a uma praça, com dados comerciais e de funil.
          </Dialog.Description>

          <form action={formAction} className="flex flex-col gap-4">
            {isEdit ? <input type="hidden" name="id" value={lead!.id} /> : null}

            <div className="grid grid-cols-2 gap-4">
              <Field label="Nome" htmlFor="fullName">
                <Input id="fullName" name="fullName" required defaultValue={lead?.full_name ?? ""} />
              </Field>

              <Field label="Tipo de pessoa" htmlFor="personType">
                <select
                  id="personType"
                  name="personType"
                  defaultValue={lead?.person_type ?? "pf"}
                  className={SELECT_CLASS}
                >
                  {PERSON_TYPE_OPTIONS.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </Field>

              <Field label="CPF/CNPJ" htmlFor="documentNumber">
                <Input id="documentNumber" name="documentNumber" defaultValue={lead?.document_number ?? ""} />
              </Field>

              <Field label="Cidade" htmlFor="city">
                <Input id="city" name="city" defaultValue={lead?.city ?? ""} />
              </Field>

              <Field label="Estado (UF)" htmlFor="state">
                <select id="state" name="state" defaultValue={lead?.state ?? ""} className={SELECT_CLASS}>
                  <option value="">—</option>
                  {UFS.map((uf) => (
                    <option key={uf} value={uf}>{uf}</option>
                  ))}
                </select>
              </Field>

              <Field label="Praça" htmlFor="branchId">
                <select
                  id="branchId"
                  name="branchId"
                  required
                  value={branchId}
                  onChange={(e) => handleBranchChange(e.target.value)}
                  className={SELECT_CLASS}
                >
                  <option value="" disabled>Selecione…</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </Field>

              <Field label="Executivo" htmlFor="executiveId">
                <select
                  id="executiveId"
                  name="executiveId"
                  value={executiveId}
                  onChange={(e) => setExecutiveId(e.target.value)}
                  className={SELECT_CLASS}
                  disabled={!branchId}
                >
                  <option value="">— sem executivo —</option>
                  {executivesForBranch.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
              </Field>

              <Field label="Assessor" htmlFor="advisorId">
                <select
                  id="advisorId"
                  name="advisorId"
                  value={advisorId}
                  onChange={(e) => setAdvisorId(e.target.value)}
                  className={SELECT_CLASS}
                  disabled={!branchId}
                >
                  <option value="">— sem assessor —</option>
                  {advisorsForBranch.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </Field>

              <Field label="Origem" htmlFor="origin">
                <Input id="origin" name="origin" defaultValue={lead?.origin ?? ""} />
              </Field>

              <Field label="Canal" htmlFor="channel">
                <Input id="channel" name="channel" defaultValue={lead?.channel ?? ""} />
              </Field>

              <Field label="Perfil" htmlFor="profile">
                <Input id="profile" name="profile" defaultValue={lead?.profile ?? ""} />
              </Field>

              <Field label="Capacidade estimada" htmlFor="estimatedCapacity">
                <Input
                  id="estimatedCapacity"
                  name="estimatedCapacity"
                  defaultValue={lead?.estimated_capacity ?? ""}
                />
              </Field>

              <Field label="Ticket potencial (R$)" htmlFor="potentialTicket">
                <Input
                  id="potentialTicket"
                  name="potentialTicket"
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={lead?.potential_ticket != null ? String(lead.potential_ticket) : ""}
                />
              </Field>

              <Field label="Produto de interesse" htmlFor="productId">
                <select
                  id="productId"
                  name="productId"
                  defaultValue={lead?.product_id ?? ""}
                  className={SELECT_CLASS}
                >
                  <option value="">— sem produto —</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </Field>

              <Field label="Etapa do funil" htmlFor="funnelStage">
                <select
                  id="funnelStage"
                  name="funnelStage"
                  defaultValue={lead?.funnel_stage ?? "lead_generated"}
                  className={SELECT_CLASS}
                >
                  {FUNNEL_STAGE_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </Field>

              <Field label="Status" htmlFor="leadStatus">
                <select
                  id="leadStatus"
                  name="leadStatus"
                  defaultValue={lead?.lead_status ?? "new"}
                  className={SELECT_CLASS}
                >
                  {LEAD_STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </Field>

              <Field label="Temperatura" htmlFor="temperature">
                <select
                  id="temperature"
                  name="temperature"
                  defaultValue={lead?.temperature ?? "cold"}
                  className={SELECT_CLASS}
                >
                  {TEMPERATURE_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </Field>

              <Field label="Próxima ação" htmlFor="nextAction">
                <Input id="nextAction" name="nextAction" defaultValue={lead?.next_action ?? ""} />
              </Field>

              <Field label="Data da próxima ação" htmlFor="nextActionDate">
                <Input
                  id="nextActionDate"
                  name="nextActionDate"
                  type="date"
                  defaultValue={lead?.next_action_date ?? ""}
                />
              </Field>
            </div>

            <Field label="Observações comerciais" htmlFor="commercialNotes">
              <Textarea
                id="commercialNotes"
                name="commercialNotes"
                defaultValue={lead?.commercial_notes ?? ""}
              />
            </Field>

            <Field label="Observações de compliance" htmlFor="complianceNotes">
              <Textarea
                id="complianceNotes"
                name="complianceNotes"
                defaultValue={lead?.compliance_notes ?? ""}
              />
            </Field>

            {state.error ? (
              <p className="text-[12px] text-[var(--danger)]">{state.error}</p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
              <Dialog.Close asChild>
                <Button type="button" variant="ghost">Cancelar</Button>
              </Dialog.Close>
              <SubmitButton label={isEdit ? "Salvar alterações" : "Salvar lead"} />
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
