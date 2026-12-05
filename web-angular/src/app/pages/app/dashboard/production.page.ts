import { Component, computed, effect, inject, signal, untracked } from "@angular/core";

import {
  getProductionSummary,
  listCampaigns,
  uniqueByName,
  listProduction,
  listRotation,
  type CampaignDto,
  type ProductionRowDto,
  type ProductionTotalsDto,
  type RotationRowDto,
} from "@/lib/api/agronomy";
import { isApiMode } from "@/lib/api/config";
import type { PageMeta } from "@/lib/api/pagination";
import { nf } from "@/lib/format";
import { AppShellComponent } from "@shared/app-shell.component";
import { LocaleService } from "@shared/locale.service";
import { createServerPager } from "@shared/pager";
import { StoreService } from "@shared/store.service";
import {
  IconComponent,
  PaginationComponent,
  SelectComponent,
  StatCardsComponent,
  TONE,
  UiEmptyComponent,
  UiEmptyStateComponent,
  UiPageHeaderComponent,
  V2_PAGE_STYLES,
  type SelectOption,
  type StatCard,
} from "@shared/ui";

import { PageTabsComponent, type PageTab } from "../../../features/commercial/page-tabs.component";

type Filters = { campaign?: string; scoopId?: string; producerId?: string; q: string };

/** Production prévue et réalisée, historique par producteur ou parcelle, assolement par campagne. */
@Component({
  selector: "app-production-page",
  imports: [
    AppShellComponent,
    PageTabsComponent,
    UiPageHeaderComponent,
    UiEmptyComponent,
    UiEmptyStateComponent,
    StatCardsComponent,
    PaginationComponent,
    IconComponent,
    SelectComponent,
  ],
  styles: [V2_PAGE_STYLES],
  template: `
    <app-shell [perm]="perms" [area]="t()('nav.item.production')">
      <ui-page-header [title]="t()('nav.item.production')" [description]="t()('agro.prod.description')" />

      @if (apiMode) {
        <ui-stat-cards class="rise mt-6" [stats]="stats()" />
        <app-page-tabs class="mt-6" [label]="t()('agro.prod.tab.label')" [tabs]="tabs()" [value]="view()" (valueChange)="show($event)" />

        <div class="toolbar card mt-4">
          <div class="search">
            <ui-icon name="search" [size]="18" />
            <input type="search" [placeholder]="t()('agro.prod.search')" [attr.aria-label]="t()('agro.prod.search')" [value]="q()" (input)="filter('q', $any($event.target).value)" />
          </div>
          <ui-select variant="compact" leadingIcon="calendar_month" [label]="t()('agro.prod.campaign')" [options]="campaignOptions()" [value]="campaign()" [highlight]="!!campaign()" (valueChange)="filter('campaign', $event)" />
          @if (scoopOptions().length > 2) {
            <ui-select variant="compact" leadingIcon="apartment" [label]="t()('apercu.col.scoop')" [options]="scoopOptions()" [value]="scoopId()" [highlight]="!!scoopId()" (valueChange)="filter('scoop', $event)" />
          }
          @if (q() || campaign() || scoopId() || producer()) {
            <button type="button" class="btn btn-ghost" (click)="resetFilters()">{{ t()("commercial.prices.reset") }}</button>
          }
        </div>

        @if (producer(); as selected) {
          <div class="notice mt-4" [style.background]="tone.info.bg" [style.color]="tone.info.fg">
            <ui-icon name="info" [size]="20" />
            <span class="flex-1">{{ t()("agro.prod.historyOf") }} {{ selected.name }}</span>
            <button type="button" class="btn btn-ghost" style="height: 36px" (click)="chooseProducer(null)">{{ t()("agro.prod.showAll") }}</button>
          </div>
        }

        <section class="card mt-4 overflow-x-auto">
          @if (view() === "lines") {
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ t()("agro.prod.producer") }}</th>
                  <th>{{ t()("agro.prod.campaign") }}</th>
                  <th>{{ t()("agro.prod.crop") }}</th>
                  <th class="num">{{ t()("agro.prod.area") }}</th>
                  <th class="num">{{ t()("agro.prod.expected") }}</th>
                  <th class="num">{{ t()("agro.prod.harvested") }}</th>
                  <th class="num">{{ t()("agro.prod.gap") }}</th>
                  <th class="num">{{ t()("agro.prod.yield") }}</th>
                  <th class="num">{{ t()("agro.prod.operations") }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (row of linePager.items(); track row.id) {
                  <tr>
                    <td><span class="block font-bold">{{ row.producerName }}</span><span class="sub block">{{ scoopName(row.scoopId) }}</span></td>
                    <td>{{ row.campaign }}</td>
                    <td>{{ row.crop }}{{ row.plotCode ? " · " + row.plotCode : "" }}</td>
                    <td class="num">{{ amount(row.areaHa) }}</td>
                    <td class="num">{{ amount(row.expectedKg) }}</td>
                    <td class="num">{{ amount(row.harvestedKg) }}</td>
                    <td class="num">
                      @if (row.gapPct !== null) {
                        <span class="badge" [style.background]="(row.gapPct < 0 ? tone.attente : tone.succes).bg" [style.color]="(row.gapPct < 0 ? tone.attente : tone.succes).fg">{{ gap(row.gapPct) }}</span>
                      } @else {
                        —
                      }
                    </td>
                    <td class="num">{{ amount(row.yieldKgHa) }}</td>
                    <td class="num" [class.zero]="!row.operations">{{ row.operations }}</td>
                    <td class="text-right">
                      @if (row.producerId && !producer()) {
                        <button type="button" class="act" [title]="t()('agro.prod.history')" [attr.aria-label]="t()('agro.prod.history')" (click)="chooseProducer({ id: row.producerId, name: row.producerName })">
                          <ui-icon name="visibility" [size]="18" />
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ t()("agro.prod.campaign") }}</th>
                  <th>{{ t()("agro.prod.crop") }}</th>
                  <th class="num">{{ t()("agro.prod.area") }}</th>
                  <th>{{ t()("agro.prod.share") }}</th>
                  <th class="num">{{ t()("agro.prod.producers") }}</th>
                  <th class="num">{{ t()("agro.prod.expected") }}</th>
                  <th class="num">{{ t()("agro.prod.harvested") }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of rotationPager.items(); track row.key) {
                  <tr>
                    <td class="font-bold">{{ row.campaign }}</td>
                    <td>{{ row.crop }}</td>
                    <td class="num">{{ amount(row.areaHa) }}</td>
                    <td style="min-width: 180px">
                      <span class="flex items-center gap-2">
                        <span class="h-2 flex-1 overflow-hidden rounded-full" style="background: var(--v2-sauge)">
                          <span class="block h-full rounded-full" style="background: var(--v2-chart-1)" [style.width.%]="row.sharePct ?? 0"></span>
                        </span>
                        <span class="font-bold tabular-nums">{{ amount(row.sharePct) }} %</span>
                      </span>
                    </td>
                    <td class="num">{{ amount(row.producers) }}</td>
                    <td class="num">{{ amount(row.expectedKg) }}</td>
                    <td class="num">{{ amount(row.harvestedKg) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          }
          @if (!(view() === "lines" ? linePager.items().length : rotationPager.items().length) && !loading()) {
            <ui-empty-state icon="grass" [title]="t()('agro.prod.empty')" [description]="t()('agro.prod.emptyHint')" />
          }
          @if (view() === "lines") {
            <ui-pagination class="px-5 pb-5" [pager]="linePager" />
          } @else {
            <ui-pagination class="px-5 pb-5" [pager]="rotationPager" />
          }
        </section>
      } @else {
        <div class="surface"><ui-empty>{{ t()("commercial.empty") }}</ui-empty></div>
      }
    </app-shell>
  `,
})
export default class ProductionPage {
  private readonly store = inject(StoreService);
  protected readonly t = inject(LocaleService).t;
  protected readonly apiMode = isApiMode();
  protected readonly perms = ["plan.read"] as const;
  protected readonly tone = TONE;

  protected readonly view = signal("lines");
  protected readonly tabs = computed<PageTab[]>(() => [
    { value: "lines", label: this.t()("agro.prod.tab.lines") },
    { value: "rotation", label: this.t()("agro.prod.tab.rotation") },
  ]);
  protected readonly q = signal("");
  protected readonly campaign = signal("");
  protected readonly scoopId = signal("");
  protected readonly producer = signal<{ id: string; name: string } | null>(null);
  protected readonly loading = signal(false);
  private readonly page = signal(1);
  private readonly limit = signal(20);
  private readonly meta = signal<PageMeta>({ total: 0, page: 1, limit: 20, pages: 1 });
  private readonly lines = signal<ProductionRowDto[]>([]);
  private readonly rotation = signal<RotationRowDto[]>([]);
  private readonly totals = signal<ProductionTotalsDto | null>(null);
  private readonly campaigns = signal<CampaignDto[]>([]);
  protected readonly linePager = createServerPager({ items: this.lines, meta: this.meta, page: this.page, limit: this.limit });
  protected readonly rotationPager = createServerPager({ items: this.rotation, meta: this.meta, page: this.page, limit: this.limit });

  private readonly scoopNames = computed(() => new Map(this.store.state().scoops.map((scoop) => [scoop.id, scoop.name])));
  protected readonly scoopOptions = computed<SelectOption[]>(() => [
    { value: "", label: this.t()("agro.prod.allScoops") },
    ...this.store.state().scoops.map((scoop) => ({ value: scoop.id, label: scoop.name })),
  ]);
  protected readonly campaignOptions = computed<SelectOption[]>(() => [
    { value: "", label: this.t()("agro.prod.allCampaigns") },
    ...uniqueByName(this.campaigns()).map((campaign) => ({ value: campaign.name, label: campaign.name })),
  ]);

  protected readonly stats = computed<StatCard[]>(() => {
    const t = this.t();
    const totals = this.totals();
    const gap = totals?.gapPct ?? null;
    return [
      { label: t("agro.prod.stat.lines"), value: nf.format(totals?.lines ?? 0), sub: `${nf.format(totals?.areaHa ?? 0)} ha`, icon: "grass", bg: "", fg: "" },
      { label: t("agro.prod.stat.expected"), value: `${nf.format(totals?.expectedKg ?? 0)} kg`, sub: "", icon: "calendar_month", ...TONE.info },
      { label: t("agro.prod.stat.harvested"), value: `${nf.format(totals?.harvestedKg ?? 0)} kg`, sub: "", icon: "task_alt", ...TONE.succes },
      { label: t("agro.prod.stat.gap"), value: gap === null ? "—" : this.gap(gap), sub: "", icon: "trending_up", ...(gap !== null && gap < 0 ? TONE.attente : TONE.neutre) },
    ];
  });

  constructor() {
    if (!this.apiMode) return;
    void listCampaigns({ limit: 100 }).then((response) => this.campaigns.set(response.items));
    effect(() => {
      const view = this.view();
      const filters: Filters = { q: this.q(), campaign: this.campaign() || undefined, scoopId: this.scoopId() || undefined, producerId: this.producer()?.id };
      const page = { page: this.page(), limit: this.limit() };
      untracked(() => void this.load(view, filters, page));
    });
  }

  protected scoopName(scoopId: string): string {
    return this.scoopNames().get(scoopId) ?? scoopId;
  }

  protected amount(value: number | null): string {
    return value === null ? "—" : nf.format(value);
  }

  protected gap(percent: number): string {
    return `${percent > 0 ? "+" : ""}${nf.format(percent)} %`;
  }

  protected show(view: string) {
    this.page.set(1);
    this.view.set(view);
  }

  protected filter(kind: "q" | "campaign" | "scoop", value: string) {
    if (kind === "q") this.q.set(value);
    else if (kind === "campaign") this.campaign.set(value);
    else this.scoopId.set(value);
    this.page.set(1);
  }

  protected chooseProducer(producer: { id: string; name: string } | null) {
    this.producer.set(producer);
    this.page.set(1);
  }

  protected resetFilters() {
    this.q.set("");
    this.campaign.set("");
    this.scoopId.set("");
    this.chooseProducer(null);
  }

  private async load(view: string, filters: Filters, page: { page: number; limit: number }) {
    this.loading.set(true);
    try {
      const list = view === "lines" ? listProduction : listRotation;
      const [response, totals] = await Promise.all([list({ ...filters, ...page }), getProductionSummary(filters)]);
      if (this.view() !== view) return;
      if (view === "lines") this.lines.set(response.items as ProductionRowDto[]);
      else this.rotation.set(response.items as RotationRowDto[]);
      this.meta.set({ total: response.total, page: response.page, limit: response.limit, pages: response.pages });
      this.totals.set(totals);
    } finally {
      this.loading.set(false);
    }
  }
}
