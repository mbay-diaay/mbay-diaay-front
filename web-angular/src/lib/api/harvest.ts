import { apiFetch } from "./client";
import { withPage, type Page, type PageQuery } from "./pagination";

export type HarvestPurchaseDto = {
  id: string;
  scoopId: string;
  producerId: string;
  producerName: string;
  crop: string;
  campaign: string;
  quantityKg: number;
  pricePerKgFcfa: number;
  totalFcfa: number;
  creditOffsetFcfa: number;
  cashPaidFcfa: number;
  creditId: string | null;
  purchaseDate: string;
  note: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdBy: string;
};

export type HarvestSummaryDto = { count: number; quantityKg: number; totalFcfa: number; cashPaidFcfa: number; creditOffsetFcfa: number };

export type HarvestFilters = { scoopId?: string; q?: string; fromDate?: string; toDate?: string };

export type CreateHarvestPurchaseBody = {
  scoopId: string;
  producerId: string;
  producerName: string;
  crop: string;
  campaign?: string;
  quantityKg: number;
  pricePerKgFcfa: number;
  purchaseDate: string;
  creditId?: string;
  creditOffsetFcfa?: number;
  note?: string;
};

function path(base: string, filters: HarvestFilters, page?: PageQuery): string {
  const params: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(filters)) if (value?.trim()) params[name] = value.trim();
  if (page) {
    params["page"] = page.page ?? 1;
    params["limit"] = page.limit ?? 20;
  }
  return withPage(base, params);
}

export function listHarvestPurchases(filters: HarvestFilters, page: PageQuery): Promise<Page<HarvestPurchaseDto>> {
  return apiFetch<Page<HarvestPurchaseDto>>(path("/commercial/harvest-purchases", filters, page));
}

export function getHarvestSummary(filters: HarvestFilters): Promise<HarvestSummaryDto> {
  return apiFetch<HarvestSummaryDto>(path("/commercial/harvest-purchases/summary", filters));
}

export function createHarvestPurchase(body: CreateHarvestPurchaseBody): Promise<HarvestPurchaseDto> {
  return apiFetch<HarvestPurchaseDto>("/commercial/harvest-purchases", { method: "POST", body });
}

export function cancelHarvestPurchase(purchaseId: string, reason: string): Promise<HarvestPurchaseDto> {
  return apiFetch<HarvestPurchaseDto>(`/commercial/harvest-purchases/${encodeURIComponent(purchaseId)}/cancel`, { method: "POST", body: { reason } });
}
