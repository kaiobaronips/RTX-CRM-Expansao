/** Normaliza um valor desconhecido para string trim ou null (campos opcionais de API). */
export function strOrNull(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
  return s === "" ? null : s;
}
