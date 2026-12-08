import { Component, inject, input } from "@angular/core";

import { LocaleService } from "../locale.service";

/**
 * Badge de téléchargement Play Store / App Store (fond encre, logo officiel en SVG intégré, rien chargé du dehors).
 * Exception assumée aux jetons de couleur : les couleurs du logo Google Play sont celles de la marque, imposées
 * par sa charte ; tout le reste du badge passe par les jetons `--v2-*`.
 *
 * `<ui-store-badge store="play" [href]="lien" />`
 */
@Component({
  selector: "ui-store-badge",
  host: { class: "inline-flex" },
  styles: `
    a {
      display: inline-flex;
      height: 48px;
      align-items: center;
      gap: 10px;
      border-radius: 12px;
      background: var(--v2-encre);
      padding: 0 16px 0 12px;
      color: var(--v2-blanc);
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    a:hover {
      transform: translateY(-1px);
      box-shadow: var(--v2-ombre-flottant);
    }
    a:focus-visible {
      outline: 2px solid var(--v2-foret);
      outline-offset: 2px;
    }
    .small {
      font-size: 10px;
      font-weight: 600;
      line-height: 1;
      letter-spacing: 0.02em;
    }
    .big {
      font-size: 17px;
      font-weight: 700;
      line-height: 1.1;
      letter-spacing: -0.01em;
    }
    @media (prefers-reduced-motion: reduce) {
      a {
        transition: none;
      }
    }
  `,
  template: `
    <a [href]="href()" target="_blank" rel="noopener noreferrer" [attr.aria-label]="t()(store() === 'play' ? 'store.play.aria' : 'store.apple.aria')">
      @if (store() === "play") {
        <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3.6 1.8 13.3 11.95 3.6 22.1c-.32-.2-.5-.6-.5-1.1V2.9c0-.5.18-.9.5-1.1Z" fill="#4285F4" />
          <path d="M3.6 1.8c.3-.2.75-.2 1.25.08L16.6 8.6l-3.3 3.35Z" fill="#34A853" />
          <path d="M3.6 22.1 13.3 11.95l3.3 3.35-11.75 6.72c-.5.28-.95.28-1.25.08Z" fill="#EA4335" />
          <path d="m16.6 8.6 3.6 2.06c.95.54.95 1.42 0 1.96l-3.6 2.68-3.3-3.35Z" fill="#FBBC04" />
        </svg>
        <span class="flex flex-col items-start">
          <span class="small">{{ t()("store.play.small") }}</span>
          <span class="big">Google Play</span>
        </span>
      } @else {
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
          <path
            d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
          />
        </svg>
        <span class="flex flex-col items-start">
          <span class="small">{{ t()("store.apple.small") }}</span>
          <span class="big">App Store</span>
        </span>
      }
    </a>
  `,
})
export class UiStoreBadgeComponent {
  readonly store = input.required<"play" | "apple">();
  readonly href = input.required<string>();
  protected readonly t = inject(LocaleService).t;
}
