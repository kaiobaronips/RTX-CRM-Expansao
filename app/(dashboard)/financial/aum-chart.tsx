import { monthShortLabel } from "@/lib/formulas/months";

export type AumPoint = { monthKey: string; aumEnd: number };

const compact = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const W = 720;
const H = 220;
const PAD_TOP = 12;
const PAD_BOTTOM = 26;

/**
 * Gráfico de barras da evolução do AUM. SVG inline, sem dependência externa.
 * LEI VISUAL: sem radius, sem sombra, sem gradiente; todas as cores por
 * `var(--...)` (variáveis CSS funcionam em atributos de apresentação SVG
 * quando o SVG está inline no HTML).
 */
export function AumChart({ points }: { points: AumPoint[] }) {
  const max = points.reduce((m, p) => (p.aumEnd > m ? p.aumEnd : m), 0);
  const usable = H - PAD_TOP - PAD_BOTTOM;
  const slot = W / Math.max(points.length, 1);
  const barW = slot * 0.56;

  const last = points[points.length - 1];
  const label = `Evolução do AUM nos últimos ${points.length} meses. ${
    last ? `Valor mais recente: ${currency.format(last.aumEnd)}.` : ""
  }`;

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex items-baseline justify-between mb-3">
        <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
          Máximo no período
        </span>
        <span className="text-[14px] font-semibold text-[var(--text)]">
          {currency.format(max)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-[220px] min-w-[560px]"
        role="img"
        aria-label={label}
      >
        <line
          x1="0"
          y1={H - PAD_BOTTOM}
          x2={W}
          y2={H - PAD_BOTTOM}
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        {points.map((p, i) => {
          const h = max > 0 ? (p.aumEnd / max) * usable : 0;
          const x = i * slot + (slot - barW) / 2;
          const y = H - PAD_BOTTOM - h;
          return (
            <g key={p.monthKey}>
              <rect x={x} y={y} width={barW} height={h} fill="var(--accent)" />
              <text
                x={i * slot + slot / 2}
                y={H - PAD_BOTTOM + 16}
                textAnchor="middle"
                fontSize="11"
                fill="var(--text-secondary)"
              >
                {monthShortLabel(p.monthKey)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex justify-between mt-2 text-[12px] text-[var(--text-secondary)]">
        <span>{points[0] ? monthShortLabel(points[0].monthKey) : ""}</span>
        <span>{max > 0 ? `pico ${compact.format(max)}` : "sem dados no período"}</span>
      </div>
    </div>
  );
}
