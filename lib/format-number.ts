/**
 * Interpreta número digitado em pt-BR: aceita "1234", "1234,56", "1.234,56"
 * e "1.234.567,89". Remove os separadores de milhar (pontos) e converte a
 * vírgula decimal em ponto. Devolve NaN quando a string não é numérica —
 * quem chama decide a mensagem de erro.
 */
export function parseNumberBR(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) return NaN;
  const normalized = trimmed.replace(/\./g, "").replace(",", ".");
  return Number(normalized);
}
