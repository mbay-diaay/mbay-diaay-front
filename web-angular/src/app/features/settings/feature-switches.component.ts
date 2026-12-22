import { Component, computed, inject, signal } from "@angular/core";

import { isApiMode } from "@/lib/api/config";
import { fetchFeatureSettings, updateFeatureSettings, updateSessionSettings, type FeatureKey, type FeatureSettings, type SessionUnit } from "@/lib/api/settings";
import { fmtDateTime } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { SITE_GATE_ENABLED, applySiteGate } from "@/lib/site-gate";
import { LocaleService } from "@shared/locale.service";
import { IconComponent, SelectComponent, SnackbarService, TextFieldComponent, V2_PAGE_STYLES } from "@shared/ui";

type Switch = { key: FeatureKey; label: MessageKey; hint: MessageKey; needsMail?: boolean; danger?: MessageKey };

const GROUPS: { title: MessageKey; switches: Switch[] }[] = [
  {
    title: "settings.features.group.mail",
    switches: [
      { key: "mailMeetings", label: "settings.features.mailMeetings", hint: "settings.features.mailMeetings.hint", needsMail: true },
      { key: "mailCoopRequests", label: "settings.features.mailCoopRequests", hint: "settings.features.mailCoopRequests.hint", needsMail: true },
      { key: "mailAlertsDaily", label: "settings.features.mailAlertsDaily", hint: "settings.features.mailAlertsDaily.hint", needsMail: true },
      { key: "mailRemindersDaily", label: "settings.features.mailRemindersDaily", hint: "settings.features.mailRemindersDaily.hint", needsMail: true },
    ],
  },
  {
    title: "settings.features.group.alerts",
    switches: [
      { key: "alertsStock", label: "settings.features.alertsStock", hint: "settings.features.alertsStock.hint" },
      { key: "alertsCredit", label: "settings.features.alertsCredit", hint: "settings.features.alertsCredit.hint" },
      { key: "alertsOperation", label: "settings.features.alertsOperation", hint: "settings.features.alertsOperation.hint" },
      { key: "alertsWeather", label: "settings.features.alertsWeather", hint: "settings.features.alertsWeather.hint" },
    ],
  },
  {
    title: "settings.features.group.access",
    switches: [
      { key: "siteGate", label: "settings.features.siteGate", hint: "settings.features.siteGate.hint" },
      { key: "testAccountsFixedCode", label: "settings.features.testCode", hint: "settings.features.testCode.hint", danger: "settings.features.testCode.on" },
      { key: "apiDocs", label: "settings.features.apiDocs", hint: "settings.features.apiDocs.hint", danger: "settings.features.apiDocs.on" },
      { key: "selfRegistration", label: "settings.registration.title", hint: "settings.registration.text" },
      { key: "autoApproveTechnicianDossiers", label: "settings.autoApprove.title", hint: "settings.autoApprove.text" },
    ],
  },
];

/** Interrupteurs de la plateforme : chaque case s'applique dès qu'on la coche, et le changement est journalisé. */
@Component({
  selector: "app-feature-switches",
  imports: [IconComponent, SelectComponent, TextFieldComponent],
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
                      t()(item.danger)
                    }}</span>
                  }
                </span>
              </label>
            }
          </div>
        }

        <p class="group mt-8">{{ t()("settings.sessions.title") }}</p>
        <p class="sub mt-1 max-w-2xl">{{ t()("settings.sessions.text") }}</p>
        <div class="mt-3 grid gap-3 lg:grid-cols-2">
          @for (client of sessionClients; track client) {
            <div class="row" style="cursor: default; flex-direction: column">
              <span class="block text-[15px] font-extrabold">{{ t()(client === "web" ? "settings.sessions.web" : "settings.sessions.mobile") }}</span>
              <label class="flex items-center gap-2 text-[14px] font-bold" style="cursor: pointer">
                <input type="checkbox" [checked]="draft()[client].unlimited" (change)="setUnlimited(client, $event)" />
                {{ t()("settings.sessions.unlimited") }}
              </label>
              @if (!draft()[client].unlimited) {
                <div class="grid w-full grid-cols-2 gap-3">
                  <ui-text-field mask="digits" inputmode="numeric" [maxlength]="6" [label]="t()('settings.sessions.amount')" [value]="'' + draft()[client].amount" [error]="invalid() === client ? t()('settings.sessions.invalid') : ''" (valueChange)="setAmount(client, $event)" />
                  <ui-select [label]="t()('settings.sessions.unit')" [options]="unitOptions()" [value]="draft()[client].unit" (valueChange)="setUnit(client, $event)" />
                </div>
              }
            </div>
          }
        </div>
        <p class="sub mt-2">{{ t()("settings.sessions.note") }}</p>
        <button type="button" class="btn btn-primary mt-4" [disabled]="saving() !== null" (click)="saveSessions()">
          {{ t()("settings.sessions.save") }}<span class="btn-chip"><ui-icon name="check" [size]="18" /></span>
        </button>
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

  protected readonly sessionClients = ["web", "mobile"] as const;
  protected readonly draft = signal<Record<"web" | "mobile", { unlimited: boolean; amount: number; unit: SessionUnit }>>({
    web: { unlimited: false, amount: 7, unit: "days" },
    mobile: { unlimited: false, amount: 7, unit: "days" },
  });
  protected readonly invalid = signal<"web" | "mobile" | null>(null);
  protected readonly unitOptions = computed(() => [
    { value: "minutes", label: this.t()("settings.sessions.unit.minutes") },
    { value: "hours", label: this.t()("settings.sessions.unit.hours") },
    { value: "days", label: this.t()("settings.sessions.unit.days") },
  ]);

  protected setUnlimited(client: "web" | "mobile", event: Event): void {
    const unlimited = (event.target as HTMLInputElement).checked;
    this.draft.update((current) => ({ ...current, [client]: { ...current[client], unlimited } }));
  }

  protected setAmount(client: "web" | "mobile", text: string): void {
    this.invalid.set(null);
    this.draft.update((current) => ({ ...current, [client]: { ...current[client], amount: Number(text) || 0 } }));
  }

  protected setUnit(client: "web" | "mobile", unit: string): void {
    this.draft.update((current) => ({ ...current, [client]: { ...current[client], unit: unit as SessionUnit } }));
  }

  protected async saveSessions(): Promise<void> {
    const current = this.draft();
    for (const client of this.sessionClients) {
      if (!current[client].unlimited && !(Number.isInteger(current[client].amount) && current[client].amount >= 1)) {
        this.invalid.set(client);
        return;
      }
    }
    this.saving.set("siteGate");
    try {
      const updated = await updateSessionSettings(current);
      this.settings.set(updated);
      this.snackbar.success(this.t()("settings.sessions.saved"));
    } catch {
      this.snackbar.error(this.t()("settings.features.saveError"));
    } finally {
      this.saving.set(null);
    }
  }

  protected readonly lastChange = computed(() => {
    const value = this.settings();
    return value?.updatedAt ? { date: fmtDateTime(value.updatedAt), by: value.updatedBy ?? "" } : null;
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
      const loaded = await fetchFeatureSettings();
      this.settings.set(loaded);
      if (loaded.sessions) {
        const { web, mobile } = loaded.sessions;
        this.draft.set({
          web: { unlimited: web.unlimited, amount: web.amount, unit: web.unit },
          mobile: { unlimited: mobile.unlimited, amount: mobile.amount, unit: mobile.unit },
        });
      }
    } catch {
      this.failed.set(true);
    }
  }
}
