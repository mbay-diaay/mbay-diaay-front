/**
 * Règles du circuit de validation d'un dossier producteur (plan 4.5.8). Fonctions pures : le store les applique,
 * l'interface les lit pour griser un bouton, les tests les rejouent sans écran.
 *
 * Circuit : brouillon, soumis, en examen (ou complément demandé, qui revient au technicien), approuvé ou refusé.
 * Un dossier refusé ne se rouvre pas : le technicien en crée un nouveau.
 */
import { isSenegalPhone } from "./phone-sn";
import type { Producer, ProducerSurvey } from "./mock/data";
import type {
  DossierDraft,
  DossierStatus,
  ProducerDossier,
  RefusalReason,
} from "./mock/cooperative";
import type { RoleId } from "./permissions";
import { tNow } from "./i18n";

export type ActionResult<T = object> =
  ({ ok: true } & T) | { ok: false; error: string; issues?: DraftIssue[] };

/**
 * Rôles qui peuvent approuver un dossier qu'ils ont eux-mêmes créé ou soumis. Le gestionnaire de la coopérative peut tout
 * faire dans sa coopérative : il saisit, soumet et décide. La décision reste tracée « auto-approuvé » ; tous les autres
 * rôles gardent la séparation des tâches.
 */
export const SELF_APPROVE_ROLES: readonly RoleId[] = ["gestionnaire"];

/**
 * Rôles qui décident (approuver ou refuser) : la secrétaire instruit (examen, demande de complément) mais ne décide
 * pas ; la décision revient au gestionnaire ou au représentant (l'administrateur garde tous les droits).
 */
export const DECIDE_ROLES: readonly RoleId[] = [
  "superadmin",
  "admin",
  "gestionnaire",
  "representant",
  "bureau",
];
export const canDecide = (role: RoleId) => DECIDE_ROLES.includes(role);

/** Délai sans réponse après lequel un rappel est envoyé (jamais une approbation automatique). */
export const REMINDER_DAYS = 14;

const TRANSITIONS: Record<DossierStatus, readonly DossierStatus[]> = {
  brouillon: ["soumis"],
  soumis: ["en examen", "complément demandé", "approuvé", "refusé"],
  "en examen": ["complément demandé", "approuvé", "refusé"],
  "complément demandé": ["soumis"],
  approuvé: [],
  refusé: [],
};

export const canTransition = (from: DossierStatus, to: DossierStatus) =>
  TRANSITIONS[from].includes(to);

/** Le technicien ne modifie un dossier que tant qu'il n'est pas entre les mains de la coopérative. */
export const isEditable = (d: Pick<ProducerDossier, "status">) =>
  d.status === "brouillon" || d.status === "complément demandé";

export const isClosed = (d: Pick<ProducerDossier, "status">) =>
  d.status === "approuvé" || d.status === "refusé";

export interface DraftIssue {
  field: keyof DossierDraft | "pièces";
  message: string;
}

const CNI = /^[12]\d{12}$/;

/** Date de naissance facultative : une vraie date passée qui donne entre 15 et 100 ans (même règle que l'API). */
export function birthDateOk(value: string | null | undefined, today: Date = new Date()): boolean {
  if (!value) return true;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const born = new Date(Date.UTC(year, month - 1, day));
  if (born.getUTCFullYear() !== year || born.getUTCMonth() !== month - 1 || born.getUTCDate() !== day) return false;
  let age = today.getUTCFullYear() - year;
  if (today.getUTCMonth() < month - 1 || (today.getUTCMonth() === month - 1 && today.getUTCDate() < day)) age -= 1;
  return age >= 15 && age <= 100;
}
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const digits = (s: string) => s.replace(/\D/g, "");

export interface DuplicateHint {
  producerId: string;
  reason: "CNI identique" | "téléphone identique" | "même nom et même village";
}

/** Premier producteur existant qui ressemble au brouillon. Un doublon signale, il ne bloque pas. */
export function findDuplicate(d: DossierDraft, producers: Producer[]): DuplicateHint | null {
  const live = producers.filter((p) => !p.mergedInto);
  const cni = digits(d.cni);
  if (cni) {
    const hit = live.find((p) => digits(p.cni) === cni);
    if (hit) return { producerId: hit.id, reason: "CNI identique" };
  }
  const phone = digits(d.phone);
  if (phone) {
    const hit = live.find((p) => digits(p.phone) === phone);
    if (hit) return { producerId: hit.id, reason: "téléphone identique" };
  }
  const name = norm(`${d.firstName} ${d.lastName}`);
  const hit = live.find(
    (p) => norm(`${p.firstName} ${p.lastName}`) === name && norm(p.village) === norm(d.village),
  );
  return hit ? { producerId: hit.id, reason: "même nom et même village" } : null;
}

/** Contrôles bloquants à la soumission : champs obligatoires, CNI et téléphone valides, âge plausible. */
export function validateDraft(d: DossierDraft, documentCount: number): DraftIssue[] {
  const issues: DraftIssue[] = [];
  if (!d.firstName.trim())
    issues.push({ field: "firstName", message: tNow("errors.dossier.lePrenomEstObligatoire") });
  if (!d.lastName.trim())
    issues.push({ field: "lastName", message: tNow("errors.dossier.leNomEstObligatoire") });
  if (!d.village.trim())
    issues.push({ field: "village", message: tNow("errors.dossier.leVillageEstObligatoire") });
  if (!d.orgId)
    issues.push({ field: "orgId", message: tNow("errors.dossier.lOrganisationEstObligatoire") });
  if (d.age === null || !Number.isInteger(d.age) || d.age < 15 || d.age > 100)
    issues.push({ field: "age", message: tNow("errors.dossier.lAgeDoitEtreCompris") });
  if (!birthDateOk(d.birthDate))
    issues.push({ field: "birthDate", message: tNow("errors.dossier.laDateDeNaissanceDoitEtre") });
  if (!d.phone.trim() || !isSenegalPhone(d.phone.trim()))
    issues.push({ field: "phone", message: tNow("errors.dossier.leTelephoneDoitRessemblerA") });
  if (!CNI.test(digits(d.cni)))
    issues.push({
      field: "cni",
      message: tNow("errors.dossier.laCniDoitComporter13"),
    });
  if (documentCount === 0)
    issues.push({
      field: "pièces",
      message: tNow("errors.dossier.joignezAuMoinsUnePiece"),
    });
  return issues;
}

/**
 * Format du téléphone et de la CNI quand ils sont renseignés : un brouillon peut rester incomplet, mais jamais contenir
 * une valeur mal formée.
 */
export function draftFormatIssues(d: Pick<DossierDraft, "phone" | "cni"> & { birthDate?: string | null | undefined }): DraftIssue[] {
  const issues: DraftIssue[] = [];
  if (!birthDateOk(d.birthDate))
    issues.push({ field: "birthDate", message: tNow("errors.dossier.laDateDeNaissanceDoitEtre") });
  if (d.phone.trim() && !isSenegalPhone(d.phone.trim()))
    issues.push({ field: "phone", message: tNow("errors.dossier.leTelephoneDoitRessemblerA") });
  if (d.cni.trim() && !CNI.test(digits(d.cni)))
    issues.push({ field: "cni", message: tNow("errors.dossier.laCniDoitComporter13") });
  return issues;
}

export interface Actor {
  email: string;
  role: RoleId;
}

/**
 * Séparation des tâches : qui crée ou soumet un dossier ne peut pas l'approuver, sauf le rang le plus élevé
 * (liste vide aujourd'hui : séparation absolue). Un refus suit la même règle.
 */
export function decisionCheck(
  d: Pick<ProducerDossier, "createdByEmail" | "submittedByEmail">,
  actor: Actor,
): ActionResult<{ selfDecided: boolean }> {
  const involved = [d.createdByEmail, d.submittedByEmail].includes(actor.email);
  if (!involved) return { ok: true, selfDecided: false };
  if (SELF_APPROVE_ROLES.includes(actor.role)) return { ok: true, selfDecided: true };
  return {
    ok: false,
    error: tNow("errors.dossier.vousAvezCreeOuSoumis"),
  };
}

export const requiresComment = (reason: RefusalReason) => reason === "autre";

/** Dossiers soumis ou en examen sans réponse depuis plus de `REMINDER_DAYS`, pas encore rappelés. */
export function dueReminders(
  dossiers: ProducerDossier[],
  nowIso: string,
  days = REMINDER_DAYS,
): ProducerDossier[] {
  const limit = new Date(nowIso).getTime() - days * 86_400_000;
  return dossiers.filter((d) => {
    if (d.status !== "soumis" && d.status !== "en examen") return false;
    if (d.remindedAt) return false;
    const since = d.history.filter((h) => h.action === "soumis" || h.action === "pris en examen");
    const last = since[since.length - 1]?.at ?? d.submittedAt;
    return !!last && new Date(last).getTime() <= limit;
  });
}

/** Âge jusqu'auquel un producteur est compté comme « jeune » (15 à 35 ans). */
const YOUTH_MAX_AGE = 35;

/** Une réponse de profil, même « non », suffit : une case décochée à « non » est une information. */
export function hasProfileAnswers(draft: DossierDraft): boolean {
  return Object.values(draft.profile ?? {}).some(
    (value) => value !== undefined && value !== null && value !== "",
  );
}

/** Enquête de la fiche créée à l'approbation : reprend le profil saisi avec le dossier (`null` si rien n'a été saisi). */
export function surveyFromDossier(
  draft: DossierDraft,
  dossierId: string,
  filledBy: string,
  at: string,
): ProducerSurvey | null {
  if (!hasProfileAnswers(draft)) return null;
  const profile = draft.profile ?? {};
  return {
    source: "dossier",
    batch: dossierId,
    surveyedAt: at,
    phase: "Inscription",
    durationMin: null,
    zone: "",
    supervisor: filledBy,
    opStatus: profile.opStatus ?? "",
    ageGroup: null,
    youth: draft.age === null ? null : draft.age <= YOUTH_MAX_AGE,
    youthDeclared: null,
    womanHead: profile.womanHead ?? null,
    education: profile.education || null,
    smartphone: profile.smartphone ?? null,
    mobileApps: null,
    seniorityYears: profile.seniorityYears ?? null,
    plotCount: profile.plotCount ?? null,
    totalAreaHa: profile.totalAreaHa ?? null,
    cultivatedAreaHa: profile.cultivatedAreaHa ?? null,
    cropsPracticed: [],
    difficulties: [],
    needs: [],
    needsText: "",
    rotatingFund: profile.rotatingFund ?? null,
    interviewGps: null,
    phoneValid: null,
    cniFormatValid: null,
    qualityStatus: "Validée",
    alerts: [],
    observations: "",
    consent: profile.consent === undefined ? null : profile.consent ? "Oui" : "Non",
  };
}
