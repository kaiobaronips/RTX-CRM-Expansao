"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ROLE_OPTIONS } from "./status";
import { createUser, type CreateUserState } from "./actions";

const INITIAL_STATE: CreateUserState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" disabled={pending}>
      {pending ? "Salvando…" : "Salvar usuário"}
    </Button>
  );
}

export function UserDialog() {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(createUser, INITIAL_STATE);

  // Fecha o dialog em resposta ao sucesso da action, ajustado durante o
  // render (mesmo padrão de new-branch-dialog.tsx: evita o round-trip de um
  // useEffect). Os campos são não-controlados: o Dialog desmonta o conteúdo
  // ao fechar, então reabrir já produz um formulário limpo.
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
        <Button variant="primary">+ Novo Usuário</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] max-w-[95vw] border border-[var(--border-strong)] rounded-[2px] bg-[var(--bg-surface)] p-0">
          <form action={formAction} className="flex flex-col">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <Dialog.Title className="text-[18px] font-normal leading-6 text-[var(--text)]">
                Novo Usuário
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                Provisionamento de um novo usuário com acesso ao sistema.
              </Dialog.Description>
            </div>

            <div className="flex flex-col gap-4 px-5 py-5">
            <Field label="Nome" htmlFor="name">
              <Input id="name" name="name" required />
            </Field>

            <Field label="E-mail" htmlFor="email">
              <Input id="email" name="email" type="email" autoComplete="off" required />
            </Field>

            <Field label="Senha temporária" htmlFor="password" hint="Mínimo de 8 caracteres.">
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </Field>

            <Field label="Papel" htmlFor="role">
              <Select id="role" name="role" required defaultValue="executive">
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </Select>
            </Field>

            {state.error ? (
              <p className="text-[12px] text-[var(--danger)]">{state.error}</p>
            ) : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--border)] bg-[var(--bg-surface-subtle)] px-5 py-3">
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
