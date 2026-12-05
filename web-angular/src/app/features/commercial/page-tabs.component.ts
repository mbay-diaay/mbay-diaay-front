import { Component, input, output } from "@angular/core";

export type PageTab = { value: string; label: string };

/** Onglets d'une page du module Commercial (même allure que ceux de la page Imports). */
@Component({
  selector: "app-page-tabs",
  host: { class: "block" },
  styles: `
    .tabs {
      display: flex;
      gap: 6px;
      overflow-x: auto;
      scrollbar-width: none;
      border-radius: 18px;
      background: var(--v2-blanc);
      border: 1.5px solid var(--v2-gris-trait);
      box-shadow: 0 2px 10px color-mix(in oklab, var(--v2-foret) 8%, transparent);
      padding: 6px;
    }
    .tabs::-webkit-scrollbar {
      display: none;
    }
    .tab {
      flex: 1 0 auto;
      white-space: nowrap;
      border: none;
      border-radius: 13px;
      background: transparent;
      padding: 12px 18px;
      font-size: 14px;
      font-weight: 700;
      color: var(--v2-ardoise);
      cursor: pointer;
    }
    .tab:hover {
      background: var(--v2-sauge);
      color: var(--v2-foret);
    }
    .tab.on {
      background: var(--v2-foret);
      color: var(--v2-citron);
    }
    .tab:focus-visible {
      outline: 2px solid var(--v2-foret);
      outline-offset: 2px;
    }
  `,
  template: `
    <nav class="tabs" role="tablist" [attr.aria-label]="label()">
      @for (tab of tabs(); track tab.value) {
        <button type="button" role="tab" class="tab" [class.on]="tab.value === value()" [attr.aria-selected]="tab.value === value()" (click)="valueChange.emit(tab.value)">
          {{ tab.label }}
        </button>
      }
    </nav>
  `,
})
export class PageTabsComponent {
  readonly label = input.required<string>();
  readonly tabs = input.required<PageTab[]>();
  readonly value = input.required<string>();
  readonly valueChange = output<string>();
}
