import { apiFetch } from "./client";

/** Rôles qui peuvent s'inscrire eux-mêmes. */
export type RegistrationRole = "technicien" | "producteur";

export type PublicScoop = { id: string; name: string };
export type PublicOrganisation = { id: string; name: string; village: string | null };

/** Demande d'inscription vue par la coopérative. */
export type RegistrationRequest = {
  id: string;
  name: string;
  role: RegistrationRole;
  phone: string | null;
  sex: "F" | "H" | null;
  age: number | null;
  status: "en attente" | "refusée";
  organisationId: string | null;
  organisationName: string | null;
  refusalReason: string | null;
  registeredAt: string | null;
};

export type RegisterBody = {
  role: RegistrationRole;
  firstName: string;
  lastName: string;
  phone: string;
  /** 5 chiffres choisis par la personne. */
  code: string;
  scoopId: string;
  organisationId?: string;
  /** Obligatoire. */
  sex: "F" | "H";
  age?: number;
};

/** Coopératives proposées à l'inscription (page publique : aucune connexion). */
export function listPublicScoops() {
  return apiFetch<PublicScoop[]>("/public/registration/scoops", { auth: false });
}

export function listPublicOrganisations(scoopId: string) {
  return apiFetch<PublicOrganisation[]>(`/public/registration/scoops/${encodeURIComponent(scoopId)}/organisations`, { auth: false });
}

export function registerAccount(body: RegisterBody) {
  return apiFetch<{ ok: boolean; status: "en attente"; message: string }>("/auth/register", { method: "POST", body, auth: false });
}

/** Demandes d'inscription d'une coopérative (en attente, puis refusées). */
export function listRegistrations(scoopId: string) {
  return apiFetch<RegistrationRequest[]>(`/scoops/${encodeURIComponent(scoopId)}/registrations`);
}

export function approveRegistration(scoopId: string, userId: string) {
  return apiFetch<{ ok: boolean }>(`/scoops/${encodeURIComponent(scoopId)}/registrations/${encodeURIComponent(userId)}/approve`, {
    method: "POST",
    body: {},
  });
}

export function refuseRegistration(scoopId: string, userId: string, reason: string) {
  return apiFetch<{ ok: boolean }>(`/scoops/${encodeURIComponent(scoopId)}/registrations/${encodeURIComponent(userId)}/refuse`, {
    method: "POST",
    body: { reason },
  });
}

export type PhoneSignInResponse = {
  accessToken: string;
  user: { id: string; email: string; name: string; role: string; scoopId: string | null };
};

/** Connexion d'un technicien ou d'un producteur : téléphone + code à 5 chiffres. */
export function signInByPhone(phone: string, code: string) {
  // Le site de test déclare son type d'appareil ; l'application mobile envoie aussi sa position (latitude, longitude).
  const device = { type: "web", model: typeof navigator === "undefined" ? "" : navigator.userAgent.slice(0, 120) };
  return apiFetch<PhoneSignInResponse>("/auth/phone/sign-in", { method: "POST", body: { phone, password: code, device }, auth: false });
}
