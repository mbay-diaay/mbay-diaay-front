import { apiFetch } from "./client";
import { withPage, type Page, type PageQuery } from "./pagination";

export type PriceUnit = "kg" | "sac" | "caisse" | "unite";

export type PriceQuery = PageQuery & { scoopId?: string; product?: string; market?: string; fromDate?: string; toDate?: string };

export type PriceDto = {
  id: string;
  /** Coopérative propriétaire ; vide : relevé du réseau. */
  scoopId: string;
  product: string;
  market: string;
  unit: PriceUnit;
  priceFcfa: number;
  observedAt: string;
  note: string;
  recordedBy: string;
  cancelledAt: string | null;
  cancelReason: string | null;
};

export type LatestPriceDto = {
  product: string;
  market: string;
  unit: PriceUnit;
  recordCount: number;
  priceFcfa: number;
  previousPriceFcfa: number | null;
  observedAt: string;
};

export type CreatePriceBody = {
  scoopId?: string;
  product: string;
  market: string;
  unit: PriceUnit;
  priceFcfa: number;
  observedAt: string;
  note?: string;
};

export type AlertType = "stock" | "credit" | "operation" | "weather";

export type AlertDto = {
  key: string;
  type: AlertType;
  scoopId: string;
  title: string;
  detail: string;
  dueDate: string | null;
  late: boolean;
};

export type AlertsDto = Page<AlertDto> & {
  counts: { stock: number; credit: number; operation: number; weather: number; late: number };
  mailEnabled: boolean;
  dailyMailEnabled: boolean;
};

export type SendAlertsResult = { alerts: number; mode: "none" | "queue" | "inline" | "off" | "failed" };

function query(path: string, filters: Record<string, string | undefined>, page: PageQuery): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) if (value?.trim()) params.set(name, value.trim());
  return withPage(path, { ...Object.fromEntries(params), page: page.page, limit: page.limit });
}

const priceFilters = ({ scoopId, product, market, fromDate, toDate }: PriceQuery) => ({ scoopId, product, market, fromDate, toDate });

export function listLatestPrices(filters: PriceQuery = {}): Promise<Page<LatestPriceDto>> {
  return apiFetch<Page<LatestPriceDto>>(query("/commercial/prices/latest", priceFilters(filters), filters));
}

export function listPriceHistory(filters: PriceQuery = {}): Promise<Page<PriceDto>> {
  return apiFetch<Page<PriceDto>>(query("/commercial/prices", priceFilters(filters), filters));
}

export function createPrice(body: CreatePriceBody): Promise<PriceDto> {
  return apiFetch<PriceDto>("/commercial/prices", { method: "POST", body });
}

export function cancelPrice(priceId: string, reason: string): Promise<PriceDto> {
  return apiFetch<PriceDto>(`/commercial/prices/${encodeURIComponent(priceId)}/cancel`, { method: "POST", body: { reason } });
}

export function listAlerts(filters: PageQuery & { type?: AlertType; scoopId?: string } = {}): Promise<AlertsDto> {
  return apiFetch<AlertsDto>(query("/alerts", { type: filters.type, scoopId: filters.scoopId }, filters));
}

export function sendMyAlerts(): Promise<SendAlertsResult> {
  return apiFetch<SendAlertsResult>("/alerts/send-me", { method: "POST" });
}
