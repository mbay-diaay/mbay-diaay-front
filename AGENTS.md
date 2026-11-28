# AGENTS.md — Mbay Diaay (Module 1)

## Projet
Mbay Diaay Module 1 administratif SCOOP (Zone des Niayes, client CRADESC). Données fictives en mémoire (réinitialisées au rechargement), pas de backend ici (API Nest dans le dépôt frère `mbay-diaay-api`). Modules M2–M5 hors menu. Textes UI, commentaires, docs et commits en français ; format de commit `type(périmètre): sujet` (impératif présent).

## Une app, un dépôt
- `web-angular/` (Analog.js = Angular 22 + Vite + Nitro) : app **production** (site statique). Tout le code applicatif est ici.
- La racine ne porte que Playwright (`e2e/`), les scripts (`scripts/`), la documentation et les données. Commandes de l'app : `cd web-angular`. Dépendances séparées : CI utilise `pnpm install --ignore-workspace`.

## Commandes
Node **22.x** uniquement (jamais de plage ouverte), pnpm ≥ 11 (jamais `npm`/`bun install`).

Angular (depuis `web-angular/`, dépendances séparées : `pnpm install --ignore-workspace`) :
- `pnpm dev` — vite (port 4200)
- `pnpm typecheck` — `tsc --noEmit -p tsconfig.app.json` (ne valide pas les templates Angular)
- `pnpm test` — `vitest run` (specs sous `src/`, ex. `src/app/app.spec.ts`, `src/lib/**/*.spec.ts`)
- `pnpm build` — `vite build` (site statique dans `dist/client`) ; seul moyen de compiler les templates
- `pnpm check:host` — garde-fou site statique / `.env.production`
- `pnpm ci` — `check:host` + `typecheck` + `build`
- Pas de config ESLint/Prettier dans `web-angular/`

E2E Playwright (depuis la racine, démarre `web-angular` sur le port 4173) :
- `pnpm e2e:install` — une fois
- `pnpm e2e` — projets « bureau » et « mobile » (fichiers `mobile*.spec.ts`)
- `pnpm e2e e2e/auth.spec.ts` — un fichier ; ajouter `-g "<titre>"` pour un test
- `E2E_BASE_URL=http://localhost:4173 pnpm e2e` — cibler un serveur déjà lancé
- Piège hydration Angular : après `waitForSelector`, attendre un court instant avant de cliquer (listeners pas encore attachés).

Couverture FR/WO (depuis la racine) : `pnpm i18n:coverage`.

## Architecture & conventions
- Logique métier, store, permissions, mocks, i18n et `styles.css` : `web-angular/src/lib/` et `web-angular/src/styles.css`.
- Store central `web-angular/src/lib/store.ts` (état + `actions.*` + assemblage des données mock), indépendant du framework. `shared/store.service.ts` l'expose en signal (`state`, `actions`, `can()`). Données fictives : `web-angular/src/lib/mock/` et `data/fixtures/mbay_fixture_complet.json` (2,3 Mo).
- Routage Analog par fichiers : page = `web-angular/src/app/pages/<route>.page.ts` (`cooperatives.[id].page.ts` = route paramétrée ; `.` = séparateur de segment). Transverses dans `app/shared/`, kit UI dans `app/shared/ui/`.
- Permissions : toujours via `web-angular/src/lib/permissions.ts` / `can()` du store ; jamais de contrôle de rôle codé en dur dans un composant. Le périmètre SCOOP (`scope.ts`) s'applique partout ; CNI et actions sensibles = permission + audit.
- i18n FR/WO : tout texte visible passe par `web-angular/src/lib/i18n/` (messages par module dans `messages/`, `fr.ts`/`wo.ts`) ; le wolof n'est **jamais** traduit automatiquement. Angular : `LocaleService`.
- Design tokens : couleurs/tailles/polices uniquement via les variables CSS primitive→semantic→component de `styles.css` (miroir de `docs/prd/design-tokens.json`) ; pour une nouvelle charte, ne changer que le bloc primitive. Pas de couleurs hors tokens (graphiques : `--chart-1`/`--chart-2`). Marron CRADESC `#4E3228` non négociable.
- Leaflet : chargé côté client seulement, après montage (`plot-map.component.ts`, `sig-map.component.ts`).

## Hébergement / pièges de déploiement
- Le front Angular est un **site statique** (`analog({ ssr: false })`, sortie `dist/client`), voir `docs/DEPLOY_FRONT.md`. Ne pas rétablir le rendu serveur sans mettre à jour ce guide et `pnpm check:host` dans le même commit.
- Hébergement : Build Path `web-angular/`, Node 22.x, dossier publié `dist/client`, mode SPA activé.
- `VITE_DEMO_MODE` (`true|false`) doit être commitée dans `.env.production` (`web-angular/.env.production` ; lue par Vite et par `pnpm check:host`) ; les variables `VITE_*` sont lues à la construction. Site en construction : `VITE_SITE_GATE` (défaut `true`) et `VITE_SITE_ACCESS_CODE` (défaut `CRADESC-NIAYES`) — voir `docs/DEPLOY_FRONT.md`.
- CSP en **Report-Only**, posée sur le routeur du serveur (voir `docs/DEPLOY_FRONT.md`) ; tuiles Esri autorisées, pas d'OSM.org.

## Workflow
- `pnpm ci` (dans `web-angular/`) doit passer avant chaque commit ; un commit par intention ; branches `type/sujet`.
- Mettre à jour `docs/ETAT_DU_PROJET.md` dans chaque lot livré. Règles détaillées : `docs/DEVELOPPEMENT.md`.
- Fichiers sensibles (CODEOWNERS, relecture `@MohaPeth`) : `/web-angular/src/lib/auth/`, `/web-angular/src/lib/permissions.ts`, `/web-angular/src/lib/scope.ts`, `/.github/`, `/package.json`, `/pnpm-lock.yaml`.
- Aucune donnée réelle ni secret ; documents client confidentiels dans `docs/cadrage/` ; `data/revue-doublons/` ignoré par git.
