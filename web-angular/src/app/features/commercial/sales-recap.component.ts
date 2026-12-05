import { Component, computed, effect, inject, input, signal, untracked } from "@angular/core";

import { getSalesSummary, type CommercialQuery, type SalesGroup, type SalesSummaryRow } from "@/lib/api/commercial";
import type { PageMeta } from "@/lib/api/pagination";
import { nf } from "@/lib/format";
import { LocaleService } from "@shared/locale.service";
import { createServerPager } from "@shared/pager";
import { PaginationComponent, UiEmptyStateComponent, V2_PAGE_STYLES } from "@shared/ui";

const GROUPS: SalesGroup[] = ["producer", "campaign", "crop", "month"];

/** Totaux des ventes par producteur, campagne, culture ou mois, selon les filtres de la page. */
@Component({
  selector: "app-sales-recap",
  imports: [PaginationComponent, UiEmptyStateComponent],
  host: { class: "block" },
  styles: [V2_PAGE_STYLES],
  template: `
    <div class="flex flex-wrap items-center gap-3">
      <p class="lbl">{{ t()("commercial.ventes.recap.groupBy") }}</p>
      <div class="seg">
        @for (group of groups; track group) {
          <button type="button" [class.on]="groupBy() === group" [attr.aria-pressed]="groupBy() === group" (click)="select(group)">{{ groupLabel(group) }}</button>
        }
      </div>
    </div>
    <section class="card mt-4 overflow-x-auto">
      <table class="tbl">
        <thead>
          <tr>
            <th>{{ groupLabel(groupBy()) }}</th>
            <th class="num">{{ t()("commercial.ventes.recap.count") }}</th>
            <th class="num">{{ t()("commercial.ventes.recap.quantity") }}</th>
            <th class="num">{{ t()("commercial.ventes.recap.average") }}</th>
            <th class="num">{{ t()("commercial.ventes.recap.total") }}</th>
            <th class="num">{{ t()("commercial.ventes.recap.paid") }}</th>
            <th class="num">{{ t()("commercial.ventes.recap.receivable") }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of pager.items(); track row.key) {
            <tr>
              <td class="font-bold">{{ rowLabel(row) }}</td>
              <td class="num">{{ nf.format(row.saleCount) }}</td>
              <td class="num">{{ nf.format(row.quantityKg) }} kg</td>
              <td class="num">{{ nf.format(row.averagePriceFcfa) }} FCFA</td>
              <td class="num font-bold">{{ nf.format(row.totalFcfa) }} FCFA</td>
              <td class="num">{{ nf.format(row.paidFcfa) }} FCFA</td>
              <td class="num" [class.zero]="!row.receivableFcfa">{{ nf.format(row.receivableFcfa) }} FCFA</td>
            </tr>
          }
        </tbody>
      </table>
      @if (!pager.items().length && !loading()) {
        <ui-empty-state icon="payments" [title]="t()('commercial.ventes.recap.empty')" [description]="t()('commercial.ventes.recap.emptyHint')" />
      }
      <ui-pagination class="px-5 pb-5" [pager]="pager" />
    </section>
  `,
})
export class SalesRecapComponent {
  readonly filters = input.required<CommercialQuery>();
  readonly reloadTick = input(0);
  protected readonly t = inject(LocaleService).t;
  protected readonly nf = nf;
  protected readonly groups = GROUPS;
  protected readonly groupBy = signal<SalesGroup>("producer");
  protected readonly loading = signal(false);
  private readonly rows = signal<SalesSummaryRow[]>([]);
  private readonly meta = signal<PageMeta>({ total: 0, page: 1, limit: 20, pages: 1 });
  private readonly page = signal(1);
  private readonly limit = signal(20);
  protected readonly pager = createServerPager({ items: this.rows, meta: this.meta, page: this.page, limit: this.limit });
  private readonly filterKey = computed(() => JSON.stringify(this.filters()));

  constructor() {
    effect(() => {
      this.filterKey();
      untracked(() => this.page.set(1));
    });
    effect(() => {
      this.filterKey();
      this.reloadTick();
      void this.load(this.groupBy(), { ...untracked(this.filters), page: this.page(), limit: this.limit() });
    });
  }

  protected select(group: SalesGroup) {
    this.rows.set([]);
    this.page.set(1);
    this.groupBy.set(group);
  }

  protected groupLabel(group: SalesGroup): string {
    return this.t()(`commercial.ventes.recap.${group}` as "commercial.ventes.recap.producer");
  }

  protected rowLabel(row: SalesSummaryRow): string {
    if (!row.label) return this.t()("commercial.ventes.recap.unspecified");
    if (this.groupBy() !== "month") return row.label;
    return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${row.label}-01T00:00:00Z`));
  }

  private async load(groupBy: SalesGroup, query: CommercialQuery) {
    this.loading.set(true);
    try {
      const response = await getSalesSummary(groupBy, query);
      this.rows.set(response.items);
      this.meta.set({ total: response.total, page: response.page, limit: response.limit, pages: response.pages });
    } finally {
      this.loading.set(false);
    }
  }
}
