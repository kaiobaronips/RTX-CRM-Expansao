"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { generateReturnsAction, type ReturnsActionState } from "./actions";

const INITIAL_STATE: ReturnsActionState = {};

const FIELD_CLASS =
  "h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" size="sm" disabled={pending}>
      {pending ? "Gerando…" : "Gerar competência"}
    </Button>
  );
}

type Props = {
  competence: string;
  branches: { id: string; name: string }[];
};

export function GenerateForm({ competence, branches }: Props) {
  const [state, formAction] = useActionState(generateReturnsAction, INITIAL_STATE);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="competence" value={competence} />
      <label className="flex flex-col gap-1">
        <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
          Taxa base (% a.m.)
        </span>
        <input
          name="baseRatePct"
          defaultValue="1,00"
          inputMode="decimal"
          className={`${FIELD_CLASS} w-28`}
          required
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
          Praça
        </span>
        <select name="branchId" defaultValue="" className={FIELD_CLASS}>
          <option value="">Todas</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
      </label>
      <SubmitButton />
      {state.error ? (
        <span className="text-[12px] text-[var(--danger)]">{state.error}</span>
      ) : null}
      {state.ok ? (
        <span className="text-[12px] text-[var(--text-secondary)]">
          {state.created} criados · {state.skipped} já existentes
        </span>
      ) : null}
    </form>
  );
}
