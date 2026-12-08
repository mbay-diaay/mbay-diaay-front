import { apiFetch } from "./client";
import { withPage, type Page, type PageQuery } from "./pagination";

export type CommercialQuery = PageQuery & {
  scoopId?: string;
  q?: string;
  category?: string;
  alert?: string;
  status?: string;
  paymentStatus?: string;
  /** Ventes saisies par les producteurs : « à valider », « validée » ou « refusée ». */
  validationStatus?: string;
  fromDate?: string;
  toDate?: string;
  campaign?: string;
  crop?: string;
  channel?: string;
};

export type StockLotDto = {
  id: string;
  scoopId: string;
  organisationId: string | null;
  organisationName: string;
  itemName: string;
  category: string;
  lotNumber: string;
  unit: string;
  receivedQty: number;
  remainingQty: number;
  alertThreshold: number;
  unitPriceFcfa: number;
  supplier: string;
  receivedAt: string;
  expiresAt: string | null;
};

export type CreateStockLotBody = {
  scoopId: string;
  organisationId?: string;
  organisationName?: string;
  itemName: string;
  category?: string;
  lotNumber: string;
  unit: string;
  receivedQty: number;
  alertThreshold?: number;
  unitPriceFcfa: number;
  supplier?: string;
  receivedAt: string;
  expiresAt?: string;
};

export type StockMovementBody = {
  kind: "distribution" | "consommation" | "perte";
  quantity: number;
  memberId?: string;
  memberName?: string;
  /** Prix de vente par unité pour une distribution : le montant facturé au membre est quantité × prix. */
  unitPriceFcfa?: number;
  note?: string;
};

export type StockMovementDto = {
  id: string;
  lotId: string;
  scoopId: string;
  kind: "distribution" | "consommation" | "perte";
  quantity: number;
  memberId: string | null;
  memberName: string;
  /** Montant facturé au membre pour une distribution (0 : remise gratuite ou sortie sans vente). */
  saleAmountFcfa: number;
  note: string | null;
  recordedBy: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  createdAt: string;
};

export type CreditScheduleItemDto = {
  dueDate: string;
  amountFcfa: number;
};

export type CreditRepaymentDto = {
  id: string;
  creditId: string;
  scoopId: string;
  amountFcfa: number;
  paidAt: string;
  note: string | null;
  recordedBy: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  createdAt: string;
};

export type CreditDto = {
  id: string;
  scoopId: string;
  memberId: string;
  memberName: string;
  purpose: string;
  amountFcfa: number;
  ratePct: number;
  totalDueFcfa: number;
  repaidFcfa: number;
  grantedAt: string;
  nextDueAt: string | null;
  status: "en cours" | "soldé" | "en retard";
  schedule?: CreditScheduleItemDto[];
};

export type CreateCreditBody = {
  scoopId: string;
  memberId: string;
  memberName: string;
  purpose: string;
  amountFcfa: number;
  ratePct?: number;
  grantedAt: string;
  nextDueAt?: string;
  installments?: number;
  everyMonths?: number;
};

export type CreateRepaymentBody = {
  amountFcfa: number;
  paidAt: string;
  note?: string;
};

export type SalePaymentDto = {
  id: string;
  saleId: string;
  scoopId: string;
  amountFcfa: number;
  paidAt: string;
  note: string | null;
  recordedBy: string;
  createdAt: string;
};

export type SaleDto = {
  id: string;
  scoopId: string;
  producerId: string;
  producerName: string;
  crop: string;
  campaign: string;
  quantityKg: number;
  pricePerKgFcfa: number;
  totalFcfa: number;
  paidFcfa: number;
  paymentStatus: "payé" | "partiel" | "impayé";
  buyer: string;
  channel: string;
  saleDate: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  /** Vente saisie par le producteur : « à valider » par la coopérative avant de compter. */
  validationStatus?: "à valider" | "validée" | "refusée";
  refusalReason?: string | null;
  enteredByProducer?: boolean;
};

export type CreateSaleBody = {
  scoopId: string;
  producerId: string;
  producerName: string;
  crop: string;
  campaign?: string;
  quantityKg: number;
  pricePerKgFcfa: number;
  paidFcfa?: number;
  buyer?: string;
  channel?: string;
  saleDate: string;
};

function buildFilterParams(q: Omit<CommercialQuery, "page" | "limit">): URLSearchParams {
  const params = new URLSearchParams();
  if (q.scoopId) params.set("scoopId", q.scoopId);
  if (q.category) params.set("category", q.category);
  if (q.alert) params.set("alert", q.alert);
  if (q.status) params.set("status", q.status);
  if (q.paymentStatus) params.set("paymentStatus", q.paymentStatus);
  if (q.validationStatus) params.set("validationStatus", q.validationStatus);
  if (q.fromDate) params.set("fromDate", q.fromDate);
  if (q.toDate) params.set("toDate", q.toDate);
  if (q.campaign?.trim()) params.set("campaign", q.campaign.trim());
  if (q.crop?.trim()) params.set("crop", q.crop.trim());
  if (q.channel) params.set("channel", q.channel);
  if (q.q?.trim()) params.set("q", q.q.trim());
  return params;
}

function buildQuery(q: CommercialQuery): string {
  return withPage("", { ...Object.fromEntries(buildFilterParams(q)), page: q.page, limit: q.limit });
}

export type CommercialStatsDto = {
  stocks: {
    totalLots: number;
    activeLots: number;
    totalValueFcfa: number;
    lowStockCount: number;
    expiringCount: number;
  } | null;
  credits: {
    totalCount: number;
    grantedFcfa: number;
    repaidFcfa: number;
    remainingFcfa: number;
    overdueCount: number;
    overdueFcfa: number;
  } | null;
  sales: {
    totalCount: number;
    totalQuantityKg: number;
    totalFcfa: number;
    collectedFcfa: number;
    receivableFcfa: number;
  } | null;
};

export function getCommercialStats(
  query: Omit<CommercialQuery, "page" | "limit"> | string = {},
): Promise<CommercialStatsDto> {
  const filters = typeof query === "string" ? { scoopId: query } : query;
  const qs = buildFilterParams(filters).toString();
  return apiFetch<CommercialStatsDto>(`/commercial/stats${qs ? `?${qs}` : ""}`);
}

export function listStockLots(query: CommercialQuery = {}): Promise<Page<StockLotDto>> {
  return apiFetch<Page<StockLotDto>>(`/commercial/stocks${buildQuery(query)}`);
}

export function createStockLot(body: CreateStockLotBody): Promise<StockLotDto> {
  return apiFetch<StockLotDto>("/commercial/stocks", { method: "POST", body });
}

export function recordStockMovement(
  lotId: string,
  body: StockMovementBody,
): Promise<{ lot: StockLotDto }> {
  return apiFetch<{ lot: StockLotDto }>(`/commercial/stocks/${lotId}/movements`, {
    method: "POST",
    body,
  });
}

export function listCredits(query: CommercialQuery = {}): Promise<Page<CreditDto>> {
  return apiFetch<Page<CreditDto>>(`/commercial/credits${buildQuery(query)}`);
}

export function createCredit(body: CreateCreditBody): Promise<CreditDto> {
  return apiFetch<CreditDto>("/commercial/credits", { method: "POST", body });
}

export function recordRepayment(
  creditId: string,
  body: CreateRepaymentBody,
): Promise<{ credit: CreditDto }> {
  return apiFetch<{ credit: CreditDto }>(`/commercial/credits/${creditId}/repayments`, {
    method: "POST",
    body,
  });
}

export function listSales(query: CommercialQuery = {}): Promise<Page<SaleDto>> {
  return apiFetch<Page<SaleDto>>(`/commercial/sales${buildQuery(query)}`);
}

export function createSale(body: CreateSaleBody): Promise<SaleDto> {
  return apiFetch<SaleDto>("/commercial/sales", { method: "POST", body });
}

export function listStockMovements(
  lotId: string,
  query: PageQuery = {},
): Promise<Page<StockMovementDto>> {
  return apiFetch<Page<StockMovementDto>>(
    withPage(`/commercial/stocks/${encodeURIComponent(lotId)}/movements`, query),
  );
}

export function cancelMovement(
  movementId: string,
  reason: string,
): Promise<{ lot: StockLotDto | null; movement: StockMovementDto }> {
  return apiFetch<{ lot: StockLotDto | null; movement: StockMovementDto }>(
    `/commercial/stock-movements/${encodeURIComponent(movementId)}/cancel`,
    { method: "POST", body: { reason } },
  );
}

export function listCreditRepayments(
  creditId: string,
  query: PageQuery = {},
): Promise<Page<CreditRepaymentDto>> {
  return apiFetch<Page<CreditRepaymentDto>>(
    withPage(`/commercial/credits/${encodeURIComponent(creditId)}/repayments`, query),
  );
}

export function cancelRepayment(
  repaymentId: string,
  reason: string,
): Promise<{ credit: CreditDto | null; repayment: CreditRepaymentDto }> {
  return apiFetch<{ credit: CreditDto | null; repayment: CreditRepaymentDto }>(
    `/commercial/repayments/${encodeURIComponent(repaymentId)}/cancel`,
    { method: "POST", body: { reason } },
  );
}

export function listSalePayments(
  saleId: string,
  query: PageQuery = {},
): Promise<Page<SalePaymentDto>> {
  return apiFetch<Page<SalePaymentDto>>(
    withPage(`/commercial/sales/${encodeURIComponent(saleId)}/payments`, query),
  );
}

export function recordSalePayment(
  saleId: string,
  body: CreateRepaymentBody,
): Promise<{ sale: SaleDto; payment: SalePaymentDto }> {
  return apiFetch<{ sale: SaleDto; payment: SalePaymentDto }>(
    `/commercial/sales/${encodeURIComponent(saleId)}/payments`,
    { method: "POST", body },
  );
}

/** La coopérative valide une vente saisie par le producteur : elle compte alors dans les totaux. */
export function validateSale(saleId: string): Promise<SaleDto> {
  return apiFetch<SaleDto>(`/commercial/sales/${encodeURIComponent(saleId)}/validate`, { method: "POST" });
}

/** La coopérative refuse une vente saisie par le producteur ; le motif lui est montré. */
export function refuseSale(saleId: string, reason: string): Promise<SaleDto> {
  return apiFetch<SaleDto>(`/commercial/sales/${encodeURIComponent(saleId)}/refuse`, {
    method: "POST",
    body: { reason },
  });
}

export function cancelSale(saleId: string, reason: string): Promise<SaleDto> {
  return apiFetch<SaleDto>(`/commercial/sales/${encodeURIComponent(saleId)}/cancel`, {
    method: "POST",
    body: { reason },
  });
}

export type StockSummaryRow = {
  category: string;
  itemName: string;
  unit: string;
  lotCount: number;
  receivedQty: number;
  remainingQty: number;
  valueFcfa: number;
  lowLotCount: number;
};

export type CreditMemberRow = {
  scoopId: string;
  memberId: string;
  memberName: string;
  creditCount: number;
  grantedFcfa: number;
  repaidFcfa: number;
  remainingFcfa: number;
  overdueCount: number;
  nextDueAt: string | null;
};

export type DueInstallmentRow = {
  creditId: string;
  scoopId: string;
  memberName: string;
  purpose: string;
  dueDate: string;
  amountFcfa: number;
  overdue: boolean;
};

export type CreditTreasuryDto = {
  months: { month: string; grantedFcfa: number; repaidFcfa: number }[];
  overdueFcfa: number;
  dueIn30DaysFcfa: number;
  dueIn90DaysFcfa: number;
  upcoming: Page<DueInstallmentRow>;
};

export type SalesGroup = "producer" | "campaign" | "crop" | "month" | "channel";

export type SalesSummaryRow = {
  key: string;
  label: string;
  saleCount: number;
  quantityKg: number;
  totalFcfa: number;
  paidFcfa: number;
  receivableFcfa: number;
  averagePriceFcfa: number;
};

export function getStockSummary(query: CommercialQuery = {}): Promise<Page<StockSummaryRow>> {
  return apiFetch<Page<StockSummaryRow>>(`/commercial/stocks/summary${buildQuery(query)}`);
}

export function getCreditsByMember(query: CommercialQuery = {}): Promise<Page<CreditMemberRow>> {
  return apiFetch<Page<CreditMemberRow>>(`/commercial/credits/members${buildQuery(query)}`);
}

export function getCreditTreasury(query: CommercialQuery = {}): Promise<CreditTreasuryDto> {
  return apiFetch<CreditTreasuryDto>(`/commercial/credits/treasury${buildQuery(query)}`);
}

export function getSalesSummary(groupBy: SalesGroup, query: CommercialQuery = {}): Promise<Page<SalesSummaryRow>> {
  const path = buildQuery(query);
  return apiFetch<Page<SalesSummaryRow>>(`/commercial/sales/summary${path}${path.includes("?") ? "&" : "?"}groupBy=${groupBy}`);
}
