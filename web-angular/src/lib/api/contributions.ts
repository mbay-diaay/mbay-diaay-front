import type { ActionResult } from "../dossiers";
import type { MessageKey } from "../i18n";
import type {
  ContributionPayment,
  ContributionRule,
  PaymentMethod,
  Periodicity,
} from "../mock/cooperative";
import { actions } from "../store";
import { ApiError, apiFetch } from "./client";
import { isApiMode } from "./config";
import { fetchAllPages, type Page, type PageQuery, withPage } from "./pagination";

/**
 * Cotisations côté API : règle par coopérative, paiements (reçu numéroté, annulation par contre-écriture). Le serveur
 * garde le dernier mot (droits, périmètre, règles) ; en mode démonstration, tout reste dans le store.
 */
type ApiRule = {
  scoopId: string;
  amountFcfa: number;
  periodicity: Periodicity;
  dueDate: string;
  startYear: number;
  confirmed: boolean;
};

type ApiPayment = {
  id: string;
  scoopId: string;
  memberId: string;
  amountFcfa: number;
  paidAt: string;
  period: string;
  method: PaymentMethod;
  receipt: string;
  recordedBy: string;
  note: string;
  reference: string | null;
  source: "manuel" | "lien";
  reversalOf: string | null;
  voided: { at: string; by: string; reason: string } | null;
};

const toRule = (row: ApiRule): ContributionRule => ({
  scoopId: row.scoopId,
  amount: row.amountFcfa,
  periodicity: row.periodicity,
  dueDate: row.dueDate,
  startYear: row.startYear,
  confirmed: row.confirmed,
});

const toPayment = (row: ApiPayment): ContributionPayment => ({
  id: row.id,
  scoopId: row.scoopId,
  memberId: row.memberId,
  amount: row.amountFcfa,
  paidAt: row.paidAt,
  period: row.period,
  method: row.method,
  receipt: row.receipt,
  recordedBy: row.recordedBy,
  note: row.note,
  voided: row.voided,
  reference: row.reference,
  source: row.source,
  reversalOf: row.reversalOf,
});

const listPayments = (query: PageQuery) => apiFetch<Page<ApiPayment>>(withPage("/contributions/payments", query));

/** Code de l'API → message déjà traduit côté front. */
const ERROR_KEYS: Record<string, MessageKey> = {
  NOT_A_MEMBER: "errors.contribution.notMember",
  NO_RULE: "errors.contribution.noRule",
  INVALID_PERIOD: "errors.contribution.period",
  INVALID_DATE: "errors.contribution.date",
  INVALID_DUE_DATE: "errors.contribution.rule",
  MEMBER_NOT_FOUND: "errors.contribution.member",
  PAYMENT_NOT_FOUND: "errors.contribution.notFound",
  ALREADY_VOIDED: "errors.contribution.alreadyVoided",
  REVERSAL_LOCKED: "errors.contribution.reversalLocked",
  REASON_REQUIRED: "errors.contribution.reason",
  SCOOP_FORBIDDEN: "errors.library.scope",
};

export function contributionApiError(error: unknown): MessageKey {
  if (error instanceof ApiError) {
    const cause = (error.details as { code?: string } | undefined)?.code ?? error.code;
    return ERROR_KEYS[cause] ?? ERROR_KEYS[error.code] ?? "errors.users.api";
  }
  return "errors.users.api";
}

/** Charge règles et paiements du périmètre dans le store (mode API). Silencieux si l'API ne répond pas. */
export async function loadContributionsIntoStore(): Promise<void> {
  if (!isApiMode()) return;
  try {
    const [rules, payments] = await Promise.all([
      apiFetch<{ items: ApiRule[] }>("/contributions/rules"),
      fetchAllPages(listPayments),
    ]);
    actions.replaceContributionsFromApi(rules.items.map(toRule), payments.map(toPayment));
  } catch {
    // Les données déjà en mémoire restent affichées ; l'erreur se verra à la prochaine action.
  }
}

export type PaymentInput = {
  memberId: string;
  amount: number;
  period: string;
  method: PaymentMethod;
  note?: string;
  /** Date et heure ISO ; seul le jour part au serveur. */
  paidAt?: string;
  reference?: string;
};

export type RuleInput = Pick<ContributionRule, "amount" | "periodicity" | "dueDate" | "startYear"> & {
  confirmed?: boolean;
};

/** Actions « cotisations » des écrans : mode démonstration = store ; mode API = serveur, même résultat. */
export const contributionActions = {
  async setRule(scoopId: string, rule: RuleInput): Promise<ActionResult> {
    if (!isApiMode()) return actions.setContributionRule(scoopId, rule);
    try {
      const saved = await apiFetch<ApiRule>("/contributions/rules", {
        method: "PUT",
        body: {
          scoopId,
          amountFcfa: Math.round(rule.amount),
          periodicity: rule.periodicity,
          dueDate: rule.dueDate,
          startYear: rule.startYear,
          confirmed: rule.confirmed ?? false,
        },
      });
      actions.mergeContributionRuleFromApi(toRule(saved));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: contributionApiError(error) };
    }
  },

  async record(input: PaymentInput): Promise<ActionResult<{ id: string; receipt: string }>> {
    if (!isApiMode()) return actions.recordPayment(input);
    try {
      const saved = await apiFetch<ApiPayment>("/contributions/payments", {
        method: "POST",
        body: {
          memberId: input.memberId,
          amountFcfa: input.amount,
          period: input.period,
          method: input.method,
          ...(input.paidAt ? { paidAt: input.paidAt.slice(0, 10) } : {}),
          ...(input.note?.trim() ? { note: input.note.trim() } : {}),
          ...(input.reference?.trim() ? { reference: input.reference.trim() } : {}),
        },
      });
      actions.mergeContributionPaymentsFromApi([toPayment(saved)]);
      return { ok: true, id: saved.id, receipt: saved.receipt };
    } catch (error) {
      return { ok: false, error: contributionApiError(error) };
    }
  },

  async void(id: string, reason: string): Promise<ActionResult> {
    if (!isApiMode()) return actions.voidPayment(id, reason);
    try {
      const done = await apiFetch<{ payment: ApiPayment; reversal: ApiPayment }>(
        `/contributions/payments/${encodeURIComponent(id)}/void`,
        { method: "POST", body: { reason: reason.trim() } },
      );
      actions.mergeContributionPaymentsFromApi([toPayment(done.payment), toPayment(done.reversal)]);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: contributionApiError(error) };
    }
  },
};
