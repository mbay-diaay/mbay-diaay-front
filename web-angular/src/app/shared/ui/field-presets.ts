import type { MessageKey } from "@/lib/i18n";

import type { IconName } from "./icon.component";

/**
 * Champs types de l'application : un seul endroit pour l'exemple affiché (placeholder), l'icône,
 * le clavier mobile, l'autocomplétion et la longueur maximale.
 *
 * `<ui-text-field preset="phone" [label]="…" … />` — toute valeur passée explicitement au champ reste prioritaire.
 * Ajouter un type ici le rend disponible dans tous les formulaires.
 */
export type FieldPreset =
  | "firstName"
  | "lastName"
  | "age"
  | "phone"
  | "phoneSn"
  | "cni"
  | "village"
  | "commune"
  | "region"
  | "email"
  | "amount"
  | "note"
  | "scoopName"
  | "scoopCode"
  | "period"
  | "meetingTitle"
  | "place"
  | "agendaItem";

/**
 * Mise en forme appliquée à chaque frappe : le champ ne laisse passer que des caractères valides.
 * - `phoneSn` : numéro sénégalais « 77 123 45 67 » (espaces automatiques, indicatif 221 toléré) ;
 * - `digits` : chiffres seulement (âge, CNI, montants en FCFA, codes) ;
 * - `decimal` : chiffres et un seul séparateur décimal (la virgule devient un point).
 */
export type FieldMask = "phoneSn" | "digits" | "decimal";

export interface FieldPresetDef {
  placeholder: MessageKey;
  icon?: IconName;
  type?: "text" | "email" | "tel" | "number" | "datetime-local";
  inputmode?: "text" | "numeric" | "tel" | "email";
  autocomplete?: string;
  maxlength?: number;
  /** Mise en forme automatique pendant la saisie. */
  mask?: FieldMask;
}

export const FIELD_PRESETS: Record<FieldPreset, FieldPresetDef> = {
  firstName: { placeholder: "ui.field.ph.firstName", icon: "person", autocomplete: "given-name", maxlength: 60 },
  lastName: { placeholder: "ui.field.ph.lastName", autocomplete: "family-name", maxlength: 60 },
  age: { placeholder: "ui.field.ph.age", icon: "calendar_today", inputmode: "numeric", maxlength: 3, mask: "digits" },
  /** Tout téléphone de l'application est sénégalais : « phone » et « phoneSn » sont le même champ. */
  phone: { placeholder: "ui.field.ph.phone", icon: "call", type: "tel", inputmode: "numeric", autocomplete: "tel-national", maxlength: 12, mask: "phoneSn" },
  phoneSn: { placeholder: "ui.field.ph.phone", icon: "call", type: "tel", inputmode: "numeric", autocomplete: "tel-national", maxlength: 12, mask: "phoneSn" },
  cni: { placeholder: "ui.field.ph.cni", icon: "badge", inputmode: "numeric", autocomplete: "off", maxlength: 13, mask: "digits" },
  village: { placeholder: "ui.field.ph.village", icon: "location_on", maxlength: 80 },
  commune: { placeholder: "ui.field.ph.commune", icon: "location_on", maxlength: 80 },
  region: { placeholder: "ui.field.ph.region", icon: "landscape", maxlength: 80 },
  email: { placeholder: "ui.field.ph.email", icon: "mail", type: "email", inputmode: "email", autocomplete: "email", maxlength: 120 },
  amount: { placeholder: "ui.field.ph.amount", icon: "payments", inputmode: "numeric", maxlength: 12, mask: "digits" },
  note: { placeholder: "ui.field.ph.note", icon: "edit", maxlength: 200 },
  scoopName: { placeholder: "ui.field.ph.scoopName", icon: "apartment", maxlength: 120 },
  scoopCode: { placeholder: "ui.field.ph.scoopCode", maxlength: 5 },
  period: { placeholder: "ui.field.ph.period", icon: "calendar_today", inputmode: "numeric", maxlength: 7 },
  meetingTitle: { placeholder: "ui.field.ph.meetingTitle", icon: "event", maxlength: 120 },
  place: { placeholder: "ui.field.ph.place", icon: "location_on", maxlength: 120 },
  agendaItem: { placeholder: "ui.field.ph.agendaItem", maxlength: 160 },
};
