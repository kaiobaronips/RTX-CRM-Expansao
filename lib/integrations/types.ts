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
