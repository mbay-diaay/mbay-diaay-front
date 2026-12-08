import { Component, computed, effect, inject, input, signal, untracked } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { ChartConfiguration } from "chart.js";

import { getCreditTreasury, getSalesSummary } from "@/lib/api/commercial";
import { getLoansSummary, getOperatingAccount, type LoansSummaryDto, type OperatingAccountDto, type OperatingLine } from "@/lib/api/finance";
import { nf } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { LocaleService } from "@shared/locale.service";
import { StoreService } from "@shared/store.service";
import {
  IconComponent,
  SelectComponent,
  UiChartComponent,
  UiLoadingComponent,
  UiRingComponent,
  V2_PAGE_STYLES,
  type IconName,
  type RingSegment,
  type SelectOption,
} from "@shared/ui";

const YEARS_SHOWN = 5;
const money = (value: number) => `${nf.format(value)} FCFA`;
const percentOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** Recettes et dépenses du compte d'exploitation, avec la couleur de chacune (jetons de la charte). */
const REVENUE_PARTS: { line: OperatingLine; color: string }[] = [
  { line: "harvestSales", color: "var(--v2-foret)" },
  { line: "inputSales", color: "var(--v2-citron-presse)" },
  { line: "otherIncome", color: "var(--chart-3)" },
];
const EXPENSE_PARTS: { line: OperatingLine; color: string }[] = [
  { line: "harvestPurchases", color: "var(--v2-terre)" },
  { line: "inputPurchases", color: "var(--v2-soleil)" },
  { line: "loanRepayments", color: "var(--chart-3)" },
  { line: "otherExpenses", color: "var(--v2-gris-trait)" },
];

type LegendRow = { label: string; value: number; percent: number; color: string };
type SalesFigures = { count: number; total: number; paid: number; receivable: number };

/**
 * Tableau de bord financier d'UNE coopérative (onglet « Finances » de sa fiche).
 * Une carte par sujet : résultat, d'où vient l'argent, où il va, mois par mois, ventes, crédits aux membres,
 * emprunts. Chaque carte n'apparaît qu'avec le droit correspondant ; les chiffres viennent de l'API, filtrés
 * sur la coopérative affichée (le serveur refuse toute autre coopérative hors du périmètre du compte).
 */
@Component({
  selector: "app-coop-finance-overview",
  imports: [RouterLink, IconComponent, SelectComponent, UiChartComponent, UiLoadingComponent, UiRingComponent],
  styles: [
    V2_PAGE_STYLES,
    `
      .hero {
        border-radius: 24px;
        background: var(--v2-foret);
        color: var(--v2-blanc);
      }
      .hero .muted {
        color: color-mix(in oklab, var(--v2-blanc) 72%, transparent);
      }
      .bar-track {
        height: 12px;
        border-radius: 999px;
        background: color-mix(in oklab, var(--v2-blanc) 14%, transparent);
        overflow: hidden;
      }
      .bar-fill {
        height: 100%;
        border-radius: 999px;
        transition: width 0.6s cubic-bezier(0.32, 0.72, 0, 1);
      }
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border-radius: 999px;
        padding: 4px 12px;
        font-size: 13px;
        font-weight: 800;
      }
      .dot {
        width: 10px;
        height: 10px;
        border-radius: 999px;
        flex-shrink: 0;
      }
      .big {
        font-size: 22px;
        font-weight: 800;
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums;
      }
      .head-icon {
        display: grid;
        width: 40px;
        height: 40px;
        place-items: center;
        border-radius: 12px;
        flex-shrink: 0;
      }
      .link {
        font-size: 13px;
        font-weight: 800;
        color: var(--v2-foret);
      }
      .link:hover {
        text-decoration: underline;
      }
      @media (prefers-reduced-motion: reduce) {
        .bar-fill {
          transition: none;
        }
      }
    `,
  ],
  template: `
    <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
      <p class="sub max-w-2xl">{{ t()("coopFinance.intro") }}</p>
      <ui-select variant="compact" leadingIcon="calendar_month" [label]="t()('operating.year')" [options]="yearOptions()" [value]="year()" (valueChange)="year.set($event)" />
    </div>

    @if (loading()) {
      <ui-loading />
    } @else {
      @if (canFinance()) {
        @if (account(); as data) {
          <!-- Résultat de l'année -->
          <section class="hero mt-4 grid gap-6 p-6 sm:p-8 lg:grid-cols-[1fr_1.3fr] lg:items-center">
            <div>
              <p class="mono muted">{{ t()("coopFinance.result.title", { year: year() }) }}</p>
              <p class="mt-2 text-[40px] leading-none font-extrabold tracking-[-0.03em] tabular-nums">{{ money(data.yearTotal.resultFcfa) }}</p>
              <div class="mt-4 flex flex-wrap items-center gap-2">
                <span class="pill" [style.background]="profit() ? 'var(--v2-citron)' : 'var(--v2-erreur-bg)'" [style.color]="profit() ? 'var(--v2-foret)' : 'var(--v2-erreur-fg)'">
                  {{ profit() ? t()("operating.profit") : t()("operating.loss") }}
                </span>
                @if (data.yearTotal.marginPercent !== null) {
                  <span class="pill" style="background: color-mix(in oklab, var(--v2-blanc) 14%, transparent)">{{ t()("coopFinance.result.margin", { value: data.yearTotal.marginPercent }) }}</span>
                }
              </div>
              <p class="muted mt-4 text-[13px]">{{ t()("coopFinance.result.hint") }}</p>
            </div>
            <div class="space-y-5">
              <div>
                <div class="flex items-baseline justify-between gap-3">
                  <span class="font-bold">{{ t()("operating.total.revenue") }}</span>
                  <span class="text-[18px] font-extrabold tabular-nums">{{ money(data.yearTotal.revenueFcfa) }}</span>
                </div>
                <div class="bar-track mt-2"><div class="bar-fill" style="background: var(--v2-citron)" [style.width.%]="barWidth(data.yearTotal.revenueFcfa)"></div></div>
              </div>
              <div>
                <div class="flex items-baseline justify-between gap-3">
                  <span class="font-bold">{{ t()("operating.total.expense") }}</span>
                  <span class="text-[18px] font-extrabold tabular-nums">{{ money(data.yearTotal.expenseFcfa) }}</span>
                </div>
                <div class="bar-track mt-2"><div class="bar-fill" style="background: var(--v2-soleil)" [style.width.%]="barWidth(data.yearTotal.expenseFcfa)"></div></div>
              </div>
              <a class="inline-flex items-center gap-1 text-[13px] font-extrabold" style="color: var(--v2-citron)" routerLink="/dashboard/compte-cooperative" [queryParams]="{ scoop: scoopId() }">
                {{ t()("coopFinance.more") }} <ui-icon name="arrow_forward" [size]="16" />
              </a>
            </div>
          </section>

          <!-- D'où vient l'argent / Où va l'argent -->
          <div class="mt-4 grid gap-4 lg:grid-cols-2">
            @for (block of breakdowns(); track block.key) {
              <section class="card p-6">
                <div class="flex items-center gap-3">
                  <span class="head-icon" [style.background]="block.iconBg" [style.color]="block.iconFg"><ui-icon [name]="block.icon" [size]="20" /></span>
                  <div>
                    <h3 class="text-[16px] font-extrabold">{{ block.title }}</h3>
                    <p class="sub">{{ block.hint }}</p>
                  </div>
                </div>
                <div class="mt-5 flex flex-col items-center gap-6 sm:flex-row">
                  <ui-ring [segments]="block.segments" [size]="160" [thickness]="16">
                    <p class="text-[11px] font-bold" style="color: var(--v2-gris-texte)">{{ t()("coopFinance.total") }}</p>
                    <p class="text-[15px] font-extrabold tabular-nums">{{ compact(block.total) }}</p>
                  </ui-ring>
                  @if (block.total > 0) {
                    <ul class="w-full flex-1 space-y-3">
                      @for (row of block.rows; track row.label) {
                        <li class="flex items-center gap-3">
                          <span class="dot" [style.background]="row.color"></span>
                          <span class="min-w-0 flex-1 text-[14px] font-semibold">{{ row.label }}</span>
                          <span class="text-[14px] font-extrabold tabular-nums">{{ money(row.value) }}</span>
                          <span class="sub w-11 text-right tabular-nums">{{ row.percent }} %</span>
                        </li>
                      }
                    </ul>
                  } @else {
                    <p class="sub flex-1">{{ t()("coopFinance.none") }}</p>
                  }
                </div>
              </section>
            }
          </div>

          <!-- Mois par mois -->
          <section class="card mt-4 p-6">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="head-icon" style="background: var(--v2-sauge); color: var(--v2-foret)"><ui-icon name="analytics" [size]="20" /></span>
                <div>
                  <h3 class="text-[16px] font-extrabold">{{ t()("coopFinance.months.title") }}</h3>
                  <p class="sub">{{ t()("coopFinance.months.hint") }}</p>
                </div>
              </div>
              <div class="flex items-center gap-4 text-[13px] font-semibold">
                <span class="flex items-center gap-2"><span class="dot" style="background: var(--v2-vert-pousse)"></span>{{ t()("operating.total.revenue") }}</span>
                <span class="flex items-center gap-2"><span class="dot" style="background: var(--v2-soleil)"></span>{{ t()("operating.total.expense") }}</span>
              </div>
            </div>
            <div class="mt-4 h-64">
              <ui-chart type="bar" [data]="monthsChart()" [options]="monthsOptions" />
            </div>
          </section>
        } @else {
          <p class="card sub mt-4 p-6">{{ t()("coopFinance.unavailable") }}</p>
        }
      }

      <!-- Ventes, crédits aux membres, emprunts -->
      <div class="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        @if (canSales()) {
          <section class="card flex flex-col p-6">
            <div class="flex items-center gap-3">
              <span class="head-icon" style="background: var(--v2-succes-bg); color: var(--v2-succes-fg)"><ui-icon name="storefront" [size]="20" /></span>
              <div>
                <h3 class="text-[16px] font-extrabold">{{ t()("nav.item.ventes") }}</h3>
                <p class="sub">{{ t()("coopFinance.sales.hint", { count: sales().count }) }}</p>
              </div>
            </div>
            <div class="mt-5 flex items-center gap-5">
              <ui-ring [segments]="salesRing()" [total]="sales().total" [size]="120" [thickness]="14">
                <p class="text-[20px] font-extrabold tabular-nums">{{ percent(sales().paid, sales().total) }} %</p>
                <p class="text-[10px] font-bold" style="color: var(--v2-gris-texte)">{{ t()("coopFinance.sales.paidShort") }}</p>
              </ui-ring>
              <dl class="min-w-0"><div><dt class="sub">{{ t()("coopFinance.sales.total") }}</dt><dd class="big">{{ money(sales().total) }}</dd></div></dl>
            </div>
            <dl class="mt-4 space-y-2 text-[13px]">
              <div class="flex items-center gap-2 border-t pt-2" style="border-color: var(--v2-separateur)"><span class="dot" style="background: var(--v2-vert-pousse)"></span><dt class="flex-1">{{ t()("coopFinance.sales.paid") }}</dt><dd class="font-extrabold tabular-nums">{{ money(sales().paid) }}</dd></div>
                <div class="flex items-center gap-2 border-t pt-2" style="border-color: var(--v2-separateur)"><span class="dot" style="background: var(--v2-soleil)"></span><dt class="flex-1">{{ t()("coopFinance.sales.receivable") }}</dt><dd class="font-extrabold tabular-nums">{{ money(sales().receivable) }}</dd></div>
              </dl>
            <a class="link mt-auto pt-5" routerLink="/dashboard/ventes" [queryParams]="{ scoop: scoopId() }">{{ t()("coopFinance.salesMore") }}</a>
          </section>
        }

        @if (canFinance() && account(); as data) {
          <section class="card flex flex-col p-6">
            <div class="flex items-center gap-3">
              <span class="head-icon" style="background: var(--v2-info-bg); color: var(--v2-info-fg)"><ui-icon name="credit_score" [size]="20" /></span>
              <div>
                <h3 class="text-[16px] font-extrabold">{{ t()("coopFinance.credits.title") }}</h3>
                <p class="sub">{{ t()("coopFinance.credits.hint") }}</p>
              </div>
            </div>
            <div class="mt-5 flex items-center gap-5">
              <ui-ring [segments]="creditsRing()" [total]="data.membersCreditsBalanceFcfa" [size]="120" [thickness]="14">
                <p class="text-[20px] font-extrabold tabular-nums">{{ percent(overdue(), data.membersCreditsBalanceFcfa) }} %</p>
                <p class="text-[10px] font-bold" style="color: var(--v2-gris-texte)">{{ t()("coopFinance.credits.lateShort") }}</p>
              </ui-ring>
              <dl class="min-w-0"><div><dt class="sub">{{ t()("coopFinance.credits.balance") }}</dt><dd class="big">{{ money(data.membersCreditsBalanceFcfa) }}</dd></div></dl>
            </div>
            <dl class="mt-4 space-y-2 text-[13px]">
              <div class="flex items-center gap-2 border-t pt-2" style="border-color: var(--v2-separateur)"><span class="dot" style="background: var(--chart-3)"></span><dt class="flex-1">{{ t()("coopFinance.credits.onTime") }}</dt><dd class="font-extrabold tabular-nums">{{ money(onTime()) }}</dd></div>
                <div class="flex items-center gap-2 border-t pt-2" style="border-color: var(--v2-separateur)"><span class="dot" style="background: var(--v2-erreur-fg)"></span><dt class="flex-1">{{ t()("coopFinance.credits.overdue") }}</dt><dd class="font-extrabold tabular-nums" [style.color]="overdue() > 0 ? 'var(--v2-erreur-fg)' : null">{{ money(overdue()) }}</dd></div>
              </dl>
            <a class="link mt-auto pt-5" routerLink="/dashboard/credits" [queryParams]="{ scoop: scoopId() }">{{ t()("coopFinance.credits.more") }}</a>
          </section>

          <section class="card flex flex-col p-6">
            <div class="flex items-center gap-3">
              <span class="head-icon" style="background: var(--v2-attente-bg); color: var(--v2-attente-fg)"><ui-icon name="account_balance" [size]="20" /></span>
              <div>
                <h3 class="text-[16px] font-extrabold">{{ t()("coopFinance.loans.title") }}</h3>
                <p class="sub">{{ t()("coopFinance.loans.hint", { count: loans().count }) }}</p>
              </div>
            </div>
            <div class="mt-5 flex items-center gap-5">
              <ui-ring [segments]="loansRing()" [total]="loans().dueFcfa" [size]="120" [thickness]="14">
                <p class="text-[20px] font-extrabold tabular-nums">{{ percent(loans().repaidFcfa, loans().dueFcfa) }} %</p>
                <p class="text-[10px] font-bold" style="color: var(--v2-gris-texte)">{{ t()("coopFinance.loans.repaidShort") }}</p>
              </ui-ring>
              <dl class="min-w-0"><div><dt class="sub">{{ t()("coopFinance.loans.balance") }}</dt><dd class="big">{{ money(loans().balanceFcfa) }}</dd></div></dl>
            </div>
            <dl class="mt-4 space-y-2 text-[13px]">
              <div class="flex items-center gap-2 border-t pt-2" style="border-color: var(--v2-separateur)"><span class="dot" style="background: var(--v2-vert-pousse)"></span><dt class="flex-1">{{ t()("coopFinance.loans.repaid") }}</dt><dd class="font-extrabold tabular-nums">{{ money(loans().repaidFcfa) }}</dd></div>
                <div class="flex items-center gap-2 border-t pt-2" style="border-color: var(--v2-separateur)"><span class="dot" style="background: var(--v2-separateur); outline: 1px solid var(--v2-gris-trait)"></span><dt class="flex-1">{{ t()("coopFinance.loans.borrowed") }}</dt><dd class="font-extrabold tabular-nums">{{ money(loans().borrowedFcfa) }}</dd></div>
              </dl>
            <a class="link mt-auto pt-5" routerLink="/dashboard/emprunts" [queryParams]="{ scoop: scoopId() }">{{ t()("coopFinance.loans.more") }}</a>
          </section>
        }
      </div>
    }
  `,
})
export class CoopFinanceOverviewComponent {
  readonly scoopId = input.required<string>();

  protected readonly t = inject(LocaleService).t;
  private readonly store = inject(StoreService);

  private readonly currentYear = new Date().getFullYear();
  protected readonly year = signal(String(this.currentYear));
  protected readonly yearOptions = computed<SelectOption[]>(() =>
    Array.from({ length: YEARS_SHOWN }, (_, index) => String(this.currentYear - index)).map((value) => ({ value, label: value })),
  );

  protected readonly canFinance = computed(() => this.store.can("finance.read"));
  protected readonly canSales = computed(() => this.store.can("sales.read"));
  private readonly canCredits = computed(() => this.store.can("credit.read"));

  protected readonly loading = signal(false);
  protected readonly account = signal<OperatingAccountDto | null>(null);
  protected readonly loans = signal<LoansSummaryDto>({ count: 0, borrowedFcfa: 0, dueFcfa: 0, repaidFcfa: 0, balanceFcfa: 0 });
  protected readonly overdue = signal(0);
  protected readonly sales = signal<SalesFigures>({ count: 0, total: 0, paid: 0, receivable: 0 });

  protected readonly money = money;
  protected readonly percent = percentOf;

  protected readonly profit = computed(() => (this.account()?.yearTotal.resultFcfa ?? 0) >= 0);
  protected readonly onTime = computed(() => Math.max((this.account()?.membersCreditsBalanceFcfa ?? 0) - this.overdue(), 0));

  protected readonly breakdowns = computed(() => {
    const data = this.account();
    if (!data) return [];
    const build = (parts: { line: OperatingLine; color: string }[]) => {
      const total = parts.reduce((sum, part) => sum + (data.yearTotal.lines[part.line] ?? 0), 0);
      const rows: LegendRow[] = parts.map((part) => {
        const value = data.yearTotal.lines[part.line] ?? 0;
        return { label: this.t()(`operating.line.${part.line}` as MessageKey), value, percent: percentOf(value, total), color: part.color };
      });
      const segments: RingSegment[] = rows.map((row) => ({ value: row.value, color: row.color }));
      return { total, rows, segments };
    };
    return [
      {
        key: "in",
        title: this.t()("coopFinance.in.title"),
        hint: this.t()("coopFinance.in.hint"),
        icon: "payments" as IconName,
        iconBg: "var(--v2-succes-bg)",
        iconFg: "var(--v2-succes-fg)",
        ...build(REVENUE_PARTS),
      },
      {
        key: "out",
        title: this.t()("coopFinance.out.title"),
        hint: this.t()("coopFinance.out.hint"),
        icon: "sell" as IconName,
        iconBg: "var(--v2-attente-bg)",
        iconFg: "var(--v2-attente-fg)",
        ...build(EXPENSE_PARTS),
      },
    ];
  });

  protected readonly salesRing = computed<RingSegment[]>(() => [
    { value: this.sales().paid, color: "var(--v2-vert-pousse)" },
    { value: this.sales().receivable, color: "var(--v2-soleil)" },
  ]);
  protected readonly creditsRing = computed<RingSegment[]>(() => [
    { value: this.onTime(), color: "var(--chart-3)" },
    { value: this.overdue(), color: "var(--v2-erreur-fg)" },
  ]);
  protected readonly loansRing = computed<RingSegment[]>(() => [{ value: this.loans().repaidFcfa, color: "var(--v2-vert-pousse)" }]);

  protected readonly monthsChart = computed<ChartConfiguration["data"]>(() => {
    const months = this.account()?.months ?? [];
    return {
      labels: months.map((month) => this.monthLabel(month.period)),
      datasets: [
        { label: this.t()("operating.total.revenue"), data: months.map((month) => month.revenueFcfa), backgroundColor: "var(--v2-vert-pousse)", borderRadius: 6, maxBarThickness: 18 },
        { label: this.t()("operating.total.expense"), data: months.map((month) => month.expenseFcfa), backgroundColor: "var(--v2-soleil)", borderRadius: 6, maxBarThickness: 18 },
      ],
    };
  });
  protected readonly monthsOptions: ChartConfiguration["options"] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (item) => `${item.dataset.label} : ${money(Number(item.raw) || 0)}` } },
    },
    scales: {
      x: { grid: { display: false } },
      y: { beginAtZero: true, ticks: { callback: (value) => this.compact(Number(value)) } },
    },
  };

  constructor() {
    effect(() => {
      const scoopId = this.scoopId();
      const year = Number(this.year());
      if (scoopId) untracked(() => void this.load(scoopId, year));
    });
  }

  /** Largeur d'une barre recettes/dépenses : la plus grande des deux occupe toute la ligne. */
  protected barWidth(value: number): number {
    const data = this.account()?.yearTotal;
    const largest = Math.max(data?.revenueFcfa ?? 0, data?.expenseFcfa ?? 0);
    return largest > 0 ? Math.max((value / largest) * 100, value > 0 ? 2 : 0) : 0;
  }

  /** Montant court pour les axes et le centre des anneaux : 1,2 M ; 850 k. */
  protected compact(value: number): string {
    const absolute = Math.abs(value);
    if (absolute >= 1_000_000) return `${nf.format(Math.round(value / 100_000) / 10)} M`;
    if (absolute >= 1_000) return `${nf.format(Math.round(value / 1_000))} k`;
    return nf.format(value);
  }

  private monthLabel(period: string): string {
    const [yearPart, monthPart] = period.split("-");
    if (!monthPart) return period;
    return new Date(Number(yearPart), Number(monthPart) - 1, 1).toLocaleDateString("fr-FR", { month: "short" });
  }

  private async load(scoopId: string, year: number): Promise<void> {
    this.loading.set(true);
    const stillCurrent = () => this.scoopId() === scoopId && Number(this.year()) === year;
    const [account, loans, treasury, salesPage] = await Promise.all([
      this.canFinance() ? getOperatingAccount({ scoopId, year }).catch(() => null) : Promise.resolve(null),
      this.canFinance() ? getLoansSummary({ scoopId }).catch(() => null) : Promise.resolve(null),
      this.canCredits() ? getCreditTreasury({ scoopId }).catch(() => null) : Promise.resolve(null),
      this.canSales()
        ? getSalesSummary("month", { scoopId, fromDate: `${year}-01-01`, toDate: `${year}-12-31`, limit: 100 }).catch(() => null)
        : Promise.resolve(null),
    ]);
    if (!stillCurrent()) return;
    this.account.set(account);
    this.loans.set(loans ?? { count: 0, borrowedFcfa: 0, dueFcfa: 0, repaidFcfa: 0, balanceFcfa: 0 });
    this.overdue.set(treasury?.overdueFcfa ?? 0);
    this.sales.set(
      (salesPage?.items ?? []).reduce<SalesFigures>(
        (sum, row) => ({ count: sum.count + row.saleCount, total: sum.total + row.totalFcfa, paid: sum.paid + row.paidFcfa, receivable: sum.receivable + row.receivableFcfa }),
        { count: 0, total: 0, paid: 0, receivable: 0 },
      ),
    );
    this.loading.set(false);
  }
}
