export type RawLeadRecord = {
  externalCrmId: string | null;
  fullName: string;
  personType: "pf" | "pj";
  documentNumber: string | null;
  city: string | null;
  state: string | null;
  branchName: string;
  productName: string | null;
  funnelStage: string;
  leadStatus: string;
  temperature: string;
  nextAction: string | null;
  nextActionDate: string | null;
  origin: string | null;
  channel: string | null;
};

export type ParseIssue = { row: number; message: string };
export type ParseResult = { records: RawLeadRecord[]; issues: ParseIssue[] };

export type LeadSourceConnector = {
  key: string;
  label: string;
  parse: (input: string) => ParseResult;
};

export type HttpResponse = {
  status: number;
  ok: boolean;
  json(): Promise<unknown>;
  text(): Promise<string>;
};
export type HttpGet = (url: string, headers?: Record<string, string>) => Promise<HttpResponse>;

export type RemoteLeadConnector = {
  key: string; // vira integration_runs.source e leads.source (ex.: 'rdstation')
  label: string;
  isConfigured(): boolean;
  fetchLeads(opts: { branchName: string; httpGet?: HttpGet }): Promise<ParseResult>;
};
