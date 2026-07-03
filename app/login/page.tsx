"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { signIn, type LoginState } from "./actions";

const INITIAL_STATE: LoginState = { error: null };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" className="w-full justify-center" disabled={pending}>
      {pending ? "Entrando…" : "Entrar"}
    </Button>
  );
}

export default function LoginPage() {
  const [state, formAction] = useActionState(signIn, INITIAL_STATE);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-app)] bg-dot-grid">
      <div className="w-[380px] bg-[var(--bg-surface)] border border-[var(--border)] p-8">
        <div className="mb-6">
          <h1 className="text-[18px] font-bold uppercase tracking-[1px] text-[var(--text)]">
            GRUPO RTX
          </h1>
          <p className="text-[12px] text-[var(--text-secondary)] mt-1">
            Dashboard Operacional de Expansão
          </p>
        </div>

        <form action={formAction} className="flex flex-col gap-4">
          <Field label="E-mail" htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>

          <Field label="Senha" htmlFor="password">
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </Field>

          {state.error ? (
            <p className="text-[12px] text-[var(--danger)]">{state.error}</p>
          ) : null}

          <SubmitButton />
        </form>
      </div>
    </div>
  );
}
