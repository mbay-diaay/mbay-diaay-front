import { Component, computed, effect, inject, signal, untracked } from "@angular/core";
import { RouterLink } from "@angular/router";

import { listCampaigns, uniqueByName, type CampaignDto } from "@/lib/api/agronomy";
import { isApiMode } from "@/lib/api/config";
import type { PageMeta } from "@/lib/api/pagination";
import {
  compareSigCampaigns,
  getSigAnalysisSummary,
  listSigDensity,
  listSigZoneCrops,
  type SigAnalysisSummaryDto,
  type SigComparedDto,
  type SigDensityDto,
  type SigFilters,
  type SigPlotChange,
  type SigZoneCropDto,
} from "@/lib/api/sig";
import { nf } from "@/lib/format";
import { AppShellComponent } from "@shared/app-shell.component";
import { LocaleService } from "@shared/locale.service";
import { createServerPager } from "@shared/pager";
import { StoreService } from "@shared/store.service";
import {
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

const CHANGES: SigPlotChange[] = ["changée", "nouvelle", "retirée", "inchangée"];

/** Analyse spatiale : cultures et densité par zone, évolution des assolements entre deux campagnes. */
@Component({
  selector: "app-analyse-spatiale-page",
  imports: [RouterLink, AppShellComponent, PageTabsComponent, UiPageHeaderComponent, UiEmptyComponent, UiEmptyStateComponent, StatCardsComponent, PaginationComponent, SelectComponent],
  styles: [V2_PAGE_STYLES],
  template: `
    <app-shell [perm]="perms" [area]="t()('nav.item.analyse')">
      <ui-page-header [title]="t()('nav.item.analyse')" [description]="t()('sig.analysis.description')" />

      @if (apiMode) {
        <ui-stat-cards class="rise mt-6" [stats]="stats()" />
        <app-page-tabs class="mt-6" [label]="t()('sig.analysis.tab.label')" [tabs]="tabs()" [value]="view()" (valueChange)="show($event)" />

        <div class="toolbar card mt-4 flex-wrap">
          @if (scoopOptions().length > 2) {
            <ui-select variant="compact" leadingIcon="apartment" [label]="t()('apercu.col.scoop')" [options]="scoopOptions()" [value]="scoopId()" [highlight]="!!scoopId()" (valueChange)="set('scoop', $any($event))" />
          }
          @if (view() === "compare") {
            <span class="lbl">{{ t()("sig.analysis.from") }}</span>
            <ui-select variant="compact" leadingIcon="calendar_month" [label]="t()('sig.analysis.from')" [options]="campaignOptions()" [value]="from()" (valueChange)="set('from', $any($event))" />
            <span class="lbl">{{ t()("sig.analysis.to") }}</span>
            <ui-select variant="compact" leadingIcon="calendar_month" [label]="t()('sig.analysis.to')" [options]="campaignOptions()" [value]="to()" (valueChange)="set('to', $any($event))" />
            <ui-select variant="compact" [label]="t()('sig.analysis.change')" [options]="changeOptions()" [value]="change()" [highlight]="!!change()" (valueChange)="set('change', $any($event))" />
          } @else {
            <ui-select variant="compact" leadingIcon="location_on" [label]="t()('sig.analysis.zone')" [options]="zoneOptions" [value]="zone()" (valueChange)="set('zone', $any($event))" />
            <ui-select variant="compact" leadingIcon="calendar_month" [label]="t()('agro.prod.campaign')" [options]="allCampaignOptions()" [value]="campaign()" [highlight]="!!campaign()" (valueChange)="set('campaign', $any($event))" />
          }
        </div>

        <section class="card mt-4 overflow-x-auto">
          @if (view() === "crops") {
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ t()("sig.analysis.zone") }}</th>
                  <th>{{ t()("agro.prod.crop") }}</th>
                  <th>{{ t()("sig.analysis.plots") }}</th>
                  <th>{{ t()("sig.analysis.area") }}</th>
                  <th>{{ t()("sig.analysis.share") }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of cropPager.items(); track row.zone + row.crop) {
                  <tr>
                    <td class="font-bold">{{ zoneName(row.zone) }}</td>
                    <td>{{ row.crop }}</td>
                    <td class="mono">{{ nf.format(row.plots) }}</td>
                    <td class="mono">{{ nf.format(row.areaHa) }}</td>
                    <td style="min-width: 180px">
                      <span class="flex items-center gap-2">
                        <span class="h-2 flex-1 overflow-hidden rounded-full" style="background: var(--v2-sauge)">
                          <span class="block h-full rounded-full" style="background: var(--v2-foret)" [style.width.%]="row.sharePct ?? 0"></span>
                        </span>
                        <span class="mono">{{ row.sharePct === null ? "—" : nf.format(row.sharePct) + " %" }}</span>
                      </span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          } @else if (view() === "density") {
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ t()("sig.analysis.zone") }}</th>
                  <th>{{ t()("sig.analysis.plots") }}</th>
                  <th>{{ t()("agro.prod.producers") }}</th>
                  <th>{{ t()("sig.analysis.area") }}</th>
                  <th>{{ t()("sig.analysis.extent") }}</th>
                  <th>{{ t()("sig.analysis.density") }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of densityPager.items(); track row.zone) {
                  <tr>
                    <td class="font-bold">{{ zoneName(row.zone) }}</td>
                    <td class="mono">{{ nf.format(row.plots) }}</td>
                    <td class="mono">{{ nf.format(row.producers) }}</td>
                    <td class="mono">{{ nf.format(row.areaHa) }}</td>
                    <td class="mono">{{ nf.format(row.extentKm2) }}</td>
                    <td class="mono">{{ row.plotsPerKm2 === null ? "—" : nf.format(row.plotsPerKm2) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ t()("agro.plans.plot") }}</th>
                  <th>{{ from() || t()("sig.analysis.from") }}</th>
                  <th>{{ to() || t()("sig.analysis.to") }}</th>
                  <th>{{ t()("sig.analysis.area") }}</th>
                  <th>{{ t()("sig.analysis.change") }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of comparePager.items(); track row.plotId) {
                  <tr>
                    <td><a class="block font-bold hover:underline" style="color: var(--v2-foret)" routerLink="/dashboard/carte" [queryParams]="{ parcelle: row.plotId }">{{ row.code }}</a><span class="sub block">{{ row.village || scoopName(row.scoopId) }}</span></td>
                    <td>{{ row.cropFrom || "—" }}</td>
                    <td>{{ row.cropTo || "—" }}</td>
                    <td class="mono">{{ nf.format(row.areaFromHa) }} → {{ nf.format(row.areaToHa) }}</td>
                    <td><span class="badge" [style.background]="changeTone(row.change).bg" [style.color]="changeTone(row.change).fg">{{ row.change }}</span></td>
                  </tr>
                }
              </tbody>
            </table>
          }
          @if (!rowCount() && !loading()) {
            <ui-empty-state icon="landscape" [title]="t()('sig.analysis.empty')" [description]="t()(view() === 'compare' ? 'sig.analysis.compareHint' : 'sig.analysis.emptyHint')" />
          }
          @if (view() === "crops") {
            <ui-pagination class="px-5 pb-5" [pager]="cropPager" />
          } @else if (view() === "density") {
            <ui-pagination class="px-5 pb-5" [pager]="densityPager" />
          } @else {
            <ui-pagination class="px-5 pb-5" [pager]="comparePager" />
          }
        </section>
        <p class="sub mt-3">{{ t()("sig.analysis.foot") }}</p>
      } @else {
        <div class="surface"><ui-empty>{{ t()("commercial.empty") }}</ui-empty></div>
      }
    </app-shell>
  `,
})
export default class AnalyseSpatialePage {
  private readonly store = inject(StoreService);
  protected readonly t = inject(LocaleService).t;
  protected readonly apiMode = isApiMode();
  protected readonly perms = ["map.read"] as const;
  protected readonly nf = nf;

  protected readonly view = signal("crops");
  protected readonly tabs = computed<PageTab[]>(() => [
    { value: "crops", label: this.t()("sig.analysis.tab.crops") },
    { value: "density", label: this.t()("sig.analysis.tab.density") },
    ...(this.store.can("plan.read") ? [{ value: "compare", label: this.t()("sig.analysis.tab.compare") }] : []),
  ]);
  protected readonly scoopId = signal("");
  protected readonly zone = signal("village");
  protected readonly campaign = signal("");
  protected readonly from = signal("");
  protected readonly to = signal("");
  protected readonly change = signal("");
  protected readonly loading = signal(false);
  private readonly page = signal(1);
  private readonly limit = signal(20);
  private readonly meta = signal<PageMeta>({ total: 0, page: 1, limit: 20, pages: 1 });
  private readonly crops = signal<SigZoneCropDto[]>([]);
  private readonly densities = signal<SigDensityDto[]>([]);
  private readonly compared = signal<SigComparedDto[]>([]);
  private readonly counts = signal<Record<SigPlotChange, number> | null>(null);
  private readonly summary = signal<SigAnalysisSummaryDto | null>(null);
  private readonly campaigns = signal<CampaignDto[]>([]);
  protected readonly cropPager = createServerPager({ items: this.crops, meta: this.meta, page: this.page, limit: this.limit });
  protected readonly densityPager = createServerPager({ items: this.densities, meta: this.meta, page: this.page, limit: this.limit });
  protected readonly comparePager = createServerPager({ items: this.compared, meta: this.meta, page: this.page, limit: this.limit });
  protected readonly rowCount = computed(() => (this.view() === "crops" ? this.crops() : this.view() === "density" ? this.densities() : this.compared()).length);

  private readonly scoopNames = computed(() => new Map(this.store.state().scoops.map((scoop) => [scoop.id, scoop.name])));
  protected readonly scoopOptions = computed<SelectOption[]>(() => [
    { value: "", label: this.t()("agro.prod.allScoops") },
    ...this.store.state().scoops.map((scoop) => ({ value: scoop.id, label: scoop.name })),
  ]);
  protected readonly campaignOptions = computed<SelectOption[]>(() => uniqueByName(this.campaigns()).map((campaign) => ({ value: campaign.name, label: campaign.name })));
  protected readonly allCampaignOptions = computed<SelectOption[]>(() => [{ value: "", label: this.t()("sig.filter.noCampaign") }, ...this.campaignOptions()]);
  protected readonly zoneOptions: SelectOption[] = [
    { value: "village", label: this.t()("sig.analysis.byVillage") },
    { value: "scoop", label: this.t()("sig.analysis.byScoop") },
  ];
  protected readonly changeOptions = computed<SelectOption[]>(() => [{ value: "", label: this.t()("sig.analysis.allChanges") }, ...CHANGES.map((change) => ({ value: change, label: change }))]);

  protected readonly stats = computed<StatCard[]>(() => {
    const t = this.t();
    const counts = this.counts();
    if (this.view() === "compare") {
      return [
        { label: t("sig.analysis.stat.changed"), value: nf.format(counts?.["changée"] ?? 0), sub: "", icon: "landscape", bg: "", fg: "" },
        { label: t("sig.analysis.stat.new"), value: nf.format(counts?.nouvelle ?? 0), sub: "", icon: "add", ...TONE.succes },
        { label: t("sig.analysis.stat.removed"), value: nf.format(counts?.["retirée"] ?? 0), sub: "", icon: "warning", ...TONE.attente },
        { label: t("sig.analysis.stat.same"), value: nf.format(counts?.["inchangée"] ?? 0), sub: "", icon: "check_circle", ...TONE.neutre },
      ];
    }
    const summary = this.summary();
    return [
      { label: t("sig.analysis.plots"), value: nf.format(summary?.plots ?? 0), sub: `${nf.format(summary?.producers ?? 0)} ${t("agro.prod.producers").toLowerCase()}`, icon: "landscape", bg: "", fg: "" },
      { label: t("sig.analysis.stat.area"), value: `${nf.format(summary?.areaHa ?? 0)} ha`, sub: "", icon: "square_foot", ...TONE.info },
      { label: t("sig.analysis.stat.cultivated"), value: `${nf.format(summary?.cultivatedAreaHa ?? 0)} ha`, sub: "", icon: "grass", ...TONE.succes },
      { label: t("sig.analysis.extent"), value: nf.format(summary?.extentKm2 ?? 0), sub: "", icon: "location_on", ...TONE.neutre },
    ];
  });

  constructor() {
    if (!this.apiMode) return;
    void listCampaigns({ limit: 100 })
      .then((response) => {
        this.campaigns.set(response.items);
        this.to.set(response.items[0]?.name ?? "");
        this.from.set(response.items[1]?.name ?? "");
      })
      .catch(() => this.campaigns.set([]));
    effect(() => {
      const view = this.view();
      const page = { page: this.page(), limit: this.limit() };
      const filters: SigFilters = { scoopId: this.scoopId() || undefined, campaign: this.campaign() || undefined, zone: this.zone() as SigFilters["zone"] };
      const comparison = { from: this.from(), to: this.to(), change: (this.change() || undefined) as SigPlotChange | undefined };
      untracked(() => void this.load(view, filters, comparison, page));
    });
  }

  protected scoopName(scoopId: string): string {
    return this.scoopNames().get(scoopId) ?? scoopId;
  }

  protected zoneName(zone: string): string {
    return this.zone() === "scoop" ? this.scoopName(zone) : zone;
  }

  protected changeTone(change: SigPlotChange): { bg: string; fg: string } {
    return change === "changée" ? TONE.info : change === "nouvelle" ? TONE.succes : change === "retirée" ? TONE.attente : TONE.neutre;
  }

  protected show(view: string) {
    this.page.set(1);
    this.view.set(view);
  }

  protected set(kind: "scoop" | "zone" | "campaign" | "from" | "to" | "change", value: string) {
    const target = { scoop: this.scoopId, zone: this.zone, campaign: this.campaign, from: this.from, to: this.to, change: this.change }[kind];
    target.set(value);
    this.page.set(1);
  }

  private async load(view: string, filters: SigFilters, comparison: { from: string; to: string; change?: SigPlotChange }, page: { page: number; limit: number }) {
    this.loading.set(true);
    try {
      if (view === "compare") {
        if (!comparison.from || !comparison.to) return;
        const response = await compareSigCampaigns({ ...comparison, ...page, scoopId: filters.scoopId });
        if (this.view() !== view) return;
        this.compared.set(response.items);
        this.counts.set(response.counts);
        this.meta.set(response);
        return;
      }
      const list = view === "crops" ? listSigZoneCrops : listSigDensity;
      const [response, summary] = await Promise.all([list({ ...filters, ...page }), getSigAnalysisSummary(filters)]);
      if (this.view() !== view) return;
      if (view === "crops") this.crops.set(response.items as SigZoneCropDto[]);
      else this.densities.set(response.items as SigDensityDto[]);
      this.meta.set(response);
      this.summary.set(summary);
    } finally {
      this.loading.set(false);
    }
  }
}
