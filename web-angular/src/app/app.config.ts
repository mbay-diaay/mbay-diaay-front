import { ApplicationConfig, provideBrowserGlobalErrorListeners } from "@angular/core";
import { provideRouter, withNavigationErrorHandler } from "@angular/router";

import { routes } from "./app.routes";
import { isStaleBuildError } from "./shared/stale-build";

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      // Page ouverte avant une mise en ligne : ses fichiers n'existent plus, on recharge à la bonne adresse.
      withNavigationErrorHandler(({ error, url }) => {
        if (isStaleBuildError(error)) window.location.assign(url);
      }),
    ),
  ],
};
