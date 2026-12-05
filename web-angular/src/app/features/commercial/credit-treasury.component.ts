import { Component, computed, effect, inject, input, signal, untracked } from "@angular/core";

import { getCreditTreasury, type CreditTreasuryDto, type DueInstallmentRow } from "@/lib/api/commercial";
import type { PageMeta } from "@/lib/api/pagination";
import { fmtDate, nf } from "@/lib/format";
import { LocaleService } from "@shared/locale.service";
import { createServerPager } from "@shared/pager";
import { PaginationComponent, StatCardsComponent, TONE, V2_PAGE_STYLES, type StatCard } from "@shared/ui";

/** Trésorerie des crédits : flux des 12 derniers mois et échéances à recouvrer. */
@Component({
  selector: "app-credit-treasury",
  imports: [PaginationComponent, StatCardsComponent],
  host: { class: "block" },
  styles: [
    V2_PAGE_STYLES,
    `
      h2 {
        padding: 20px 20px 8px;
        font-size: 17px;
        font-weight: 800;
      }
      .bars {
        display: grid;
        gap: 4px;
        min-width: 140px;
      }
      .bar {
        height: 7px;
        border-radius: 99px;
      }
    `,
  ],
  template: `
    <ui-stat-cards [stats]="stats()" />

    <section class="card mt-6 overflow-x-auto">
      <h2>{{ t()("commercial.credits.treasury.flows") }}</h2>
      <table class="tbl">
        <thead>
          <tr>
            <th>{{ t()("commercial.credits.treasury.month") }}</th>
            <th class="num">{{ t()("commercial.credits.treasury.granted") }}</th>
            <th class="num">{{ t()("commercial.credits.treasury.repaid") }}</th>
            <th class="num">{{ t()("commercial.credits.treasury.net") }}</th>
            <th aria-hidden="true"></th>
          </tr>
        </thead>
        <tbody>
          @for (month of months(); track month.month) {
            <tr>
              <td class="font-bold">{{ month.label }}</td>
              <td class="num" [class.zero]="!month.grantedFcfa">{{ nf.format(month.grantedFcfa) }} FCFA</td>
              <td class="num" [class.zero]="!month.repaidFcfa">{{ nf.format(month.repaidFcfa) }} FCFA</td>
              <td class="num font-bold">{{ nf.format(month.repaidFcfa - month.grantedFcfa) }} FCFA</td>
              <td aria-hidden="true">
                <div class="bars">
                  <div class="bar" style="background: var(--chart-1)" [style.width.%]="month.grantedShare"></div>
                  <div class="bar" style="background: var(--chart-2)" [style.width.%]="month.repaidShare"></div>
                </div>
              </td>
            </tr>
          }
        </tbody>
      </table>
    </section>

    <section class="card mt-6 overflow-x-auto">
      <h2>{{ t()("commercial.credits.treasury.upcoming") }}</h2>
      @if (pager.items().length) {
        <table class="tbl">
          <thead>
            <tr>
              <th>{{ t()("commercial.credits.treasury.due") }}</th>
              <th>{{ t()("commercial.credits.members.member") }}</th>
              <th>{{ t()("commercial.credits.treasury.purpose") }}</th>
              <th class="num">{{ t()("commercial.credits.treasury.amount") }}</th>
            </tr>
          </thead>
          <tbody>
            @for (part of pager.items(); track part.creditId + part.dueDate) {
              <tr>
                <td>
                  {{ fmtDate(part.dueDate) }}
                  @if (part.overdue) {
                    <span class="badge ml-2" [style.background]="tone.erreur.bg" [style.color]="tone.erreur.fg">{{ t()("commercial.credits.treasury.late") }}</span>
                  }
                </td>
                <td class="font-bold">{{ part.memberName }}</td>
                <td>{{ part.purpose }}</td>
                <td class="num">{{ nf.format(part.amountFcfa) }} FCFA</td>
              </tr>
            }
          </tbody>
        </table>
        <ui-pagination class="px-5 pb-5" [pager]="pager" />
      } @else if (!loading()) {
        <p class="sub px-5 pb-5">{{ t()("commercial.credits.treasury.noUpcoming") }}</p>
      }
    </section>
  `,
})
export class CreditTreasuryComponent {
  readonly scoopId = input("");
  readonly reloadTick = input(0);
  protected readonly t = inject(LocaleService).t;
  protected readonly nf = nf;
  protected readonly fmtDate = fmtDate;
  protected readonly tone = TONE;
  protected readonly loading = signal(false);
  private readonly treasury = signal<CreditTreasuryDto | null>(null);
  private readonly rows = signal<DueInstallmentRow[]>([]);
  private readonly meta = signal<PageMeta>({ total: 0, page: 1, limit: 20, pages: 1 });
  private readonly page = signal(1);
  private readonly limit = signal(20);
  protected readonly pager = createServerPager({ items: this.rows, meta: this.meta, page: this.page, limit: this.limit });

  protected readonly months = computed(() => {
    const months = this.treasury()?.months ?? [];
    const highest = Math.max(1, ...months.flatMap((month) => [month.grantedFcfa, month.repaidFcfa]));
    const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
    return [...months].reverse().map((month) => ({
      ...month,
      label: monthName.format(new Date(`${month.month}-01T00:00:00Z`)),
      grantedShare: (month.grantedFcfa / highest) * 100,
      repaidShare: (month.repaidFcfa / highest) * 100,
    }));
  });

  protected readonly stats = computed<StatCard[]>(() => {
    const treasury = this.treasury();
    const t = this.t();
    const money = (value: number) => `${nf.format(value)} FCFA`;
    return [
      { label: t("commercial.credits.treasury.overdue"), value: money(treasury?.overdueFcfa ?? 0), sub: "", icon: "warning", ...(treasury?.overdueFcfa ? TONE.erreur : TONE.neutre) },
      { label: t("commercial.credits.treasury.in30"), value: money(treasury?.dueIn30DaysFcfa ?? 0), sub: "", icon: "payments", ...TONE.info },
      { label: t("commercial.credits.treasury.in90"), value: money(treasury?.dueIn90DaysFcfa ?? 0), sub: "", icon: "account_balance", ...TONE.succes },
    ];
  });

  constructor() {
    effect(() => {
      this.scoopId();
      untracked(() => this.page.set(1));
    });
    effect(() => {
      this.reloadTick();
      void this.load(this.scoopId(), this.page(), this.limit());
    });
  }

  private async load(scoopId: string, page: number, limit: number) {
    this.loading.set(true);
    try {
      const response = await getCreditTreasury({ scoopId: scoopId || undefined, page, limit });
      this.treasury.set(response);
      const upcoming = response.upcoming;
      this.rows.set(upcoming.items);
      this.meta.set({ total: upcoming.total, page: upcoming.page, limit: upcoming.limit, pages: upcoming.pages });
    } finally {
      this.loading.set(false);
    }
  }
}
