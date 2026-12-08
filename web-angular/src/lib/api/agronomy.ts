import { apiFetch } from "./client";
import { withPage, type Page, type PageQuery } from "./pagination";

export type CampaignStatusDto = "planifiée" | "en cours" | "clôturée";
export type CalendarStatusDto = "brouillon" | "validé" | "remplacé";
export type PlanStatusDto = "brouillon" | "validé" | "à jour";
export type OperationKindDto =
  | "préparation du sol"
  | "semis"
  | "repiquage"
  | "fertilisation"
  | "irrigation"
  | "désherbage"
  | "traitement"
  | "récolte";

export const OPERATION_KINDS: OperationKindDto[] = [
  "préparation du sol",
  "semis",
  "repiquage",
  "fertilisation",
  "irrigation",
  "désherbage",
  "traitement",
  "récolte",
];

export type HistoryEntryDto = { at: string; by: string; action: string };

export type CampaignDto = {
  id: string;
  /** Coopérative propriétaire ; vide : campagne de la zone. */
  scoopId: string;
  name: string;
  startDate: string;
  endDate: string;
  status: CampaignStatusDto;
  /** Vide : campagne officielle. Sinon : fiche du producteur propriétaire d'une campagne personnelle. */
  producerId?: string;
  history: HistoryEntryDto[];
};

export type CalendarStepDto = {
  id: string;
  kind: OperationKindDto;
  offsetDays: number;
  durationDays: number;
  note: string;
};

export type CalendarDto = {
  id: string;
  /** Coopérative propriétaire ; vide : calendrier de la zone. */
  scoopId: string;
  crop: string;
  version: number;
  status: CalendarStatusDto;
  steps: CalendarStepDto[];
  createdBy: string;
  validatedBy: string | null;
  validatedAt: string | null;
};

export type PlanInputDto = { name: string; quantity: number; unit: string };

export type PlanLineDto = {
  plotId: string | null;
  plotCode?: string;
  crop: string;
  areaHa: number;
  sowingMonth: string | null;
  expectedKg?: number | null;
  inputs?: PlanInputDto[];
};

export type PlanLineBody = {
  plotId?: string;
  crop: string;
  areaHa: number;
  sowingMonth?: string;
  expectedKg?: number;
  inputs?: PlanInputDto[];
};

export type PlanDto = {
  id: string;
  scoopId: string;
  producerId: string | null;
  producerName: string;
  campaign: string;
  lines: PlanLineDto[];
  notes: string;
  status: PlanStatusDto;
  /** `cooperative` : campagne officielle ; `personnelle` : campagne du producteur, hors des chiffres de la coopérative. */
  campaignScope?: "cooperative" | "personnelle";
  /** Rôle de l'auteur : producteur, technicien, gestionnaire… */
  createdByRole?: string;
  updatedAt: string;
};

export type OperationDto = {
  id: string;
  scoopId: string;
  planId: string;
  lineIndex: number;
  stepId: string | null;
  kind: OperationKindDto;
  doneAt: string;
  note: string;
  harvestKg?: number | null;
  photos?: { name: string; sizeKb: number; url?: string | null }[];
};

export type UpcomingStepDto = {
  id: string;
  planId: string;
  lineIndex: number;
  stepId: string;
  scoopId: string;
  producerName: string;
  campaign: string;
  crop: string;
  plotCode: string;
  kind: OperationKindDto;
  dueDate: string;
  endDate: string;
  state: "en retard" | "à faire" | "à venir";
  advice: string;
};

export type ProductionRowDto = {
  id: string;
  scoopId: string;
  producerId: string | null;
  producerName: string;
  campaign: string;
  crop: string;
  plotCode: string;
  areaHa: number;
  expectedKg: number | null;
  harvestedKg: number | null;
  gapKg: number | null;
  gapPct: number | null;
  yieldKgHa: number | null;
  operations: number;
};

export type ProductionTotalsDto = {
  lines: number;
  producers: number;
  areaHa: number;
  expectedKg: number;
  harvestedKg: number;
  compared: number;
  gapPct: number | null;
};

export type RotationRowDto = ProductionTotalsDto & { key: string; campaign: string; crop: string; sharePct: number | null };

export type AgronomyStatsDto = {
  campaigns: number;
  runningCampaign: string | null;
  validatedCalendars: number;
  plans: { total: number; brouillon: number; validé: number; "à jour": number };
  operations: number;
};

type Filters = PageQuery & Record<string, string | number | undefined>;

const query = (filters: Filters) => withPage("", filters);

export const getAgronomyStats = () => apiFetch<AgronomyStatsDto>("/agronomy/stats");

export const listCampaigns = (filters: Filters = {}) =>
  apiFetch<Page<CampaignDto>>(`/agronomy/campaigns${query(filters)}`);
export const createCampaign = (body: { scoopId?: string; producerId?: string; name: string; startDate: string; endDate: string }) =>
  apiFetch<CampaignDto>("/agronomy/campaigns", { method: "POST", body });
export const setCampaignStatus = (id: string, status: CampaignStatusDto) =>
  apiFetch<CampaignDto>(`/agronomy/campaigns/${id}/status`, { method: "PATCH", body: { status } });
export const updateCampaign = (
  id: string,
  body: { name?: string; startDate?: string; endDate?: string },
) => apiFetch<CampaignDto>(`/agronomy/campaigns/${id}`, { method: "PATCH", body });

export type CampaignOverviewDto = {
  id: string;
  scoopId: string;
  campaign: string;
  ownCampaign: boolean;
  status: CampaignStatusDto;
  startDate: string;
  endDate: string;
  plans: number;
  validatedPlans: number;
  producers: number;
  crops: string[];
  areaHa: number;
  expectedKg: number;
  harvestedKg: number;
};

export type CampaignTotalsDto = {
  campaign: string;
  ownerScoopId: string;
  producers: number;
  plans: number;
  validatedPlans: number;
  areaHa: number;
};

export const listCampaignOverview = (filters: Filters = {}) =>
  apiFetch<Page<CampaignOverviewDto> & { scoopIds: string[]; totals: CampaignTotalsDto[] }>(`/agronomy/campaigns/overview${query(filters)}`);

/** Un nom de campagne peut revenir dans plusieurs coopératives : un seul choix par nom dans les filtres. */
export const uniqueByName = <T extends { name: string }>(campaigns: T[]): T[] => [
  ...new Map(campaigns.map((campaign) => [campaign.name, campaign])).values(),
];

export const listCalendars = (filters: Filters = {}) =>
  apiFetch<Page<CalendarDto>>(`/agronomy/calendars${query(filters)}`);
export const createCalendar = (body: {
  scoopId?: string;
  crop: string;
  steps: { id: string; kind: OperationKindDto; offsetDays: number; durationDays: number; note?: string }[];
}) => apiFetch<CalendarDto>("/agronomy/calendars", { method: "POST", body });
export const validateCalendar = (id: string) =>
  apiFetch<CalendarDto>(`/agronomy/calendars/${id}/validate`, { method: "POST", body: {} });
export const updateCalendar = (
  id: string,
  body: {
    crop?: string;
    steps?: { id: string; kind: OperationKindDto; offsetDays: number; durationDays: number; note?: string }[];
  },
) => apiFetch<CalendarDto>(`/agronomy/calendars/${id}`, { method: "PATCH", body });

export const listPlans = (filters: Filters = {}) => apiFetch<Page<PlanDto>>(`/agronomy/plans${query(filters)}`);
export const createPlan = (body: {
  scoopId: string;
  producerId?: string;
  producerName: string;
  campaign: string;
  lines: PlanLineBody[];
  notes?: string;
}) => apiFetch<PlanDto>("/agronomy/plans", { method: "POST", body });
export const validatePlan = (id: string) =>
  apiFetch<PlanDto>(`/agronomy/plans/${id}/validate`, { method: "POST", body: {} });
export const updatePlan = (
  id: string,
  body: {
    campaign?: string;
    lines?: PlanLineBody[];
    notes?: string;
  },
) => apiFetch<PlanDto>(`/agronomy/plans/${id}`, { method: "PATCH", body });

export const listOperations = (filters: Filters = {}) =>
  apiFetch<Page<OperationDto>>(`/agronomy/operations${query(filters)}`);
export const createOperation = (body: {
  planId: string;
  lineIndex: number;
  stepId?: string;
  kind: OperationKindDto;
  doneAt: string;
  note?: string;
  harvestKg?: number;
}) => apiFetch<OperationDto>("/agronomy/operations", { method: "POST", body });
export const updateOperation = (
  id: string,
  body: { kind?: OperationKindDto; doneAt?: string; note?: string; harvestKg?: number },
) => apiFetch<OperationDto>(`/agronomy/operations/${id}`, { method: "PATCH", body });
export const deleteOperation = (id: string) =>
  apiFetch<{ deleted: boolean; id: string }>(`/agronomy/operations/${id}`, { method: "DELETE" });

export const duplicatePlans = (body: { fromCampaign: string; toCampaign: string; scoopId?: string }) =>
  apiFetch<{ created: number; skipped: number }>("/agronomy/plans/duplicate", { method: "POST", body });

export const listUpcomingSteps = (filters: Filters = {}) =>
  apiFetch<Page<UpcomingStepDto> & { late: number; due: number; soon: number }>(`/agronomy/upcoming${query(filters)}`);

export const listProduction = (filters: Filters = {}) => apiFetch<Page<ProductionRowDto>>(`/agronomy/production${query(filters)}`);
export const getProductionSummary = (filters: Filters = {}) => apiFetch<ProductionTotalsDto>(`/agronomy/production/summary${query(filters)}`);
export const listRotation = (filters: Filters = {}) => apiFetch<Page<RotationRowDto>>(`/agronomy/rotation${query(filters)}`);

export async function addOperationPhoto(id: string, image: Blob): Promise<OperationDto> {
  const form = new FormData();
  form.append("file", image, "photo");
  return apiFetch<OperationDto>(`/agronomy/operations/${id}/photos`, { method: "PUT", body: form });
}
export const removeOperationPhoto = (id: string, slot: string) =>
  apiFetch<OperationDto>(`/agronomy/operations/${id}/photos/${encodeURIComponent(slot)}`, { method: "DELETE" });

export type StatsGroupDto = {
  producers: number;
  plans: number;
  areaHa: number;
  expectedKg: number;
  harvestedKg: number;
  yieldKgHa: number | null;
};

export type StatsBlockDto = Omit<StatsGroupDto, "plans"> & {
  plans: { total: number; byStatus: Record<string, number> };
  campaigns: number;
  byCrop: (StatsGroupDto & { crop: string })[];
  byCampaign: (StatsGroupDto & { campaign: string })[];
  byScoop: (StatsGroupDto & { scoopId: string })[];
};

/** Statistiques détaillées : campagnes officielles et personnelles, toujours séparées. */
export type StatsDetailDto = { scope: string; cooperative: StatsBlockDto | null; personnelle: StatsBlockDto | null };

export const getStatsDetail = (filters: { scoopId?: string; campaign?: string; scope?: string } = {}) =>
  apiFetch<StatsDetailDto>(`/agronomy/stats/detail${query(filters)}`);
