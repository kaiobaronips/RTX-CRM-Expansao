import { type ReactNode } from "react";
import { EmptyState } from "@/components/ui/empty-state";

export type DataTableColumn<T> = {
  key: string;
  header: string;
  align?: "left" | "right";
  render?: (row: T) => ReactNode;
};

type Props<T> = {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  emptyMessage?: string;
};

/** Tabela densa reutilizável: header 34px uppercase, linhas 34px, sem sombra/radius. */
export function DataTable<T>({ columns, rows, rowKey, emptyMessage = "Nenhum registro encontrado." }: Props<T>) {
  if (rows.length === 0) {
    return <EmptyState title={emptyMessage} />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="h-[34px] bg-[var(--bg-app)]">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`px-3 text-[12px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] ${
                  col.align === "right" ? "text-right" : "text-left"
                }`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="h-[34px] border-b border-[var(--border)]">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-3 text-[14px] text-[var(--text)] ${col.align === "right" ? "text-right" : "text-left"}`}
                >
                  {col.render ? col.render(row) : String((row as Record<string, unknown>)[col.key] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
