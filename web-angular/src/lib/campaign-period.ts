/** Bornes d'une campagne, identiques à celles du serveur : une année mal saisie (« 0022 ») ne part jamais. */
export const CAMPAIGN_YEAR_MIN = 2000;
export const CAMPAIGN_YEAR_MAX = 2100;
export const CAMPAIGN_MAX_DAYS = 731;

export type CampaignPeriodError = "year" | "order" | "length";

/** Problème de la période, ou `null` tant qu'elle est acceptable ou incomplète. */
export function campaignPeriodError(startDate: string, endDate: string): CampaignPeriodError | null {
  const days = [startDate, endDate].filter(Boolean);
  const badYear = days.some((day) => {
    const year = Number(day.split("-")[0]);
    return Number.isNaN(Date.parse(day)) || year < CAMPAIGN_YEAR_MIN || year > CAMPAIGN_YEAR_MAX;
  });
  if (badYear) return "year";
  if (days.length < 2) return null;
  const length = (Date.parse(endDate) - Date.parse(startDate)) / 86_400_000;
  if (length <= 0) return "order";
  return length > CAMPAIGN_MAX_DAYS ? "length" : null;
}
