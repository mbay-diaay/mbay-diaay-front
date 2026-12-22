import { apiFetch } from "./client";

export type FeatureKey =
  | "siteGate"
  | "mailMeetings"
  | "mailCoopRequests"
  | "mailAlertsDaily"
  | "mailRemindersDaily"
  | "alertsStock"
  | "alertsCredit"
  | "alertsOperation"
  | "alertsWeather"
  | "testAccountsFixedCode"
  | "apiDocs"
  | "selfRegistration"
  | "autoApproveTechnicianDossiers";

export type SessionUnit = "minutes" | "hours" | "days";
/** Durée d'une session (temps sans activité avant de se reconnecter), ou aucune limite. */
export type SessionLifetime = { unlimited: boolean; amount: number; unit: SessionUnit };
export type SessionSettings = Record<"web" | "mobile", SessionLifetime & { custom: boolean }>;

export type FeatureSettings = {
  /** `siteGate` vaut `null` tant que rien n'a été réglé : le site garde sa valeur d'origine. */
  features: Record<Exclude<FeatureKey, "siteGate">, boolean> & { siteGate: boolean | null };
  sessions: SessionSettings;
  mailConfigured: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
};

export const fetchPublicSettings = () => apiFetch<{ siteGate: boolean | null }>("/settings/public", { auth: false });

export const fetchFeatureSettings = () => apiFetch<FeatureSettings>("/settings/features");

export const updateFeatureSettings = (changes: Partial<Record<FeatureKey, boolean>>) =>
  apiFetch<FeatureSettings>("/settings/features", { method: "PUT", body: changes });

export const updateSessionSettings = (sessions: Partial<Record<"web" | "mobile", SessionLifetime>>) =>
  apiFetch<FeatureSettings>("/settings/features", { method: "PUT", body: { sessions } });
