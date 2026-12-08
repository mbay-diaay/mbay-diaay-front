import { Component, inject, input } from "@angular/core";

import { LocaleService } from "../locale.service";

/** Indicateur de chargement : roue animée et message, annoncé aux lecteurs d'écran. */
@Component({
  selector: "ui-loading",
  styles: `
    .wheel {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      border: 3px solid var(--v2-sauge);
      border-top-color: var(--v2-vert-pousse);
      animation: ui-loading-spin 0.8s linear infinite;
    }
    @keyframes ui-loading-spin {
      to {
        transform: rotate(360deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .wheel {
        animation-duration: 2.4s;
      }
    }
  `,
  template: `
    <div class="flex flex-col items-center justify-center gap-3 px-4 py-10 text-center" role="status" aria-live="polite">
      <span class="wheel" aria-hidden="true"></span>
      <p class="sub">{{ label() || t()("shell.loading") }}</p>
    </div>
  `,
})
export class UiLoadingComponent {
  protected readonly t = inject(LocaleService).t;
  /** Message à afficher ; par défaut « Chargement en cours ». */
  readonly label = input("");
}
