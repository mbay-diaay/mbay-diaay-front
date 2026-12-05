import { Component, computed, effect, inject, input, signal, untracked } from "@angular/core";

import { getSalesSummary, type CommercialQuery, type SalesSummaryRow } from "@/lib/api/commercial";
import { choiceLabel } from "@/lib/commercial-options";
import { nf } from "@/lib/format";
import { LocaleService } from "@shared/locale.service";
import { UiEmptyStateComponent, V2_PAGE_STYLES } from "@shared/ui";

/** Débouchés : volume, valeur et part de chaque circuit de commercialisation, selon les filtres de la page. */
@Component({
  selector: "app-sales-channels",
  imports: [UiEmptyStateComponent],
  host: { class: "block" },
  styles: [
    V2_PAGE_STYLES,
    `
      .track {
        height: 14px;
        border-radius: 4px;
        background: var(--v2-separateur);
        overflow: hidden;
      }
      .fill {
        height: 100%;
        border-radius: 0 4px 4px 0;
        background: var(--v2-chart-1);
      }
    `,
  ],
  template: `
    @if (hasSales()) {
      <section class="card p-5">
        <h2 class="text-[15px] font-extrabold">{{ t()("commercial.ventes.circuits.title") }}</h2>
        <ul class="mt-4 grid gap-3">
          @for (line of lines(); track line.channel) {
            <li class="grid grid-cols-[minmax(110px,220px)_1fr_56px] items-center gap-3" [title]="line.label + ' : ' + nf.format(line.totalFcfa) + ' FCFA'">
              <span class="text-[13px] font-bold">{{ line.label }}</span>
              <span class="track" aria-hidden="true"><span class="fill block" [style.width.%]="line.valueShare"></span></span>
              <span class="num text-right text-[13px] font-bold">{{ nf.format(line.valueShare) }} %</span>
            </li>
          }
        </ul>
      </section>
      <section class="card mt-4 overflow-x-auto">
        <table class="tbl">
          <thead>
            <tr>
              <th>{{ t()("commercial.ventes.circuits.circuit") }}</th>
              <th class="num">{{ t()("commercial.ventes.circuits.sales") }}</th>
              <th class="num">{{ t()("commercial.ventes.circuits.volume") }}</th>
              <th class="num">{{ t()("commercial.ventes.circuits.volumeShare") }}</th>
              <th class="num">{{ t()("commercial.ventes.circuits.value") }}</th>
              <th class="num">{{ t()("commercial.ventes.circuits.valueShare") }}</th>
              <th class="num">{{ t()("commercial.ventes.circuits.average") }}</th>
            </tr>
          </thead>
          <tbody>
            @for (line of lines(); track line.channel) {
              <tr>
                <td class="font-bold">{{ line.label }}</td>
                <td class="num">{{ nf.format(line.saleCount) }}</td>
                <td class="num">{{ nf.format(line.quantityKg) }} kg</td>
                <td class="num">{{ nf.format(line.volumeShare) }} %</td>
                <td class="num font-bold">{{ nf.format(line.totalFcfa) }} FCFA</td>
                <td class="num">{{ nf.format(line.valueShare) }} %</td>
                <td class="num">{{ nf.format(line.averagePriceFcfa) }} FCFA/kg</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    } @else if (!loading()) {
      <section class="card">
        <ui-empty-state icon="storefront" [title]="t()('commercial.ventes.circuits.empty')" [description]="t()('commercial.ventes.circuits.emptyHint')" />
      </section>
    }
  `,
})
export class SalesChannelsComponent {
  readonly filters = input.required<CommercialQuery>();
  readonly reloadTick = input(0);
  protected readonly t = inject(LocaleService).t;
  protected readonly nf = nf;
  protected readonly loading = signal(false);
  private readonly rows = signal<SalesSummaryRow[]>([]);
  protected readonly hasSales = computed(() => this.rows().length > 0);
  private readonly filterKey = computed(() => JSON.stringify(this.filters()));

  /** Les circuits utilisés (saisies libres comprises), du plus gros au plus petit. */
  protected readonly lines = computed(() => {
    const rows = this.rows();
    const totalFcfa = rows.reduce((total, row) => total + row.totalFcfa, 0);
    const totalKg = rows.reduce((total, row) => total + row.quantityKg, 0);
    const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
    return rows.map((row) => ({
      channel: row.key,
      label: choiceLabel("channel", row.key, this.t()),
      saleCount: row.saleCount,
      quantityKg: row.quantityKg,
      totalFcfa: row.totalFcfa,
      averagePriceFcfa: row.averagePriceFcfa,
      volumeShare: share(row.quantityKg, totalKg),
      valueShare: share(row.totalFcfa, totalFcfa),
    }));
  });

  constructor() {
    effect(() => {
      this.filterKey();
      this.reloadTick();
      void this.load(untracked(this.filters));
    });
  }

  private async load(query: CommercialQuery) {
    this.loading.set(true);
    try {
      this.rows.set((await getSalesSummary("channel", { ...query, page: 1, limit: 100 })).items);
    } finally {
      this.loading.set(false);
    }
  }
}
