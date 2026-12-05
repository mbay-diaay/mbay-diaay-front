import type { MessageKey } from "./i18n";

/** Canaux de vente proposés (mêmes codes que le serveur) ; « autre » permet d'en saisir un. */
export const SALE_CHANNELS = [
  "local",
  "louma",
  "thiaroye",
  "dakar",
  "regions",
  "bord_champ",
  "collecteur",
  "grossiste",
  "detaillant",
  "transformation",
  "restauration",
  "institution",
  "supermarche",
  "direct",
  "en_ligne",
  "export",
  "autre",
] as const;

export const STOCK_CATEGORIES = [
  "semences",
  "plants",
  "engrais",
  "fumure",
  "amendements",
  "pesticides",
  "herbicides",
  "fongicides",
  "insecticides",
  "biopesticides",
  "irrigation",
  "outillage",
  "materiel",
  "carburant",
  "emballages",
  "protection",
  "aliments",
  "veterinaire",
  "autre",
] as const;

export const CHOICE_MAX_LENGTH = 60;

/** Libellé d'un code proposé ; une saisie libre s'affiche telle quelle. */
export function choiceLabel(kind: "channel" | "category", value: string, translate: (key: MessageKey) => string): string {
  const listed: readonly string[] = kind === "channel" ? SALE_CHANNELS : STOCK_CATEGORIES;
  if (!listed.includes(value)) return value;
  const prefix = kind === "channel" ? "commercial.ventes.channel" : "commercial.stocks.category";
  return translate(`${prefix}.${value}` as MessageKey);
}
