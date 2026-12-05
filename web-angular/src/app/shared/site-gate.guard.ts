import { isPlatformBrowser } from "@angular/common";
import { PLATFORM_ID, inject } from "@angular/core";
import { type CanActivateFn, Router } from "@angular/router";

import { isApiMode } from "@/lib/api/config";
import { fetchPublicSettings } from "@/lib/api/settings";
import { SITE_GATE_PAGE, applySiteGate, isOpenPath, isUnlockedForSession } from "@/lib/site-gate";

const REFRESH_MS = 30_000;
const TIMEOUT_MS = 4_000;
let readAt = 0;

/** Lit le réglage du super administrateur ; sans réponse, le réglage en cours est conservé. */
async function refreshSiteGate(): Promise<void> {
  if (!isApiMode() || Date.now() - readAt < REFRESH_MS) return;
  try {
    const settings = await Promise.race([
      fetchPublicSettings(),
      new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error("délai dépassé")), TIMEOUT_MS)),
    ]);
    applySiteGate(settings.siteGate);
    readAt = Date.now();
  } catch {
    // Serveur injoignable : on garde la valeur connue.
  }
}

/**
 * Renvoie vers l'écran « site en construction » tant que le code d'accès n'a pas été saisi dans ce navigateur.
 * Côté serveur (pré-rendu), la page passe : le contrôle se fait dans le navigateur.
 */
export const siteGateGuard: CanActivateFn = async (_route, state) => {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return true;
  if (isOpenPath(state.url)) return true;
  const router = inject(Router);
  await refreshSiteGate();
  if (isUnlockedForSession()) return true;
  return router.createUrlTree([SITE_GATE_PAGE], { queryParams: { redirect: state.url } });
};
