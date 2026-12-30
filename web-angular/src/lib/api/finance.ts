import { apiFetch, apiFetchBlob } from "./client";
import { withPage, type Page, type PageQuery } from "./pagination";

export type FinanceKind = "recette" | "dépense";

export type FinanceFilters = {
  scoopId?: string;
  kind?: FinanceKind;
  category?: string;
  q?: string;
  fromDate?: string;
  toDate?: string;
};

export type FinanceEntryDto = {
  id: string;
  scoopId: string;
  kind: FinanceKind;
  category: string;
  label: string;
  amountFcfa: number;
  entryDate: string;
  paymentMethod: string;
  counterparty: string;
  reference: string;
  campaign: string;
  note: string;
  createdBy: string;
  cancelledAt: string | null;
  cancelReason: string | null;
};

export type FinanceTotalsDto = { incomeFcfa: number; expenseFcfa: number; balanceFcfa: number };

export type FinanceSummaryDto = FinanceTotalsDto & {
  byCategory: { kind: FinanceKind; category: string; totalFcfa: number }[];
  byMonth: ({ month: string } & FinanceTotalsDto)[];
};

export type CreateFinanceEntryBody = {
  scoopId: string;
  kind: FinanceKind;
  category: string;
  label: string;
  amountFcfa: number;
  entryDate: string;
  paymentMethod?: string;
  counterparty?: string;
  reference?: string;
  note?: string;
};

function path(base: string, filters: FinanceFilters, page?: PageQuery): string {
  const params: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(filters)) if (value?.trim()) params[name] = value.trim();
  if (page) {
    params["page"] = page.page ?? 1;
    params["limit"] = page.limit ?? 20;
  }
  return withPage(base, params);
}

export function listFinanceEntries(filters: FinanceFilters, page: PageQuery): Promise<Page<FinanceEntryDto>> {
  return apiFetch<Page<FinanceEntryDto>>(path("/finance/entries", filters, page));
}

export function getFinanceSummary(filters: FinanceFilters): Promise<FinanceSummaryDto> {
  return apiFetch<FinanceSummaryDto>(path("/finance/summary", filters));
}

export function createFinanceEntry(body: CreateFinanceEntryBody): Promise<FinanceEntryDto> {
  return apiFetch<FinanceEntryDto>("/finance/entries", { method: "POST", body });
}

/** Corrige une écriture non annulée ; sa coopérative ne change jamais. */
export function updateFinanceEntry(entryId: string, body: Omit<CreateFinanceEntryBody, "scoopId" | "campaign">): Promise<FinanceEntryDto> {
  return apiFetch<FinanceEntryDto>(`/finance/entries/${encodeURIComponent(entryId)}`, { method: "PATCH", body });
}

export function cancelFinanceEntry(entryId: string, reason: string): Promise<FinanceEntryDto> {
  return apiFetch<FinanceEntryDto>(`/finance/entries/${encodeURIComponent(entryId)}/cancel`, { method: "POST", body: { reason } });
}

function plainPath(base: string, filters: Record<string, string | undefined>, page?: PageQuery): string {
  const params: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(filters)) if (value?.trim()) params[name] = value.trim();
  if (page) {
    params["page"] = page.page ?? 1;
    params["limit"] = page.limit ?? 20;
  }
  return withPage(base, params);
}

export type LoanStatus = "en cours" | "soldé";

export type LoanDto = {
  id: string;
  scoopId: string;
  lender: string;
  purpose: string;
  principalFcfa: number;
  totalDueFcfa: number;
  repaidFcfa: number;
  receivedAt: string;
  dueAt: string | null;
  status: LoanStatus;
  note: string;
  cancelledAt: string | null;
  cancelReason: string | null;
};

export type LoanRepaymentDto = {
  id: string;
  loanId: string;
  amountFcfa: number;
  paidAt: string;
  note: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  recordedBy: string;
};

export type LoansSummaryDto = { count: number; borrowedFcfa: number; dueFcfa: number; repaidFcfa: number; balanceFcfa: number };

export type CreateLoanBody = {
  scoopId: string;
  lender: string;
  purpose?: string;
  principalFcfa: number;
  totalDueFcfa?: number;
  receivedAt: string;
  dueAt?: string;
  note?: string;
};

export type LoanFilters = { scoopId?: string; status?: LoanStatus; q?: string };

export function listLoans(filters: LoanFilters, page: PageQuery): Promise<Page<LoanDto>> {
  return apiFetch<Page<LoanDto>>(plainPath("/finance/loans", filters, page));
}

export function getLoansSummary(filters: LoanFilters): Promise<LoansSummaryDto> {
  return apiFetch<LoansSummaryDto>(plainPath("/finance/loans/summary", { scoopId: filters.scoopId }));
}

export function createLoan(body: CreateLoanBody): Promise<LoanDto> {
  return apiFetch<LoanDto>("/finance/loans", { method: "POST", body });
}

export function cancelLoan(loanId: string, reason: string): Promise<LoanDto> {
  return apiFetch<LoanDto>(`/finance/loans/${encodeURIComponent(loanId)}/cancel`, { method: "POST", body: { reason } });
}

export function listLoanRepayments(loanId: string, page: PageQuery): Promise<Page<LoanRepaymentDto>> {
  return apiFetch<Page<LoanRepaymentDto>>(plainPath(`/finance/loans/${encodeURIComponent(loanId)}/repayments`, {}, page));
}

export function recordLoanRepayment(loanId: string, body: { amountFcfa: number; paidAt: string; note?: string }): Promise<{ loan: LoanDto; repayment: LoanRepaymentDto }> {
  return apiFetch(`/finance/loans/${encodeURIComponent(loanId)}/repayments`, { method: "POST", body });
}

export function cancelLoanRepayment(repaymentId: string, reason: string): Promise<{ loan: LoanDto | null; repayment: LoanRepaymentDto }> {
  return apiFetch(`/finance/loan-repayments/${encodeURIComponent(repaymentId)}/cancel`, { method: "POST", body: { reason } });
}

export type OperatingLine = "harvestSales" | "inputSales" | "otherIncome" | "harvestPurchases" | "inputPurchases" | "loanRepayments" | "otherExpenses";

export type OperatingPeriodDto = {
  period: string;
  lines: Record<OperatingLine, number>;
  revenueFcfa: number;
  expenseFcfa: number;
  resultFcfa: number;
  marginPercent: number | null;
};

export type OperatingAccountDto = {
  year: number;
  months: OperatingPeriodDto[];
  yearTotal: OperatingPeriodDto;
  years: OperatingPeriodDto[];
  loansBalanceFcfa: number;
  membersCreditsBalanceFcfa: number;
};

export function getOperatingAccount(filters: { scoopId?: string; year: number }): Promise<OperatingAccountDto> {
  return apiFetch<OperatingAccountDto>(plainPath("/finance/operating-account", { scoopId: filters.scoopId, year: String(filters.year) }));
}

/** Modèle Excel de suivi financier à remettre aux coopératives. */
export function downloadFinanceTemplate() {
  return apiFetchBlob("/finance/template");
}

/** `new` : à enregistrer ; `known` : déjà enregistrée ; `cancelled` : annulée sur la plateforme ; `skipped` : écartée à la demande ; `error` : à corriger. */
export type FinanceImportStatus = "new" | "known" | "cancelled" | "skipped" | "error";

export type FinanceImportCounts = { total: number; new: number; known: number; cancelled: number; skipped: number; errors: number; incomeFcfa: number; expenseFcfa: number };

export type FinanceImportLine = {
  /** Numéro de la ligne dans le fichier Excel. */
  row: number;
  status: FinanceImportStatus;
  kind?: FinanceKind;
  category?: string;
  label?: string;
  amountFcfa?: number;
  entryDate?: string;
  errors: string[];
  warnings: string[];
};

export type FinanceImportPreview = {
  scoopId: string;
  cooperativeInFile: string;
  cooperativeMatches: boolean;
  year: number | null;
  counts: FinanceImportCounts;
  /** Lignes peut-être déjà comptées par les stocks et les crédits. */
  trackedCount: number;
  /** Lignes qui ressemblent à une écriture enregistrée, sans lui être identiques. */
  similarCount: number;
  /** Lignes identiques à une écriture annulée. */
  cancelledCount: number;
  items: FinanceImportLine[];
};

export type FinanceImportOptions = { scoopId: string; skipTracked: boolean; skipSimilar: boolean; includeCancelled: boolean };

function importForm(file: File, options: FinanceImportOptions): FormData {
  const form = new FormData();
  form.append("scoopId", options.scoopId);
  form.append("skipTracked", String(options.skipTracked));
  form.append("skipSimilar", String(options.skipSimilar));
  form.append("includeCancelled", String(options.includeCancelled));
  form.append("file", file, file.name);
  return form;
}

/** Vérifie un modèle rempli : rien n'est enregistré. */
export function previewFinanceImport(file: File, options: FinanceImportOptions): Promise<FinanceImportPreview> {
  return apiFetch<FinanceImportPreview>("/finance/import/preview", { method: "POST", body: importForm(file, options) });
}

/** Enregistre les lignes valides et nouvelles du modèle rempli. */
export function importFinanceFile(file: File, options: FinanceImportOptions): Promise<{ scoopId: string; counts: FinanceImportCounts }> {
  return apiFetch("/finance/import", { method: "POST", body: importForm(file, options) });
}
