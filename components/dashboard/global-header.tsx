import { Search } from "lucide-react";
import type { RoleName } from "@/lib/auth/session";
import { AccountMenu } from "./account-menu";

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  direction: "Diretoria",
  executive: "Executivo",
};

type Props = {
  profileName: string;
  profileRole: RoleName;
};

export function GlobalHeader({ profileName, profileRole }: Props) {
  return (
    <header className="fixed inset-x-0 top-0 z-40 flex h-[52px] items-center justify-between border-b border-[var(--border-shell)] bg-[var(--bg-shell)] px-3 text-[var(--text-shell)] print:hidden">
      <div className="flex min-w-0 shrink-0 items-center gap-1">
        <div className="flex h-[36px] w-[36px] shrink-0 items-center justify-center text-[13px] font-semibold hover:bg-[var(--bg-shell-hover)]">
          RTX
        </div>
        <span className="flex items-baseline gap-1 whitespace-nowrap text-[13px]">
          <span className="font-semibold">RTX</span>
          <span className="font-normal text-[var(--text-shell-muted)]">CRM Expansão</span>
        </span>
      </div>

      <div className="flex min-w-0 flex-1 justify-center px-4">
        <label className="flex h-8 w-[min(440px,100%)] items-center gap-2 border border-[var(--border-shell-strong)] px-[9px] text-[var(--text-shell-faint)] focus-within:border-[var(--focus-shell)] focus-within:outline-2 focus-within:outline-[var(--focus-shell)] focus-within:-outline-offset-1">
          <Search size={16} aria-hidden="true" className="shrink-0" />
          <span className="sr-only">Busca global</span>
          <input
            type="search"
            placeholder="Buscar…"
            disabled
            title="Disponível no M2"
            className="w-full bg-transparent text-[13px] text-[var(--text-shell)] placeholder:text-[var(--text-shell-faint)] outline-none disabled:cursor-not-allowed"
          />
        </label>
      </div>

      <div className="flex shrink-0 items-center">
        <AccountMenu
          profileName={profileName}
          profileRoleLabel={ROLE_LABELS[profileRole] ?? profileRole}
        />
      </div>
    </header>
  );
}
