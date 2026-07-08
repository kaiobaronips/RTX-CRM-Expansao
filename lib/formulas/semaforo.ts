export type Semaforo = "green" | "yellow" | "red";

export function attainmentStatus(pct: number | null): Semaforo {
  if (pct === null) return "green";
  if (pct >= 0.95) return "green";
  if (pct >= 0.8) return "yellow";
  return "red";
}

export function coverageStatus(coverage: number | null, metaRestante: number): Semaforo {
  if (metaRestante <= 0) return "green";
  if (coverage === null) return "red";
  if (coverage >= 3) return "green";
  if (coverage >= 2) return "yellow";
  return "red";
}

const SEVERITY: Record<Semaforo, number> = { red: 2, yellow: 1, green: 0 };

export function worstOf(a: Semaforo, b: Semaforo): Semaforo {
  return SEVERITY[a] >= SEVERITY[b] ? a : b;
}

export function semaforo(
  pct: number | null,
  coverage: number | null,
  metaRestante: number,
): Semaforo {
  return worstOf(attainmentStatus(pct), coverageStatus(coverage, metaRestante));
}
