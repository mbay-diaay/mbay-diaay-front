import type { RoleId } from "../permissions";
import { apiFetch } from "./client";
import { type Page, type PageQuery, withPage } from "./pagination";

export type ApiUser = {
  id: string;
  email: string;
  name: string;
  role: RoleId;
  scoopId: string | null;
  /** Coopératives liées (technicien et faîtière : plusieurs). */
  scoopIds?: string[];
  phone: string | null;
  active: boolean;
  /** Technicien : sexe et âge saisis à la création. */
  sex?: "F" | "H" | null;
  age?: number | null;
  photoUrl?: string | null;
  /** Technicien : identifiants des GIE suivis (vide : toute la coopérative). */
  organisationIds?: string[];
  /** Technicien : vrai tant qu'il n'a pas utilisé son code temporaire pour choisir son mot de passe. */
  registrationStatus?: "en attente" | "refusée" | null;
  /** Gestionnaire invité : n'a pas encore choisi son mot de passe avec le lien reçu par e-mail. */
  invitationPending?: boolean;
  invitationExpiresAt?: string | null;
  /** Compte de test (code fixe) ; le code n'est jamais renvoyé. */
  isTest?: boolean;
  testCodeSet?: boolean;
};

/** Une page d'utilisateurs (tri par nom). */
export function listUsers(query: PageQuery = {}) {
  return apiFetch<Page<ApiUser>>(withPage("/users", query));
}

export function createUser(body: {
  name: string;
  email: string;
  role: RoleId;
  scoopId?: string;
  scoopIds?: string[];
  phone?: string;
  password?: string;
  /** Sans mot de passe : le serveur envoie une invitation par e-mail pour qu'elle le choisisse. */
  invite?: boolean;
  /** Super administrateur seulement : compte de test avec son code fixe à 6 chiffres. */
  isTest?: boolean;
  testCode?: string;
}) {
  return apiFetch<ApiUser & { invitationSent?: boolean }>("/users", { method: "POST", body });
}

export function toggleUserActive(id: string) {
  return apiFetch<ApiUser>(`/users/${id}/toggle-active`, { method: "POST", body: {} });
}

/** Modifie un compte (rôle, SCOOP…). Attribuer ou retirer le rôle super administrateur exige `role.configure`. */
export function updateUser(
  id: string,
  body: {
    role?: RoleId;
    scoopId?: string | null;
    scoopIds?: string[];
    name?: string;
    phone?: string | null;
    sex?: "F" | "H" | null;
    age?: number | null;
    /** Super administrateur seulement : marquer le compte comme compte de test, ou changer son code fixe. */
    isTest?: boolean;
    testCode?: string;
  },
) {
  return apiFetch<ApiUser>(`/users/${id}`, { method: "PATCH", body });
}

/**
 * GIE suivis par un technicien (droit `user.manage` ou `technician.invite`). Remplace les liaisons du périmètre de la
 * session ; une liste vide veut dire « toute la coopérative ». Le serveur trace le changement.
 */
export function setTechnicianOrganisations(id: string, organisationIds: string[]) {
  return apiFetch<ApiUser>(`/users/${encodeURIComponent(id)}/organisations`, {
    method: "PUT",
    body: { organisationIds },
  });
}

/** Supprime définitivement un compte (droit `user.manage`, adresse e-mail retapée pour confirmer). */
export function deleteUser(id: string, confirmEmail: string) {
  return apiFetch<{ deleted: true }>(`/users/${id}/delete`, { method: "POST", body: { confirmEmail } });
}

/** Un gestionnaire crée un compte dans SA coopérative (rôle de coopérative ou sous-rôle de cette coopérative). */
export function createScoopAccount(
  scoopId: string,
  body: { name: string; email: string; role: RoleId; phone?: string },
) {
  return apiFetch<ApiUser>(`/scoops/${encodeURIComponent(scoopId)}/accounts`, { method: "POST", body });
}

/** Lie à la coopérative un technicien déjà inscrit ailleurs, par son adresse e-mail. */
export function linkTechnicianToScoop(scoopId: string, email: string) {
  return apiFetch<ApiUser>(`/scoops/${encodeURIComponent(scoopId)}/technicians/link`, {
    method: "POST",
    body: { email },
  });
}

/** Code perdu : la coopérative définit un nouveau code à 5 chiffres (technicien ou producteur de sa coopérative). */
export function setAccessCode(scoopId: string, userId: string, code: string) {
  return apiFetch<ApiUser>(`/scoops/${encodeURIComponent(scoopId)}/accounts/${encodeURIComponent(userId)}/code`, {
    method: "POST",
    body: { code },
  });
}

/** Adresse technique donnée à un technicien créé par téléphone seul : elle ne s'affiche jamais. */
export function isTechnicalEmail(email: string): boolean {
  return email.endsWith("@technicien.mbaydiaay.local") || email.endsWith("@producteur.mbaydiaay.local") || /^tel-\d+@(technicien|producteur)\.mbaydiaay\.local$/.test(email);
}

/** Envoie (ou renvoie) le lien d'activation par e-mail à un compte qui n'a pas encore de mot de passe. */
export function inviteUser(id: string) {
  return apiFetch<{ sent: boolean; expiresAt: string }>(`/users/${id}/invite`, { method: "POST", body: {} });
}

/** Remplace le gestionnaire d'une coopérative : le serveur crée le nouveau compte, désactive l'ancien et invite. */
export type ReplaceManagerResult = {
  newManager: ApiUser;
  previousManager: ApiUser | null;
  invitationSent: boolean;
};

export function replaceScoopManager(scoopId: string, body: { name: string; email: string; phone?: string }) {
  return apiFetch<ReplaceManagerResult>(`/scoops/${encodeURIComponent(scoopId)}/manager/replace`, {
    method: "POST",
    body,
  });
}

/** Vrai si l'erreur de l'API dit que l'adresse e-mail est déjà prise (409 `EMAIL_TAKEN`). */
export function isEmailTakenError(error: unknown): boolean {
  const candidate = error as { status?: number; code?: string; details?: unknown } | null;
  if (!candidate || typeof candidate !== "object") return false;
  const detailCode = (candidate.details as { code?: string } | undefined)?.code;
  return candidate.code === "EMAIL_TAKEN" || detailCode === "EMAIL_TAKEN";
}
