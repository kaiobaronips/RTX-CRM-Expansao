// Fórmulas puras de semana ISO, meta semanal pró-rata e streak de semanas abaixo da meta.
// Regra do projeto: NUNCA usar `new Date(string)` (timezone-unsafe). Parsear "YYYY-MM-DD"
// manualmente e construir/formatar datas via constructor numérico `new Date(y, m - 1, d)`.

function parseYmd(s: string): { y: number; m: number; d: number } {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
}

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function daysInMonth(y: number, m1based: number): number {
  return new Date(y, m1based, 0).getDate();
}

export function isoWeekRange(ref: Date): { weekStart: string; weekEnd: string } {
  const dow = ref.getDay(); // 0=domingo..6=sábado
  const offset = (dow + 6) % 7; // deslocamento até a segunda-feira
  const weekStartDate = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - offset);
  const weekEndDate = new Date(
    weekStartDate.getFullYear(),
    weekStartDate.getMonth(),
    weekStartDate.getDate() + 6,
  );
  return { weekStart: toYmd(weekStartDate), weekEnd: toYmd(weekEndDate) };
}

export function weeklyTarget(
  monthlyTargets: { periodStart: string; targetAmount: number }[],
  weekStart: string,
  weekEnd: string,
): number {
  const targetsByMonth = new Map<string, number>();
  for (const t of monthlyTargets) {
    targetsByMonth.set(t.periodStart.slice(0, 7), t.targetAmount);
  }

  const { y: sy, m: sm, d: sd } = parseYmd(weekStart);
  const { y: ey, m: em, d: ed } = parseYmd(weekEnd);
  const start = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);

  let total = 0;
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cursor.getTime() <= end.getTime()) {
    const y = cursor.getFullYear();
    const m = cursor.getMonth() + 1;
    const key = `${y}-${String(m).padStart(2, "0")}`;
    const monthTarget = targetsByMonth.get(key);
    if (monthTarget !== undefined) {
      total += monthTarget / daysInMonth(y, m);
    }
    cursor.setFullYear(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
  }
  return total;
}

export function belowWeeklyStreak(
  reports: { weekStart: string; belowWeeklyMeta: boolean }[],
): number {
  const sorted = [...reports].sort((a, b) => (a.weekStart < b.weekStart ? 1 : a.weekStart > b.weekStart ? -1 : 0));

  let count = 0;
  let prevDate: Date | null = null;
  for (const report of sorted) {
    if (!report.belowWeeklyMeta) break;

    const { y, m, d } = parseYmd(report.weekStart);
    const currentDate = new Date(y, m - 1, d);

    if (prevDate !== null) {
      const expectedPrev = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() + 7);
      if (expectedPrev.getTime() !== prevDate.getTime()) break;
    }

    count += 1;
    prevDate = currentDate;
  }
  return count;
}
