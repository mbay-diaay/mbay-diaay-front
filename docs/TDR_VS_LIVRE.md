# TDR vs livré — Mbay Diaay (web, mobile, API)

| | |
|---|---|
| **Date** | 13 décembre 2026 |
| **Source TDR** | *Termes de référence — Plateforme numérique des producteurs de la Zone des Niayes* (CRADESC) |
| **Périmètre** | Front web Analog (`web-angular/`), app mobile Flutter (`mbay-diaay/mobile-app`), API Nest (`api.mbaydiaay.com`) |
| **Lecture** | Statuts : **Fait** · **Partiel** · **Absent** · **Hors TDR** |
| **Public** | Point de situation pour Clément / Aldrich / direction — honnête sur la bêta L3–L4, pas une version finale contractuelle |

---

## 1. Résumé exécutif

La plateforme **Mbay Diaay** demandée par le TDR existe en **bêta opérationnelle (livrables L3–L4)** : architecture modulaire web + mobile + API, base producteurs/parcelles, modules métier M1–M5 ouverts côté interface, SIG cartographique, guides intégrés. Ce n’est **pas** encore la « version finale + formation utilisateurs + rapport de mission » du TDR.

**Ce qui tient le mieux**

- **Web M1 (administratif)** : coopératives, producteurs, organisations/GIE, dossiers, réunions/PV, documents, techniciens, RBAC, qualité des données, import — le plus mature et le plus branché API.
- **Mobile technicien** : auth téléphone + code 5 chiffres / mot de passe, PIN sécurisé, annuaire, relevé GPS réel, cultures locales, offline Drift/outbox, corrections.
- **API production** : santé OK (`GET /v1/health`), auth technicien/producteur, lecture producteurs/parcelles, admin M1, clients web prêts pour commercial / exploitation / agro / SIG.

**Ce qui reste partiel**

- **M2–M5** : écrans web riches (souvent > 400–1 000 lignes) + clients API ; en mode API beaucoup d’écrans affichent encore un **état vide** tant que les données métier / seed / écritures ne sont pas consolidées. Cotisations web **masquées** du menu (pas encore reliées proprement au serveur).
- **Mobile** : création fiches / écriture parcelles-cultures / commerce encore trop **local ou outbox** ; carte onglet encore limitée ; sync write complète absente.
- **SIG analytique** : page analyse spatiale branchée (cultures / densité / comparaison campagnes) mais dépendante des données serveur ; analyses avancées du TDR pas « fermées ».

**Verdict** : au-delà d’un prototype maquette — **plateforme réelle déployée** — mais encore en **bêta métier** sur le cœur commercial / exploitation / agro et sur la boucle terrain → serveur.

---

## 2. Couverture par module TDR

Légende surface : **Web** = `web-angular/` · **Mobile** = app Flutter · **API** = contrat consommé / prod.

### 2.1 Gestion administrative (M1)

| Exigence TDR | Web | Mobile | API | Commentaire |
|---|---|---|---|---|
| Base de données des adhérents / producteurs | **Fait** | **Partiel** | **Fait** (lecture + PATCH) | Annuaire web paginé, fiches, dossiers guidés ; mobile : lecture API + cache, création encore locale/outbox |
| Enregistrement des OP / SCOOP / GIE | **Fait** | **Partiel** | **Fait** | Coopératives, organisations, périmètre SCOOP ; mobile consomme orgs en lecture |
| Gestion des réunions et assemblées | **Fait** | **Absent** | **Partiel / Fait** | Réunions, calendrier, PV, pointage, décisions & rappels (web) ; pas d’équivalent terrain mobile |
| Documents administratifs | **Fait** | **Absent** | **Partiel / Fait** | Bibliothèque par type, versions, sensible ; guide intégré |
| Cotisations / vie coopérative | **Partiel** | **Absent** | **Partiel** | UI cotisations + paiement démo existantes, entrée menu **hidden** (non branchée API en prod menu) |
| Techniciens / activation terrain | **Fait** | **Fait** | **Fait** | Invitation, code 5 chiffres, sync statut Actif, auth activate / sign-in |
| Rôles & permissions | **Fait** | **Partiel** | **Fait** | Matrice éditable, sous-rôles coop, super-admin ; mobile : rôles tech/producteur, droits UI incomplets depuis `/me` |

**Synthèse M1** : **Fait (web + API)** · **Partiel (mobile hors auth/annuaire)**.

### 2.2 Gestion commerciale (M2)

| Exigence TDR | Web | Mobile | API | Commentaire |
|---|---|---|---|---|
| Stocks et intrants | **Partiel** | **Absent** | **Partiel** | Page stocks (~840 lignes), lots, mouvements, résumés ; mode API → empty state si pas de data |
| Financements / crédits / remboursements | **Partiel** | **Absent** | **Partiel** | Crédits, échéancier, trésorerie, remboursements (UI + client `/commercial/*`) |
| Ventes et transactions | **Partiel** | **Partiel** | **Partiel** | Ventes web ; mobile : écrans vente/charge rapides, persistance locale |
| Marchés et prix agricoles | **Partiel** | **Absent** | **Partiel** | Page prix + alertes commerciales ; client `market.ts` |

**Synthèse M2** : **Partiel partout** — produit visible, chaînes métier / seed / usage réel pas fermés.

### 2.3 Compte d’exploitation (M3)

| Exigence TDR | Web | Mobile | API | Commentaire |
|---|---|---|---|---|
| Charges de production | **Partiel** | **Partiel** | **Partiel** | Page charges + écriture si droit ; mobile saisie locale |
| Revenus / comptes d’exploitation | **Partiel** | **Partiel** | **Partiel** | Exploitation, synthèses, évolution ; mobile finances producteur (shell) |
| Suivi socio-économique / rapports éco | **Partiel** | **Absent** | **Partiel** | Normes Niayes, rapports producteur PDF/CSV côté client API ; catalogue rapports web |
| Génération de rapports économiques | **Partiel** | **Absent** | **Partiel** | Rapports CSV/Excel générables ; PDF charte bailleur encore incomplet |

**Synthèse M3** : **Partiel**.

### 2.4 Gestion agronomique (M4)

| Exigence TDR | Web | Mobile | API | Commentaire |
|---|---|---|---|---|
| Planification des campagnes | **Partiel** | **Partiel** | **Partiel** | Campagnes, plans d’exploitation |
| Calendriers culturaux | **Partiel** | **Partiel** | **Partiel** | Calendriers web ; mobile calendrier cultural (écrans dédiés) |
| Prévision / suivi de production | **Partiel** | **Partiel** | **Partiel** | Production, suivi des cultures ; cultures mobile locales |
| Itinéraire cultural / techniques | **Partiel** | **Partiel** | **Partiel** | Opérations de culture (store/API agro) ; saisie terrain mobile |

**Synthèse M4** : **Partiel** — UI + parcours mobile cultures/GPS ; persistance serveur cultures/parcelles encore le goulot.

### 2.5 Système d’information géographique (M5)

| Exigence TDR | Web | Mobile | API | Commentaire |
|---|---|---|---|---|
| Géoréférencement des parcelles | **Fait / Partiel** | **Fait** (local) | **Partiel** | Relevé GPS sphérique mobile ; plots API surtout **lecture** ; write serveur incomplet |
| Visualisation cartes interactives | **Fait** | **Partiel** | **Fait / Partiel** | Carte web Mapbox/Leaflet (~1 100 lignes), export GeoJSON/PDF ; carte mobile encore limitée / mock fond |
| Analyse spatiale des cultures | **Partiel** | **Absent** | **Partiel** | Page analyse spatiale (cultures, densité, comparaison campagnes) branchée `/sig/analysis/*` |
| Suivi superficies / anomalies | **Fait / Partiel** | **Partiel** | **Partiel** | Chevauchements, validation géométrie, alertes qualité géo |

**Synthèse M5** : **Partiel → Fait sur la carte web** ; **boucle terrain→serveur** et analyses riches encore ouvertes.

### 2.6 Objectifs transverses du TDR

| Objectif | Statut | Preuve |
|---|---|---|
| Architecture fonctionnelle & technique | **Fait** | Page `/architecture`, docs (`DEVELOPPEMENT`, `ETAT_DU_PROJET`, OpenAPI) |
| App mobile **et** web | **Fait** | Web Analog prod ; mobile Flutter dual-rôle |
| Base centralisée sécurisée | **Partiel → Fait** | API + Postgres prod ; auth JWT, RBAC, audit ; secrets hors dépôt |
| SIG parcelles | **Partiel** | Voir M5 |
| Suivi technico-économique | **Partiel** | M3–M4 UI + mobile partiel |
| Gestion interne OP / commercialisation | **Partiel** | M1 fort ; M2 partiel |

---

## 3. Livrables contractuels (section V du TDR)

| # | Livrable TDR | Statut | Où / remarque |
|---|---|---|---|
| 1 | Rapport de démarrage | **Partiel / hors dépôt** | Documents de cadrage dans `docs/cadrage/` ; rapport formel de démarrage à confirmer côté mission |
| 2 | Document d’architecture technique et fonctionnelle | **Fait** | `/architecture`, `docs/DEVELOPPEMENT.md`, note de cadrage, OpenAPI |
| 3 | Prototype ou maquette | **Fait** | Maquettes validées ; web + mobile alignés charte (forêt / citron / crème) |
| 4 | Version bêta de l’application | **Fait** | Web prod + API + mobile `main` — **c’est l’état actuel (L3–L4)** |
| 5 | Version finale | **Absent** | Pas de gel store + formation + clôture métier M2–M5 |
| 6 | Base de données producteurs et parcelles | **Partiel → Fait** | BDD prod peuplée / import ; écritures terrain et consolidation parcellaire encore partielles |
| 7 | Manuel d’utilisation | **Partiel** | Guide in-app web (`/dashboard/guide`), FAQ, docs auth ; manuel PDF formel + admin dédié incomplets |
| 8 | Rapport final de mission | **Absent** | À produire en clôture (recommandations d’évolution) |

**Phases TDR (I–IV)** : conception **faite** · développement **majoritairement fait (bêta)** · tests utilisateurs **en cours / à intensifier (mi–fin déc.)** · déploiement **partiel** (web/API live ; store mobile pas soumis) · formation **à venir**.

---

## 4. Fonctionnalités hors TDR (maximum honnête)

Le TDR ne demandait pas explicitement ce qui suit — déjà livré ou avancé :

1. **App mobile dual-rôle** technicien + producteur (une seule app, `role_gate`) — au-delà du « mobile et/ou web ».
2. **Offline-first** Drift + outbox + cache annuaire + connectivité réelle (`docs/OFFLINE_SYNC.md`).
3. **Bilingue français / wolof** (web `i18n` + mobile GetX Translations ; relecture locuteur encore ouverte).
4. **Qualité des données** : doublons (fusion réversible), alertes, demandes de correction, journal d’audit — argument fort sur les ~milliers de fiches.
5. **RBAC riche** : super-admin, sous-rôles coopératifs, matrice éditable, périmètre SCOOP strict.
6. **Dossiers producteurs guidés** (création via dossiers / workflow plutôt que simple CRUD) + import multi-feuilles à blanc.
7. **Auth terrain réaliste** : téléphone + code 5 chiffres, PIN en secure storage, devices, refresh tokens — pas seulement e-mail OTP.
8. **Design system** soigné (web V2 + mobile maquette v2), placeholders logo, pagination serveur alignée.
9. **Cotisations + lien de paiement** (parcours démo web, agrégateur réel à brancher).
10. **Pages guide / architecture / confidentialité**, feature switches plateforme, rideau « site en construction », CI analyze mobile stricte.
11. **Seeds / comptes démo / pack de recette** pour formations et tests CRADESC.
12. **Espace producteur** densifié (finances, parcelles, campagnes) en attendant le store producteur.

---

## 5. Écarts critiques restants (priorisés)

1. **Version finale TDR** : gel fonctionnel, stores (Android/iOS), message clair sur ce qui sync réellement.
2. **Boucle écriture terrain → API** : `POST` producteurs, write plots/crops, flush outbox fiable (plus de « faux succès »).
3. **M2–M5 en données réelles** : peupler / valider stocks, crédits, ventes, charges, campagnes ; retirer les empty states « vitrine ».
4. **Cotisations** : réactiver au menu une fois API et paiements (Wave / OM) stabilisés — ou documenter l’exclusion.
5. **SIG** : export / analyses spatiales utiles aux OP ; carte mobile réelle ; write géométries serveur.
6. **Manuels formels** (utilisation + administration) + **formation** gestionnaires CRADESC / SCOOP (calendrier ~15–29 déc. / janvier).
7. **Rapport final de mission** avec recommandations d’évolution.
8. **App Review / compte technicien déjà activé** + masquage seeds en release.
9. **SMS** second canal (TDR / PRD parlaient SMS ; e-mail OTP en place sur web).
10. **Clone API local** parfois en retard sur la prod (squelettes M2–M5 historiques) — la **référence** reste OpenAPI / prod déployée, pas uniquement le clone Git daté.

---

## 6. Références techniques (date / SHA)

| Dépôt | Remote utile | SHA / ref au 13 déc. 2026 | Notes |
|---|---|---|---|
| **Web + docs** | [`mbay-diaay/mbay-diaay`](https://github.com/mbay-diaay/mbay-diaay) | `origin/main` **`9bc10b7`** (13 déc. 2026) — ce fichier sur branche `docs/tdr-vs-livre` | Front Analog `web-angular/` = production |
| **Mobile** | [`mbay-diaay/mobile-app`](https://github.com/mbay-diaay/mobile-app) | **`2da8013`** (13 déc. 2026) | Flutter technicien + producteur |
| **API** | [`mbay-diaay/mbay-diaay-api`](https://github.com/mbay-diaay/mbay-diaay-api) · prod `https://api.mbaydiaay.com/v1` | Clone local **`7710d7f`** (souvent en retard) · **prod health OK** le 13 déc. 2026 | Clients web (`lib/api/commercial.ts`, `sig.ts`, `exploitation.ts`, …) décrivent le contrat attendu |
| **Docs internes utiles** | même monorepo docs | `docs/ETAT_DU_PROJET.md`, `docs/VALEUR_LIVREE.md` · mobile `docs/ETAT_PROJET.md`, `OFFLINE_SYNC.md`, `PHASE2.md` | Ne remplacent pas ce comparatif TDR |

**Calendrier Phase 2 (contexte équipe)** : build ~20 nov. → 21 déc. ; tests / formation admin CRADESC ~15–29 déc. ; réunion ~29 déc.–11 jan. ; formations SCOOP en janvier — cohérent avec une **bêta L3–L4**, pas une clôture TDR.

---

## 7. Phrase courte pour un comité

> « Face au TDR CRADESC, Mbay Diaay est une **bêta déployée** (web + mobile + API) : le **module administratif et la cartographie web** sont les plus solides ; le **commercial, l’exploitation et l’agronomie** sont ouverts en interface mais pas encore en chaînes métier fermées ; le **terrain** authentifie et relève déjà, mais la **sync d’écriture** et la **version finale + formation + rapport** restent à livrer. »

---

*Document généré pour partage GitHub — aucun secret, aucun identifiant de production.*
