"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { syncConnectorAction, type SyncActionState } from "./actions";

const INITIAL_STATE: SyncActionState = {};
const MAX_ERRORS_SHOWN = 10;

const SELECT_CLASS =
  "h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" size="sm" disabled={pending}>
      {pending ? "Sincronizando…" : "Sincronizar"}
    </Button>
  );
}

export function ConnectorSyncForm({
  connectorKey,
  label,
  branches,
}: {
  connectorKey: string;
  label: string;
  branches: { id: string; name: string }[];
}) {
  const [state, formAction] = useActionState(syncConnectorAction, INITIAL_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="connectorKey" value={connectorKey} />
      <div className="flex items-center gap-3">
        <select name="branchId" className={SELECT_CLASS} required defaultValue="">
          <option value="">Praça de destino…</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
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
