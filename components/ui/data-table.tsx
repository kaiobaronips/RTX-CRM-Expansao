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

/** Tabela Carbon: header 40px, linhas 48px, borda só horizontal, hover na linha. */
export function DataTable<T>({ columns, rows, rowKey, emptyMessage = "Nenhum registro encontrado." }: Props<T>) {
  if (rows.length === 0) {
    return <EmptyState title={emptyMessage} />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`h-10 border-b border-[var(--border)] bg-[var(--bg-app)] px-4 text-[12px] font-medium text-[var(--text-secondary)] ${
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
            <tr key={rowKey(row)} className="hover:bg-[var(--bg-surface-subtle)]">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`h-12 border-b border-[var(--border)] px-4 text-[var(--text)] whitespace-nowrap ${
                    col.align === "right" ? "text-right" : "text-left"
                  }`}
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
