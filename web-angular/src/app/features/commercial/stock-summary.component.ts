import { Component, computed, effect, inject, input, signal, untracked } from "@angular/core";

import { getStockSummary, type CommercialQuery, type StockSummaryRow } from "@/lib/api/commercial";
import type { PageMeta } from "@/lib/api/pagination";
import { nf } from "@/lib/format";
import { choiceLabel } from "@/lib/commercial-options";
import { LocaleService } from "@shared/locale.service";
import { createServerPager } from "@shared/pager";
import { PaginationComponent, UiEmptyStateComponent, V2_PAGE_STYLES } from "@shared/ui";

/** Stock disponible par type d'intrant (totaux calculés par le serveur, page par page). */
@Component({
  selector: "app-stock-summary",
  imports: [PaginationComponent, UiEmptyStateComponent],
  host: { class: "block" },
  styles: [V2_PAGE_STYLES],
  template: `
    <section class="card overflow-x-auto">
      <table class="tbl">
        <thead>
          <tr>
            <th>{{ t()("commercial.stocks.category.label") }}</th>
            <th>{{ t()("commercial.stocks.byType.item") }}</th>
            <th class="num">{{ t()("commercial.stocks.byType.lots") }}</th>
            <th class="num">{{ t()("commercial.stocks.byType.received") }}</th>
            <th class="num">{{ t()("commercial.stocks.byType.available") }}</th>
            <th class="num">{{ t()("commercial.stocks.byType.value") }}</th>
            <th class="num">{{ t()("commercial.stocks.byType.low") }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of pager.items(); track row.category + row.itemName + row.unit) {
            <tr>
              <td class="font-bold">{{ categoryLabel(row.category) }}</td>
              <td>{{ row.itemName }}</td>
              <td class="num">{{ nf.format(row.lotCount) }}</td>
              <td class="num">{{ nf.format(row.receivedQty) }} {{ row.unit }}</td>
              <td class="num font-bold">{{ nf.format(row.remainingQty) }} {{ row.unit }}</td>
              <td class="num">{{ nf.format(row.valueFcfa) }} FCFA</td>
              <td class="num" [class.zero]="!row.lowLotCount">{{ nf.format(row.lowLotCount) }}</td>
            </tr>
          }
        </tbody>
      </table>
      @if (!pager.items().length && !loading()) {
        <ui-empty-state icon="inventory_2" [title]="t()('commercial.stocks.byType.empty')" [description]="t()('commercial.stocks.byType.emptyHint')" />
      }
      <ui-pagination class="px-5 pb-5" [pager]="pager" />
    </section>
  `,
})
export class StockSummaryComponent {
  readonly filters = input.required<CommercialQuery>();
  readonly reloadTick = input(0);
  protected readonly t = inject(LocaleService).t;
  protected readonly nf = nf;
  protected readonly loading = signal(false);
  private readonly rows = signal<StockSummaryRow[]>([]);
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
      void this.load({ ...untracked(this.filters), page: this.page(), limit: this.limit() });
    });
  }

  protected categoryLabel(category: string): string {
    return choiceLabel("category", category, this.t());
  }

  private async load(query: CommercialQuery) {
    this.loading.set(true);
    try {
      const response = await getStockSummary(query);
      this.rows.set(response.items);
      this.meta.set({ total: response.total, page: response.page, limit: response.limit, pages: response.pages });
    } finally {
      this.loading.set(false);
    }
  }
}
