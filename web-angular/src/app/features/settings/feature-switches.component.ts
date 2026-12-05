import { Component, computed, inject, signal } from "@angular/core";

import { isApiMode } from "@/lib/api/config";
import { fetchFeatureSettings, updateFeatureSettings, type FeatureKey, type FeatureSettings } from "@/lib/api/settings";
import { fmtDateTime } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { SITE_GATE_ENABLED, applySiteGate } from "@/lib/site-gate";
import { LocaleService } from "@shared/locale.service";
import { IconComponent, SnackbarService, V2_PAGE_STYLES } from "@shared/ui";

type Switch = { key: FeatureKey; label: MessageKey; hint: MessageKey; needsMail?: boolean; danger?: boolean };

const GROUPS: { title: MessageKey; switches: Switch[] }[] = [
  {
    title: "settings.features.group.mail",
    switches: [
      { key: "mailMeetings", label: "settings.features.mailMeetings", hint: "settings.features.mailMeetings.hint", needsMail: true },
      { key: "mailCoopRequests", label: "settings.features.mailCoopRequests", hint: "settings.features.mailCoopRequests.hint", needsMail: true },
      { key: "mailAlertsDaily", label: "settings.features.mailAlertsDaily", hint: "settings.features.mailAlertsDaily.hint", needsMail: true },
    ],
  },
  {
    title: "settings.features.group.alerts",
    switches: [
      { key: "alertsStock", label: "settings.features.alertsStock", hint: "settings.features.alertsStock.hint" },
      { key: "alertsCredit", label: "settings.features.alertsCredit", hint: "settings.features.alertsCredit.hint" },
      { key: "alertsOperation", label: "settings.features.alertsOperation", hint: "settings.features.alertsOperation.hint" },
    ],
  },
  {
    title: "settings.features.group.access",
    switches: [
      { key: "siteGate", label: "settings.features.siteGate", hint: "settings.features.siteGate.hint" },
      { key: "testAccountsFixedCode", label: "settings.features.testCode", hint: "settings.features.testCode.hint", danger: true },
    ],
  },
];

/** Interrupteurs de la plateforme : chaque case s'applique dès qu'on la coche, et le changement est journalisé. */
@Component({
  selector: "app-feature-switches",
  imports: [IconComponent],
  host: { class: "block" },
  styles: [
    V2_PAGE_STYLES,
    `
      .row {
        display: flex;
        gap: 14px;
        align-items: flex-start;
        border-radius: 16px;
        border: 1.5px solid var(--v2-bord-carte);
        background: var(--v2-blanc);
        padding: 14px 16px;
        cursor: pointer;
      }
      .row input {
        width: 20px;
        height: 20px;
        margin-top: 2px;
        flex: none;
        accent-color: var(--v2-foret);
        cursor: pointer;
      }
      .group {
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--v2-ardoise);
      }
    `,
  ],
  template: `
    <section class="card p-5 sm:p-6">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="text-[20px] font-extrabold tracking-[-0.02em]">{{ t()("settings.features.title") }}</h2>
          <p class="sub mt-1 max-w-2xl">{{ t()("settings.features.description") }}</p>
        </div>
        @if (lastChange(); as change) {
          <p class="sub text-[13px]">{{ t()("settings.logo.lastChange", { date: change.date, by: change.by }) }}</p>
        }
      </div>

      @if (!apiMode) {
        <p class="notice mt-4"><ui-icon name="info" [size]="18" />{{ t()("settings.demo") }}</p>
      } @else if (settings(); as current) {
        @if (!current.mailConfigured) {
          <p class="notice mt-4"><ui-icon name="info" [size]="18" />{{ t()("settings.features.mailMissing") }}</p>
        }
        @for (group of groups; track group.title) {
          <p class="group mt-6">{{ t()(group.title) }}</p>
          <div class="mt-3 grid gap-3 lg:grid-cols-2">
            @for (item of group.switches; track item.key) {
              <label class="row">
                <input type="checkbox" [checked]="checked(item.key)" [disabled]="saving() !== null" (change)="toggle(item.key, $event)" />
                <span class="min-w-0">
                  <span class="block text-[15px] font-extrabold">{{ t()(item.label) }}</span>
                  <span class="sub mt-0.5 block">{{ t()(item.hint) }}</span>
                  @if (item.danger && checked(item.key)) {
                    <span class="badge mt-2" style="background: var(--v2-attente-bg); color: var(--v2-attente-fg)">{{
                      current.testAccountsFixedCodeUntil ? t()("settings.features.testCode.until", { date: until() }) : t()("settings.features.testCode.on")
                    }}</span>
                  }
                </span>
              </label>
            }
          </div>
        }
      } @else {
        <p class="sub mt-4">{{ t()(failed() ? "settings.features.loadError" : "settings.mail.loading") }}</p>
      }
    </section>
  `,
})
export class FeatureSwitchesComponent {
  protected readonly t = inject(LocaleService).t;
  private readonly snackbar = inject(SnackbarService);
  protected readonly apiMode = isApiMode();
  protected readonly groups = GROUPS;
  protected readonly settings = signal<FeatureSettings | null>(null);
  protected readonly saving = signal<FeatureKey | null>(null);
  protected readonly failed = signal(false);

  protected readonly lastChange = computed(() => {
    const value = this.settings();
    return value?.updatedAt ? { date: fmtDateTime(value.updatedAt), by: value.updatedBy ?? "" } : null;
  });
  protected readonly until = computed(() => {
    const value = this.settings()?.testAccountsFixedCodeUntil;
    return value ? fmtDateTime(value) : "";
  });

  constructor() {
    if (this.apiMode) void this.load();
  }

  protected checked(key: FeatureKey): boolean {
    const features = this.settings()?.features;
    if (!features) return false;
    return key === "siteGate" ? (features.siteGate ?? SITE_GATE_ENABLED) : features[key];
  }

  protected async toggle(key: FeatureKey, event: Event) {
    const input = event.target as HTMLInputElement;
    const wanted = input.checked;
    this.saving.set(key);
    try {
      const updated = await updateFeatureSettings({ [key]: wanted });
      this.settings.set(updated);
      applySiteGate(updated.features.siteGate);
      this.snackbar.success(this.t()("settings.features.saved"));
    } catch {
      input.checked = !wanted;
      this.snackbar.error(this.t()("settings.features.saveError"));
    } finally {
      this.saving.set(null);
    }
  }

  private async load() {
    try {
      this.settings.set(await fetchFeatureSettings());
    } catch {
      this.failed.set(true);
    }
  }
}
