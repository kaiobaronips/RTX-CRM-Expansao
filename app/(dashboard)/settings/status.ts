/**
 * Mapas de papel (roles.name) e status de usuário (profiles.status) reusados
 * pela lista de usuários (/settings) e pelo dialog de provisionamento.
 * Valores em inglês no banco (mesmos nomes de `supabase/seed.sql`), rótulos
 * pt-BR na UI.
 */
export const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador Geral",
  direction: "Diretoria de Expansão",
  executive: "Executivo",
};

export const ROLE_OPTIONS: { value: string; label: string }[] = [
  { value: "admin", label: ROLE_LABELS.admin },
  { value: "direction", label: ROLE_LABELS.direction },
  { value: "executive", label: ROLE_LABELS.executive },
];

export const USER_STATUS_LABELS: Record<string, string> = {
  active: "Ativo",
  inactive: "Inativo",
};

export const USER_STATUS_TONES: Record<string, "success" | "neutral"> = {
  active: "success",
  inactive: "neutral",
};
