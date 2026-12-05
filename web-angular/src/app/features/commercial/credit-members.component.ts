import { Component, computed, effect, inject, input, output, signal, untracked } from "@angular/core";

import { getCreditsByMember, type CommercialQuery, type CreditMemberRow } from "@/lib/api/commercial";
import type { PageMeta } from "@/lib/api/pagination";
import { fmtDate, nf } from "@/lib/format";
import { LocaleService } from "@shared/locale.service";
import { createServerPager } from "@shared/pager";
import { StoreService } from "@shared/store.service";
import { PaginationComponent, TONE, UiEmptyStateComponent, V2_PAGE_STYLES } from "@shared/ui";

/** Situation de chaque membre : crédits cumulés et retards. Un clic ouvre ses crédits. */
@Component({
  selector: "app-credit-members",
  imports: [PaginationComponent, UiEmptyStateComponent],
  host: { class: "block" },
  styles: [V2_PAGE_STYLES],
  template: `
    <section class="card overflow-x-auto">
      <table class="tbl">
        <thead>
          <tr>
            <th>{{ t()("commercial.credits.members.member") }}</th>
            <th>{{ t()("commercial.credits.members.scoop") }}</th>
            <th class="num">{{ t()("commercial.credits.members.count") }}</th>
            <th class="num">{{ t()("commercial.credits.members.granted") }}</th>
            <th class="num">{{ t()("commercial.credits.members.repaid") }}</th>
            <th class="num">{{ t()("commercial.credits.members.remaining") }}</th>
            <th>{{ t()("commercial.credits.members.next") }}</th>
            <th>{{ t()("apercu.col.state") }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of pager.items(); track row.scoopId + row.memberId) {
            <tr class="cursor-pointer" tabindex="0" (click)="memberSelected.emit(row.memberName)" (keydown.enter)="memberSelected.emit(row.memberName)">
              <td class="font-bold">{{ row.memberName }}</td>
              <td>{{ scoopName(row.scoopId) }}</td>
              <td class="num">{{ nf.format(row.creditCount) }}</td>
              <td class="num">{{ nf.format(row.grantedFcfa) }} FCFA</td>
              <td class="num">{{ nf.format(row.repaidFcfa) }} FCFA</td>
              <td class="num font-bold">{{ nf.format(row.remainingFcfa) }} FCFA</td>
              <td>{{ row.nextDueAt ? fmtDate(row.nextDueAt) : "—" }}</td>
              <td>
                @if (row.overdueCount) {
                  <span class="badge" [style.background]="tone.erreur.bg" [style.color]="tone.erreur.fg">{{ t()("commercial.credits.members.overdue") }} · {{ row.overdueCount }}</span>
                } @else if (row.remainingFcfa) {
                  <span class="badge" [style.background]="tone.info.bg" [style.color]="tone.info.fg">{{ t()("commercial.credits.members.upToDate") }}</span>
                } @else {
                  <span class="badge" [style.background]="tone.succes.bg" [style.color]="tone.succes.fg">{{ t()("commercial.credits.members.settled") }}</span>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
      @if (!pager.items().length && !loading()) {
        <ui-empty-state icon="group" [title]="t()('commercial.credits.members.empty')" [description]="t()('commercial.credits.members.emptyHint')" />
      }
      <ui-pagination class="px-5 pb-5" [pager]="pager" />
    </section>
  `,
})
export class CreditMembersComponent {
  readonly filters = input.required<CommercialQuery>();
  readonly reloadTick = input(0);
  readonly memberSelected = output<string>();
  private readonly store = inject(StoreService);
  protected readonly t = inject(LocaleService).t;
  protected readonly nf = nf;
  protected readonly fmtDate = fmtDate;
  protected readonly tone = TONE;
  protected readonly loading = signal(false);
  private readonly rows = signal<CreditMemberRow[]>([]);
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

  protected scoopName(scoopId: string): string {
    return this.store.state().scoops.find((scoop) => scoop.id === scoopId)?.name ?? scoopId;
  }

  private async load(query: CommercialQuery) {
    this.loading.set(true);
    try {
      const response = await getCreditsByMember(query);
      this.rows.set(response.items);
      this.meta.set({ total: response.total, page: response.page, limit: response.limit, pages: response.pages });
    } finally {
      this.loading.set(false);
    }
  }
}
