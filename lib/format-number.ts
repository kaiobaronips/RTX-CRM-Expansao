/**
 * Interpreta número digitado em pt-BR aceitando também o ponto decimal.
 *
 * Regra de desambiguação (campo de dinheiro — nunca aceitar silenciosamente
 * um valor 100x maior):
 * - tem vírgula  => pt-BR puro: pontos são separador de milhar ("1.234,56").
 * - sem vírgula, mas os pontos agrupam exatamente 3 dígitos ("1.234",
 *   "1.234.567") => separador de milhar.
 * - caso contrário o ponto é decimal ("5000.50") — preserva o que a diretoria
 *   digita no teclado numérico.
 *
 * Devolve NaN quando não é numérico; quem chama decide a mensagem de erro.
 */
export function parseNumberBR(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) return NaN;

  if (trimmed.includes(",")) {
    return Number(trimmed.replace(/\./g, "").replace(",", "."));
  }
  if (/^\d{1,3}(\.\d{3})+$/.test(trimmed)) {
    return Number(trimmed.replace(/\./g, ""));
  }
  return Number(trimmed);
}
