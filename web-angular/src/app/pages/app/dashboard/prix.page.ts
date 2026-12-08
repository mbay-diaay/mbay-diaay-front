import { Component, computed, effect, inject, signal, untracked } from "@angular/core";

import { isApiMode } from "@/lib/api/config";
import { cancelPrice, createPrice, listLatestPrices, listPriceHistory, type LatestPriceDto, type PriceDto, type PriceUnit } from "@/lib/api/market";
import type { PageMeta } from "@/lib/api/pagination";
import { fmtDate, nf } from "@/lib/format";
import { AppShellComponent } from "@shared/app-shell.component";
import { LocaleService } from "@shared/locale.service";
import { createServerPager } from "@shared/pager";
import { StoreService } from "@shared/store.service";
import {
  IconComponent,
  ModalComponent,
  PaginationComponent,
  SelectComponent,
  SnackbarService,
  TextFieldComponent,
  TONE,
  UiEmptyComponent,
  UiEmptyStateComponent,
  UiPageHeaderComponent,
  V2_PAGE_STYLES,
  type SelectOption,
  UiLoadingComponent,
} from "@shared/ui";

import { injectOwners } from "../../../features/agronomy/owners";
import { PageTabsComponent, type PageTab } from "../../../features/commercial/page-tabs.component";

const UNITS: PriceUnit[] = ["kg", "sac", "caisse", "unite"];

/** Veille des prix de marché : saisie terrain, dernier prix par produit et marché, historique. */
@Component({
  selector: "app-prix-page",
  imports: [
    UiLoadingComponent,
    AppShellComponent,
    PageTabsComponent,
    UiPageHeaderComponent,
    UiEmptyComponent,
    UiEmptyStateComponent,
    PaginationComponent,
    IconComponent,
    ModalComponent,
    SelectComponent,
    TextFieldComponent,
  ],
  styles: [V2_PAGE_STYLES],
  template: `
    <app-shell perm="price.read" [area]="t()('nav.item.prix')">
      <ui-page-header [title]="t()('nav.item.prix')" [description]="t()('commercial.prices.description')">
        @if (store.can("price.write")) {
          <button actions type="button" class="btn btn-primary" (click)="openCreate()">
            <span>{{ t()("commercial.prices.new") }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="add" [size]="16" /></span>
          </button>
        }
      </ui-page-header>

      @if (apiMode) {
        <app-page-tabs class="mt-6" [label]="t()('commercial.prices.tab.label')" [tabs]="tabs()" [value]="view()" (valueChange)="show($event)" />

        <div class="toolbar card mt-4">
          <div class="search">
            <ui-icon name="search" [size]="18" />
            <input type="search" [placeholder]="t()('commercial.prices.searchProduct')" [attr.aria-label]="t()('commercial.prices.searchProduct')" [value]="product()" (input)="filter('product', $any($event.target).value)" />
          </div>
          <div class="search">
            <ui-icon name="storefront" [size]="18" />
            <input type="search" [placeholder]="t()('commercial.prices.searchMarket')" [attr.aria-label]="t()('commercial.prices.searchMarket')" [value]="market()" (input)="filter('market', $any($event.target).value)" />
          </div>
          <input type="date" class="btn btn-ghost" [title]="t()('commercial.prices.from')" [attr.aria-label]="t()('commercial.prices.from')" [value]="fromDate()" (change)="filter('fromDate', $any($event.target).value)" />
          <input type="date" class="btn btn-ghost" [title]="t()('commercial.prices.to')" [attr.aria-label]="t()('commercial.prices.to')" [value]="toDate()" (change)="filter('toDate', $any($event.target).value)" />
          @if (owners.canFilter()) {
            <ui-select variant="compact" leadingIcon="apartment" [label]="t()('agro.owner.cooperative')" [options]="owners.filterOptions()" [value]="scoopFilter()" [highlight]="!!scoopFilter()" (valueChange)="filter('scoopFilter', $event)" />
          }
          @if (hasFilters()) {
            <button type="button" class="btn btn-ghost" (click)="reset()">{{ t()("commercial.prices.reset") }}</button>
          }
        </div>

        <section class="card mt-4 overflow-x-auto">
          @if (loading()) {
            <ui-loading />
          }
          @if (view() === "latest") {
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ t()("commercial.prices.product") }}</th>
                  <th>{{ t()("commercial.prices.market") }}</th>
                  <th class="num">{{ t()("commercial.prices.price") }}</th>
                  <th class="num">{{ t()("commercial.prices.previous") }}</th>
                  <th>{{ t()("commercial.prices.trend") }}</th>
                  <th>{{ t()("commercial.prices.date") }}</th>
                  <th class="num">{{ t()("commercial.prices.count") }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of latestPager.items(); track row.product + row.market + row.unit) {
                  <tr class="cursor-pointer" tabindex="0" [title]="t()('commercial.prices.seeHistory')" (click)="openHistory(row)" (keydown.enter)="openHistory(row)">
                    <td class="font-bold">{{ row.product }}</td>
                    <td>{{ row.market }}</td>
                    <td class="num font-bold">{{ nf.format(row.priceFcfa) }} / {{ unitLabel(row.unit) }}</td>
                    <td class="num">{{ row.previousPriceFcfa === null ? "—" : nf.format(row.previousPriceFcfa) }}</td>
                    <td>
                      @if (trend(row); as change) {
                        <span class="badge" [style.background]="change.tone.bg" [style.color]="change.tone.fg">{{ change.text }}</span>
                      } @else {
                        —
                      }
                    </td>
                    <td>{{ fmtDate(row.observedAt) }}</td>
                    <td class="num">{{ nf.format(row.recordCount) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ t()("commercial.prices.date") }}</th>
                  <th>{{ t()("commercial.prices.product") }}</th>
                  <th>{{ t()("commercial.prices.market") }}</th>
                  <th>{{ t()("agro.owner.column") }}</th>
                  <th class="num">{{ t()("commercial.prices.price") }}</th>
                  <th>{{ t()("commercial.prices.note") }}</th>
                  <th>{{ t()("commercial.prices.author") }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (row of historyPager.items(); track row.id) {
                  <tr>
                    <td>{{ fmtDate(row.observedAt) }}</td>
                    <td class="font-bold">{{ row.product }}</td>
                    <td>{{ row.market }}</td>
                    <td>{{ owners.label(row.scoopId) }}</td>
                    <td class="num" [style.text-decoration]="row.cancelledAt ? 'line-through' : null">{{ nf.format(row.priceFcfa) }} / {{ unitLabel(row.unit) }}</td>
                    <td>{{ row.cancelledAt ? row.cancelReason : row.note || "—" }}</td>
                    <td>{{ row.recordedBy }}</td>
                    <td class="num">
                      @if (row.cancelledAt) {
                        <span class="badge" [style.background]="tone.erreur.bg" [style.color]="tone.erreur.fg">{{ t()("commercial.prices.cancelled") }}</span>
                      } @else if (owners.canManage("price.write", row.scoopId)) {
                        <button type="button" class="btn btn-ghost" (click)="openCancel(row)">{{ t()("commercial.prices.cancel") }}</button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
          @if (!(view() === "latest" ? latestPager.items().length : historyPager.items().length) && !loading()) {
            <ui-empty-state icon="sell" [title]="t()('commercial.prices.empty')" [description]="t()('commercial.prices.emptyHint')" />
          }
          @if (view() === "latest") {
            <ui-pagination class="px-5 pb-5" [pager]="latestPager" />
          } @else {
            <ui-pagination class="px-5 pb-5" [pager]="historyPager" />
          }
        </section>
      } @else {
        <div class="surface"><ui-empty>{{ t()("commercial.empty") }}</ui-empty></div>
      }
    </app-shell>

    @if (createOpen()) {
      <ui-modal [open]="true" [title]="t()('commercial.prices.formTitle')" [description]="t()('commercial.prices.formHint')" icon="sell" tone="brand" (closed)="createOpen.set(false)">
        <div class="grid gap-4">
          @if (owners.createOptions().length > 1) {
            <div>
              <p class="lbl mb-2">{{ t()("agro.owner.field") }}</p>
              <ui-select [label]="t()('agro.owner.field')" [options]="owners.createOptions()" [value]="formOwner()" (valueChange)="formOwner.set($event)" />
            </div>
          }
          <ui-text-field [placeholder]="t()('commercial.ph.product')" [label]="t()('commercial.prices.product')" [value]="formProduct()" (valueChange)="formProduct.set($event)" />
          <ui-text-field [placeholder]="t()('commercial.ph.market')" [label]="t()('commercial.prices.market')" [value]="formMarket()" (valueChange)="formMarket.set($event)" />
          <div class="grid items-start gap-4 sm:grid-cols-2">
            <ui-text-field mask="decimal" [placeholder]="t()('commercial.ph.price')" [label]="t()('commercial.prices.price')" type="number" [value]="formPrice()" (valueChange)="formPrice.set($event)" />
            <div>
              <p class="lbl mb-2">{{ t()("commercial.prices.unit") }}</p>
              <ui-select [label]="t()('commercial.prices.unit')" [options]="unitOptions()" [value]="formUnit()" (valueChange)="formUnit.set($any($event))" />
            </div>
          </div>
          <ui-text-field [label]="t()('commercial.prices.date')" type="date" [value]="formDate()" (valueChange)="formDate.set($event)" />
          <ui-text-field [placeholder]="t()('commercial.ph.priceNote')" [label]="t()('commercial.prices.note')" [optional]="t()('commercial.prices.optional')" [value]="formNote()" (valueChange)="formNote.set($event)" />
        </div>
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="createOpen.set(false)">{{ t()("common.cancel") }}</button>
          <button type="button" class="btn btn-primary" [disabled]="!canSave()" (click)="submitCreate()">
            <span>{{ t()("commercial.prices.save") }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="arrow_forward" [size]="16" /></span>
          </button>
        </div>
      </ui-modal>
    }

    @if (cancelTarget(); as target) {
      <ui-modal [open]="true" [title]="t()('commercial.prices.cancelTitle')" [description]="t()('commercial.prices.cancelHint')" icon="undo" tone="danger" (closed)="cancelTarget.set(null)">
        <p class="sub mb-3">{{ target.product }} · {{ target.market }} · {{ nf.format(target.priceFcfa) }} FCFA</p>
        <ui-text-field [placeholder]="t()('commercial.ph.cancelReason')" [label]="t()('commercial.prices.reason')" [value]="cancelReason()" (valueChange)="cancelReason.set($event)" />
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="cancelTarget.set(null)">{{ t()("commercial.prices.back") }}</button>
          <button type="button" class="btn btn-primary" [disabled]="saving() || !cancelReason().trim()" (click)="submitCancel()">{{ t()("commercial.prices.confirmCancel") }}</button>
        </div>
      </ui-modal>
    }
  `,
})
export default class PrixPage {
  protected readonly store = inject(StoreService);
  private readonly snackbar = inject(SnackbarService);
  protected readonly t = inject(LocaleService).t;
  protected readonly apiMode = isApiMode();
  protected readonly nf = nf;
  protected readonly fmtDate = fmtDate;
  protected readonly tone = TONE;

  protected readonly view = signal("latest");
  protected readonly tabs = computed<PageTab[]>(() => [
    { value: "latest", label: this.t()("commercial.prices.tab.latest") },
    { value: "history", label: this.t()("commercial.prices.tab.history") },
  ]);
  protected readonly owners = injectOwners();
  protected readonly scoopFilter = signal("");
  protected readonly formOwner = signal("");
  protected readonly product = signal("");
  protected readonly market = signal("");
  protected readonly fromDate = signal("");
  protected readonly toDate = signal("");
  protected readonly hasFilters = computed(() => !!(this.scoopFilter() || this.product() || this.market() || this.fromDate() || this.toDate()));
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private readonly reloadTick = signal(0);

  private readonly page = signal(1);
  private readonly limit = signal(20);
  private readonly meta = signal<PageMeta>({ total: 0, page: 1, limit: 20, pages: 1 });
  private readonly latestRows = signal<LatestPriceDto[]>([]);
  private readonly historyRows = signal<PriceDto[]>([]);
  protected readonly latestPager = createServerPager({ items: this.latestRows, meta: this.meta, page: this.page, limit: this.limit });
  protected readonly historyPager = createServerPager({ items: this.historyRows, meta: this.meta, page: this.page, limit: this.limit });

  protected readonly createOpen = signal(false);
  protected readonly formProduct = signal("");
  protected readonly formMarket = signal("");
  protected readonly formPrice = signal("");
  protected readonly formUnit = signal<PriceUnit>("kg");
  protected readonly formDate = signal("");
  protected readonly formNote = signal("");
  protected readonly unitOptions = computed<SelectOption[]>(() => UNITS.map((unit) => ({ value: unit, label: this.unitLabel(unit) })));
  protected readonly canSave = computed(() => !this.saving() && !!this.formProduct().trim() && !!this.formMarket().trim() && Number(this.formPrice()) >= 1 && !!this.formDate());

  protected readonly cancelTarget = signal<PriceDto | null>(null);
  protected readonly cancelReason = signal("");

  constructor() {
    effect(() => {
      if (!this.apiMode) return;
      const request = {
        view: this.view(),
        filters: { page: this.page(), limit: this.limit(), scoopId: this.scoopFilter(), product: this.product(), market: this.market(), fromDate: this.fromDate(), toDate: this.toDate() },
        tick: this.reloadTick(),
      };
      untracked(() => void this.load(request.view, request.filters));
    });
  }

  protected unitLabel(unit: PriceUnit): string {
    return this.t()(`commercial.prices.unit.${unit}` as "commercial.prices.unit.kg");
  }

  protected trend(row: LatestPriceDto) {
    if (!row.previousPriceFcfa) return null;
    const percent = Math.round(((row.priceFcfa - row.previousPriceFcfa) / row.previousPriceFcfa) * 100);
    const tone = percent > 0 ? TONE.succes : percent < 0 ? TONE.erreur : TONE.neutre;
    return { tone, text: `${percent > 0 ? "▲ +" : percent < 0 ? "▼ " : "= "}${percent} %` };
  }

  protected show(view: string) {
    this.page.set(1);
    this.view.set(view);
  }

  protected openHistory(row: LatestPriceDto) {
    this.product.set(row.product);
    this.market.set(row.market);
    this.show("history");
  }

  protected filter(kind: "scoopFilter" | "product" | "market" | "fromDate" | "toDate", value: string) {
    this[kind].set(value);
    this.page.set(1);
  }

  protected reset() {
    this.scoopFilter.set("");
    this.product.set("");
    this.market.set("");
    this.fromDate.set("");
    this.toDate.set("");
    this.page.set(1);
  }

  protected openCreate() {
    this.formOwner.set(this.scoopFilter() || this.owners.defaultOwner());
    this.formProduct.set("");
    this.formMarket.set("");
    this.formPrice.set("");
    this.formUnit.set("kg");
    this.formDate.set(new Date().toISOString().slice(0, 10));
    this.formNote.set("");
    this.createOpen.set(true);
  }

  protected async submitCreate() {
    if (!this.canSave()) return;
    this.saving.set(true);
    try {
      await createPrice({
        scoopId: this.formOwner() || undefined,
        product: this.formProduct().trim(),
        market: this.formMarket().trim(),
        unit: this.formUnit(),
        priceFcfa: Math.round(Number(this.formPrice())),
        observedAt: this.formDate(),
        note: this.formNote().trim() || undefined,
      });
      this.createOpen.set(false);
      this.reloadTick.update((tick) => tick + 1);
      this.snackbar.success(this.t()("commercial.prices.saved"));
    } finally {
      this.saving.set(false);
    }
  }

  protected openCancel(row: PriceDto) {
    this.cancelReason.set("");
    this.cancelTarget.set(row);
  }

  protected async submitCancel() {
    const target = this.cancelTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    try {
      await cancelPrice(target.id, this.cancelReason().trim());
      this.cancelTarget.set(null);
      this.reloadTick.update((tick) => tick + 1);
      this.snackbar.info(this.t()("commercial.prices.cancelDone"));
    } finally {
      this.saving.set(false);
    }
  }

  private async load(view: string, filters: Parameters<typeof listLatestPrices>[0]) {
    this.loading.set(true);
    try {
      if (view === "latest") {
        const response = await listLatestPrices(filters);
        this.latestRows.set(response.items);
        this.meta.set({ total: response.total, page: response.page, limit: response.limit, pages: response.pages });
      } else {
        const response = await listPriceHistory(filters);
        this.historyRows.set(response.items);
        this.meta.set({ total: response.total, page: response.page, limit: response.limit, pages: response.pages });
      }
    } finally {
      this.loading.set(false);
    }
  }
}
