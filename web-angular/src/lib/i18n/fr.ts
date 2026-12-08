import { audit } from "./messages/audit";
import { mobileApi } from "./messages/mobile-api";
import { planStats } from "./messages/plan-stats";
import { common } from "./messages/common";
import { cooperatives } from "./messages/cooperatives";
import { cotisations } from "./messages/cotisations";
import { reunions } from "./messages/reunions";
import { rappels } from "./messages/rappels";
import { documents } from "./messages/documents";
import { errors } from "./messages/errors";
import { dashboard } from "./messages/dashboard";
import { producteurs } from "./messages/producteurs";
import { qualite } from "./messages/qualite";
import { demandes } from "./messages/demandes";
import { cooperative } from "./messages/cooperative";
import { admin } from "./messages/admin";
import { auth } from "./messages/auth";
import { registration } from "./messages/registration";
import { shell as shellMessages } from "./messages/shell";
import { organisations } from "./messages/organisations";
import { commercial } from "./messages/commercial";
import { finance } from "./messages/finance";
import { coopActivity } from "./messages/coop-activity";
import { agronomie } from "./messages/agronomie";
import { cartographie } from "./messages/cartographie";
import { imports } from "./messages/imports";
import { calendrier } from "./messages/calendrier";
import { guard } from "./messages/guard";
import { help } from "./messages/help";
import { transfert } from "./messages/transfert";
import { cni } from "./messages/cni";

/**
 * Dictionnaire français = référence (Module 1 Angular uniquement).
 * Packs M2–M5 (charges, stocks, ventes…) exclus du bundle web-angular.
 */
export const fr = {
  "locale.label": "Langue",
  "locale.fr": "Français",
  "locale.wo": "Wolof",
  "locale.switch": "Changer de langue",

  "shell.demoBanner.short": "Mode démonstration · données fictives",
  "shell.demoBanner.long":
    "Mode démonstration : données fictives, réinitialisées au rechargement de la page.",
  "shell.openMenu": "Ouvrir le menu",
  "shell.demoData": "Données de démonstration",
  "shell.search": "Rechercher",
  "shell.searchAria": "Recherche universelle",
  "shell.accountAria": "Compte",
  "shell.demoProfile": "Profil de démo",
  "shell.logout": "Se déconnecter",
  "shell.logout.loading": "Déconnexion en cours…",
  "shell.palette.hint": "Recherchez une page, un producteur ou une organisation.",
  "shell.scope.consolidated": "Vue consolidée",
  "shell.soon": "À venir",

  "modules.title": "Les cinq modules",
  "modules.intro":
    "Chaque module couvre une action de la coopérative. Les modules à venir ne sont pas encore ouverts.",
  "modules.state.available": "Disponible",
  "modules.state.soon": "À venir",
  "modules.noScreen": "Aucun écran de ce module n'est ouvert à votre rôle.",
  "modules.administratif.name": "Administratif",
  "modules.administratif.action": "Gérer",
  "modules.administratif.purpose":
    "Les personnes et la coopérative : membres, adhésions, producteurs, organisations et GIE.",
  "modules.commercial.name": "Gestion commerciale",
  "modules.commercial.action": "Échanger",
  "modules.commercial.purpose": "Stocks, ventes, crédits et trésorerie de la coopérative.",
  "modules.exploitation.name": "Compte d'exploitation",
  "modules.exploitation.action": "Mesurer",
  "modules.exploitation.purpose":
    "La rentabilité : charges, revenus, marges et exploitations en difficulté.",
  "modules.agronomique.name": "Gestion agronomique",
  "modules.agronomique.action": "Conduire",
  "modules.agronomique.purpose":
    "Les cultures : plans d'exploitation, campagnes, calendriers et écarts entre prévu et réel.",
  "modules.sig.name": "Cartographie (SIG)",
  "modules.sig.action": "Localiser",
  "modules.sig.purpose": "Le foncier : parcelles, superficies, carte et anomalies spatiales.",

  "common.count.un": "{count} élément",
  "common.count.autre": "{count} éléments",

  ...audit,
  ...mobileApi,
  ...planStats,
  ...common,
  ...cooperatives,
  ...cotisations,
  ...reunions,
  ...rappels,
  ...documents,
  ...errors,
  ...dashboard,
  ...producteurs,
  ...qualite,
  ...demandes,
  ...cooperative,
  ...admin,
  ...auth,
  ...registration,
  ...shellMessages,
  ...organisations,
  ...commercial,
  ...finance,
  ...coopActivity,
  ...agronomie,
  ...cartographie,
  ...imports,
  ...calendrier,
  ...guard,
  ...help,
  ...transfert,
  ...cni,
} as const;

export type MessageKey = keyof typeof fr;
export type Messages = { [K in MessageKey]: string };
