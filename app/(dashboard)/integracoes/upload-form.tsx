"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { importLeadsAction, type ImportActionState } from "./actions";

const INITIAL_STATE: ImportActionState = {};
const MAX_ERRORS_SHOWN = 10;

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" size="sm" disabled={pending}>
      {pending ? "Importando…" : "Importar"}
    </Button>
  );
}

export function UploadForm() {
  const [state, formAction] = useActionState(importLeadsAction, INITIAL_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <input
          type="file"
          name="file"
          accept=".csv"
          required
          className="text-[14px] text-[var(--text)]"
        />
        <SubmitButton />
      </div>

      {state.error ? <div className="text-[12px] text-[var(--danger)]">{state.error}</div> : null}

      {state.ok && state.result ? (
        <div className="flex flex-col gap-1">
          <div className="text-[14px] text-[var(--text)]">
            {state.result.created} criados · {state.result.updated} atualizados ·{" "}
            {state.result.skipped} ignorados
          </div>
          {state.result.errors.length > 0 ? (
            <ul className="flex flex-col gap-0.5">
              {state.result.errors.slice(0, MAX_ERRORS_SHOWN).map((issue, idx) => (
                <li key={idx} className="text-[12px] text-[var(--danger)]">
                  {issue.row >= 0 ? `Linha ${issue.row}: ` : ""}
                  {issue.message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
