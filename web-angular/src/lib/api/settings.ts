import { apiFetch } from "./client";

export type FeatureKey =
  | "siteGate"
  | "mailMeetings"
  | "mailCoopRequests"
  | "mailAlertsDaily"
  | "alertsStock"
  | "alertsCredit"
  | "alertsOperation"
  | "testAccountsFixedCode";

export type FeatureSettings = {
  /** `siteGate` vaut `null` tant que rien n'a été réglé : le site garde sa valeur d'origine. */
  features: Record<Exclude<FeatureKey, "siteGate">, boolean> & { siteGate: boolean | null };
  testAccountsFixedCodeUntil: string | null;
  mailConfigured: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
};

export const fetchPublicSettings = () => apiFetch<{ siteGate: boolean | null }>("/settings/public", { auth: false });

export const fetchFeatureSettings = () => apiFetch<FeatureSettings>("/settings/features");

export const updateFeatureSettings = (changes: Partial<Record<FeatureKey, boolean>>) =>
  apiFetch<FeatureSettings>("/settings/features", { method: "PUT", body: changes });
