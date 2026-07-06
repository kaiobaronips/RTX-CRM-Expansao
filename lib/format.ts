const dateFmtBR = new Intl.DateTimeFormat("pt-BR");

/** Formata data-só (YYYY-MM-DD) sem o shift de UTC do `new Date(string)`. */
export function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "—";
  return dateFmtBR.format(new Date(y, m - 1, d));
}
