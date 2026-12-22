import { Component, computed, effect, inject, signal, untracked } from "@angular/core";
import { RouterLink } from "@angular/router";

import { isApiMode } from "@/lib/api/config";
import { listAlerts, sendMyAlerts, type AlertDto, type AlertType, type AlertsDto } from "@/lib/api/market";
import type { PageMeta } from "@/lib/api/pagination";
import { nf } from "@/lib/format";
import { AppShellComponent } from "@shared/app-shell.component";
import { LocaleService } from "@shared/locale.service";
import { createServerPager } from "@shared/pager";
import { StoreService } from "@shared/store.service";
import { IconComponent, PaginationComponent, SnackbarService, TONE, UiEmptyComponent, UiEmptyStateComponent, UiPageHeaderComponent, V2_PAGE_STYLES, UiLoadingComponent } from "@shared/ui";

import { PageTabsComponent, type PageTab } from "../../../features/commercial/page-tabs.component";

const TYPES: AlertType[] = ["stock", "credit", "operation", "weather"];

/** Alertes en cours : stocks bas, échéances de crédit, opérations culturales à venir. */
@Component({
  selector: "app-alertes-page",
  imports: [RouterLink, UiLoadingComponent, AppShellComponent, PageTabsComponent, UiPageHeaderComponent, UiEmptyComponent, UiEmptyStateComponent, PaginationComponent, IconComponent],
  styles: [V2_PAGE_STYLES],
  template: `
    <app-shell [perm]="perms" [area]="t()('nav.item.alertes')">
      <ui-page-header [title]="t()('nav.item.alertes')" [description]="t()('commercial.alerts.description')">
        @if (apiMode) {
          <button actions type="button" class="btn btn-primary" [disabled]="sending()" (click)="send()">
            <span>{{ t()("commercial.alerts.send") }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="mail" [size]="16" /></span>
          </button>
        }
      </ui-page-header>

      @if (apiMode) {
        @if (summary(); as current) {
          <p class="sub mt-4">
            {{ t()(current.dailyMailEnabled ? "commercial.alerts.dailyOn" : "commercial.alerts.dailyOff") }}
            @if (store.can("role.configure")) {
              <a class="font-bold underline" routerLink="/dashboard/super-admin/parametres">{{ t()("commercial.alerts.manage") }}</a>
            }
          </p>
        }
        <app-page-tabs class="mt-4" [label]="t()('commercial.alerts.type')" [tabs]="tabs()" [value]="type()" (valueChange)="show($event)" />

        <section class="card mt-4 overflow-x-auto">
          @if (loading()) {
            <ui-loading />
          }
          <table class="tbl">
            <thead>
              <tr>
                <th>{{ t()("commercial.alerts.state") }}</th>
                <th>{{ t()("commercial.alerts.type") }}</th>
                <th>{{ t()("commercial.alerts.alert") }}</th>
                <th>{{ t()("commercial.alerts.detail") }}</th>
                <th>{{ t()("commercial.alerts.scoop") }}</th>
              </tr>
            </thead>
            <tbody>
              @for (alert of pager.items(); track alert.key) {
                <tr>
                  <td>
                    <span class="badge" [style.background]="(alert.late ? tone.erreur : tone.attente).bg" [style.color]="(alert.late ? tone.erreur : tone.attente).fg">{{
                      t()(alert.late ? "commercial.alerts.late" : "commercial.alerts.soon")
                    }}</span>
                  </td>
                  <td>{{ typeLabel(alert.type) }}</td>
                  <td class="font-bold">{{ alert.title }}</td>
                  <td>{{ alert.detail }}</td>
                  <td>{{ scoopName(alert.scoopId) }}</td>
                </tr>
              }
            </tbody>
          </table>
          @if (!pager.items().length && !loading()) {
            <ui-empty-state icon="notifications_active" [title]="t()('commercial.alerts.empty')" [description]="t()('commercial.alerts.emptyHint')" />
          }
          <ui-pagination class="px-5 pb-5" [pager]="pager" />
        </section>
      } @else {
        <div class="surface"><ui-empty>{{ t()("commercial.empty") }}</ui-empty></div>
      }
    </app-shell>
  `,
})
export default class AlertesPage {
  protected readonly store = inject(StoreService);
  private readonly snackbar = inject(SnackbarService);
  protected readonly t = inject(LocaleService).t;
  protected readonly apiMode = isApiMode();
  protected readonly perms = ["stock.read", "credit.read", "operation.read"] as const;
  protected readonly tone = TONE;
  protected readonly loading = signal(false);
  protected readonly sending = signal(false);
  protected readonly type = signal("all");
  protected readonly summary = signal<AlertsDto | null>(null);

  private readonly rows = signal<AlertDto[]>([]);
  private readonly meta = signal<PageMeta>({ total: 0, page: 1, limit: 20, pages: 1 });
  private readonly page = signal(1);
  private readonly limit = signal(20);
  protected readonly pager = createServerPager({ items: this.rows, meta: this.meta, page: this.page, limit: this.limit });

  protected readonly tabs = computed<PageTab[]>(() => {
    const counts = this.summary()?.counts;
    const total = counts ? counts.stock + counts.credit + counts.operation + counts.weather : 0;
    return [
      { value: "all", label: `${this.t()("commercial.alerts.all")} (${nf.format(total)})` },
      ...TYPES.map((type) => ({ value: type, label: `${this.typeLabel(type)} (${nf.format(counts?.[type] ?? 0)})` })),
    ];
  });

  constructor() {
    effect(() => {
      if (!this.apiMode) return;
      const request = { type: this.type(), page: this.page(), limit: this.limit() };
      untracked(() => void this.load(request.type, request.page, request.limit));
    });
  }

  protected typeLabel(type: AlertType): string {
    return this.t()(`commercial.alerts.${type}` as "commercial.alerts.stock");
  }

  protected scoopName(scoopId: string): string {
    return this.store.state().scoops.find((scoop) => scoop.id === scoopId)?.name ?? scoopId;
  }

  protected show(type: string) {
    this.page.set(1);
    this.type.set(type);
  }

  protected async send() {
    if (this.sending()) return;
    this.sending.set(true);
    try {
      const result = await sendMyAlerts();
      const t = this.t();
      if (result.mode === "inline") this.snackbar.success(t("commercial.alerts.sent"));
      else if (result.mode === "queue") this.snackbar.success(t("commercial.alerts.queued"));
      else if (result.mode === "off") this.snackbar.info(t("commercial.alerts.mailOff"));
      else if (result.mode === "none") this.snackbar.info(t("commercial.alerts.nothing"));
      else this.snackbar.error(t("commercial.alerts.failed"));
    } finally {
      this.sending.set(false);
    }
  }

  private async load(type: string, page: number, limit: number) {
    this.loading.set(true);
    try {
      const response = await listAlerts({ type: type === "all" ? undefined : (type as AlertType), page, limit });
      this.summary.set(response);
      this.rows.set(response.items);
      this.meta.set({ total: response.total, page: response.page, limit: response.limit, pages: response.pages });
    } finally {
      this.loading.set(false);
    }
  }
}
