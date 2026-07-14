import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

export type ReportFilters = {
  periodStart?: string; // 'YYYY-MM-01' inclusivo
  periodEnd?: string;   // 'YYYY-MM-01' inclusivo
  branchId?: string;
  executiveId?: string;
  advisorId?: string;
  status?: string;
};

export type ReportColumnFormat = "text" | "currency" | "percent" | "date" | "number";

export type ReportColumn = {
  key: string;
  header: string;
  align?: "left" | "right";
  format?: ReportColumnFormat; // default 'text'
};

export type ReportRow = Record<string, string | number | null>;

export type ReportResult = {
  columns: ReportColumn[];
  rows: ReportRow[];
  meta?: { title: string; subtitle?: string; totals?: Record<string, number>; error?: boolean };
};

export type ReportFilterKey = keyof ReportFilters;

export type ReportDefinition = {
  key: string;
  label: string;
  supportedFilters: ReportFilterKey[];
  statusOptions?: { value: string; label: string }[];
  run: (supabase: SupabaseClient<Database>, filters: ReportFilters) => Promise<ReportResult>;
};
