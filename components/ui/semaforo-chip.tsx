import { Chip } from "@/components/ui/chip";
import type { Semaforo } from "@/lib/formulas/semaforo";

const TONE: Record<Semaforo, "success" | "warning" | "danger"> = {
  green: "success",
  yellow: "warning",
  red: "danger",
};

const LABEL: Record<Semaforo, string> = {
  green: "No ritmo",
  yellow: "Atenção",
  red: "Crítico",
};

export function SemaforoChip({ status }: { status: Semaforo }) {
  return <Chip tone={TONE[status]}>{LABEL[status]}</Chip>;
}
