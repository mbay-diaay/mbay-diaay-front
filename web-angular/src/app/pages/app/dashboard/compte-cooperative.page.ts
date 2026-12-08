import { Component, computed, effect, inject, signal, untracked } from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";

import { isApiMode } from "@/lib/api/config";
import { getOperatingAccount, type OperatingAccountDto, type OperatingLine, type OperatingPeriodDto } from "@/lib/api/finance";
import { nf } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { AppShellComponent } from "@shared/app-shell.component";
import { LocaleService } from "@shared/locale.service";
import { StoreService } from "@shared/store.service";
import { SelectComponent, StatCardsComponent, TONE, UiEmptyComponent, UiLoadingComponent, UiPageHeaderComponent, V2_PAGE_STYLES, type SelectOption, type StatCard } from "@shared/ui";

import { injectOwners } from "../../../features/agronomy/owners";
import { PageTabsComponent, type PageTab } from "../../../features/commercial/page-tabs.component";

const fcfa = (value: number) => `${nf.format(value)} FCFA`;
const YEARS_SHOWN = 5;

const REVENUE: OperatingLine[] = ["harvestSales", "inputSales", "otherIncome"];
const EXPENSE: OperatingLine[] = ["harvestPurchases", "inputPurchases", "loanRepayments", "otherExpenses"];
/** Écran où se saisit chaque ligne : le compte ne se remplit jamais à la main. */
const WHERE: Record<OperatingLine, string> = {
  harvestSales: "/dashboard/ventes",
  inputSales: "/dashboard/stocks",
  otherIncome: "/dashboard/finances",
  harvestPurchases: "/dashboard/achats-recolte",
  inputPurchases: "/dashboard/stocks",
  loanRepayments: "/dashboard/emprunts",
  otherExpenses: "/dashboard/finances",
};

type LineRow = { line: OperatingLine; label: string; amount: number; link: string; linkLabel: string };

/** Compte d'exploitation de la coopérative : recettes, dépenses et bénéfice, par mois et par année. */
@Component({
  selector: "app-compte-cooperative-page",
  imports: [AppShellComponent, UiLoadingComponent, PageTabsComponent, RouterLink, SelectComponent, StatCardsComponent, UiEmptyComponent, UiPageHeaderComponent],
  styles: [V2_PAGE_STYLES],
  template: `
    <app-shell perm="finance.read" [area]="t()('nav.item.operating')">
      <ui-page-header [title]="t()('nav.item.operating')" [description]="t()('operating.description')" />

      @if (apiMode) {
        <section class="card mt-6 p-5" aria-labelledby="operating-how">
          <h2 id="operating-how" class="font-bold">{{ t()("operating.how.title") }}</h2>
          <ul class="sub mt-2 grid gap-1">
            <li>{{ t()("operating.how.revenue") }}</li>
            <li>{{ t()("operating.how.expense") }}</li>
            <li>{{ t()("operating.how.result") }}</li>
            <li>{{ t()("operating.how.excluded") }}</li>
          </ul>
        </section>

        <div class="toolbar card mt-4">
          <ui-select variant="compact" leadingIcon="payments" [label]="t()('operating.year')" [options]="yearOptions()" [value]="year()" (valueChange)="setYear($event)" />
          @if (owners.canFilter()) {
            <ui-select variant="compact" leadingIcon="apartment" [label]="t()('agro.owner.cooperative')" [options]="owners.filterOptions()" [value]="scoopFilter()" [highlight]="!!scoopFilter()" (valueChange)="setScoop($event)" />
          }
        </div>

        <ui-stat-cards class="rise mt-4" [stats]="stats()" />

        <app-page-tabs class="mt-6" [label]="t()('operating.tab.label')" [tabs]="tabs()" [value]="view()" (valueChange)="view.set($event)" />

        <section class="card mt-4 overflow-x-auto">
          @if (loading()) {
            <ui-loading />
          }
          @if (view() === "detail") {
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ t()("operating.col.line") }}</th>
                  <th class="num">{{ t()("operating.col.amount") }}</th>
                  <th>{{ t()("operating.col.where") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr><th colspan="3" class="sub">{{ t()("operating.section.revenue") }}</th></tr>
                @for (row of revenueRows(); track row.line) {
                  <tr>
                    <td>{{ row.label }}</td>
                    <td class="num">{{ nf.format(row.amount) }}</td>
                    <td><a [routerLink]="row.link" class="link">{{ row.linkLabel }}</a></td>
                  </tr>
                }
                <tr><td class="font-bold">{{ t()("operating.total.revenue") }}</td><td class="num font-bold">{{ nf.format(current().revenueFcfa) }}</td><td></td></tr>
                <tr><th colspan="3" class="sub">{{ t()("operating.section.expense") }}</th></tr>
                @for (row of expenseRows(); track row.line) {
                  <tr>
                    <td>{{ row.label }}</td>
                    <td class="num">{{ nf.format(row.amount) }}</td>
                    <td><a [routerLink]="row.link" class="link">{{ row.linkLabel }}</a></td>
                  </tr>
                }
                <tr><td class="font-bold">{{ t()("operating.total.expense") }}</td><td class="num font-bold">{{ nf.format(current().expenseFcfa) }}</td><td></td></tr>
                <tr>
                  <td class="font-bold">{{ current().resultFcfa >= 0 ? t()("operating.profit") : t()("operating.loss") }}</td>
                  <td class="num font-bold" [style.color]="current().resultFcfa >= 0 ? tone.succes.fg : tone.erreur.fg">{{ nf.format(current().resultFcfa) }}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          } @else {
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ view() === "months" ? t()("finance.summary.month") : t()("operating.year") }}</th>
                  <th class="num">{{ t()("operating.total.revenue") }}</th>
                  <th class="num">{{ t()("operating.total.expense") }}</th>
                  <th class="num">{{ t()("operating.col.result") }}</th>
                  <th class="num">{{ t()("operating.col.margin") }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of periods(); track row.period) {
                  <tr>
                    <td class="font-bold">{{ periodLabel(row.period) }}</td>
                    <td class="num">{{ nf.format(row.revenueFcfa) }}</td>
                    <td class="num">{{ nf.format(row.expenseFcfa) }}</td>
                    <td class="num font-bold" [style.color]="row.resultFcfa < 0 ? tone.erreur.fg : null">{{ nf.format(row.resultFcfa) }}</td>
                    <td class="num">{{ row.marginPercent === null ? "—" : row.marginPercent + " %" }}</td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </section>

        <section class="card mt-4 p-5" aria-labelledby="operating-position">
          <h2 id="operating-position" class="font-bold">{{ t()("operating.position.title") }}</h2>
          <div class="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <p class="sub">{{ t()("operating.position.loans") }}</p>
              <p class="font-bold">{{ fcfa(account()?.loansBalanceFcfa ?? 0) }}</p>
              <a routerLink="/dashboard/emprunts" class="link">{{ t()("operating.position.seeLoans") }}</a>
            </div>
            <div>
              <p class="sub">{{ t()("operating.position.credits") }}</p>
              <p class="font-bold">{{ fcfa(account()?.membersCreditsBalanceFcfa ?? 0) }}</p>
              <a routerLink="/dashboard/credits" class="link">{{ t()("operating.position.seeCredits") }}</a>
            </div>
          </div>
        </section>
      } @else {
        <div class="surface"><ui-empty>{{ t()("commercial.empty") }}</ui-empty></div>
      }
    </app-shell>
  `,
})
export default class CompteCooperativePage {
  protected readonly store = inject(StoreService);
  protected readonly t = inject(LocaleService).t;
  protected readonly apiMode = isApiMode();
  protected readonly nf = nf;
  protected readonly fcfa = fcfa;
  protected readonly tone = TONE;
  protected readonly owners = injectOwners();

  private readonly currentYear = new Date().getFullYear();
  protected readonly year = signal(String(this.currentYear));
  private readonly route = inject(ActivatedRoute);
  protected readonly scoopFilter = signal(this.route.snapshot.queryParamMap.get("scoop") ?? "");
  protected readonly view = signal("detail");
  protected readonly account = signal<OperatingAccountDto | null>(null);
  protected readonly loading = signal(false);

  protected readonly yearOptions = computed<SelectOption[]>(() =>
    Array.from({ length: YEARS_SHOWN }, (_, index) => String(this.currentYear - index)).map((value) => ({ value, label: value })),
  );
  protected readonly tabs = computed<PageTab[]>(() => [
    { value: "detail", label: this.t()("operating.tab.detail") },
    { value: "months", label: this.t()("operating.tab.months") },
    { value: "years", label: this.t()("operating.tab.years") },
  ]);

  protected readonly current = computed<OperatingPeriodDto>(
    () => this.account()?.yearTotal ?? { period: this.year(), lines: this.emptyLines(), revenueFcfa: 0, expenseFcfa: 0, resultFcfa: 0, marginPercent: null },
  );
  protected readonly periods = computed<OperatingPeriodDto[]>(() => (this.view() === "months" ? (this.account()?.months ?? []) : (this.account()?.years ?? [])));

  protected readonly stats = computed<StatCard[]>(() => {
    const data = this.current();
    const profit = data.resultFcfa >= 0;
    return [
      { label: this.t()("operating.total.revenue"), value: fcfa(data.revenueFcfa), sub: this.t()("operating.stat.revenueHint"), icon: "payments", ...TONE.succes },
      { label: this.t()("operating.total.expense"), value: fcfa(data.expenseFcfa), sub: this.t()("operating.stat.expenseHint"), icon: "sell", ...TONE.attente },
      { label: profit ? this.t()("operating.profit") : this.t()("operating.loss"), value: fcfa(data.resultFcfa), sub: "", icon: "account_balance_wallet", ...(profit ? TONE.info : TONE.erreur) },
      { label: this.t()("operating.col.margin"), value: data.marginPercent === null ? "—" : `${data.marginPercent} %`, sub: this.t()("operating.stat.marginHint"), icon: "analytics", bg: "", fg: "" },
    ];
  });

  protected readonly revenueRows = computed(() => this.rowsOf(REVENUE));
  protected readonly expenseRows = computed(() => this.rowsOf(EXPENSE));

  constructor() {
    effect(() => {
      if (!this.apiMode) return;
      const request = { year: Number(this.year()), scoopId: this.scoopFilter() };
      untracked(() => void this.load(request));
    });
  }

  private emptyLines(): Record<OperatingLine, number> {
    return Object.fromEntries([...REVENUE, ...EXPENSE].map((line) => [line, 0])) as Record<OperatingLine, number>;
  }

  private rowsOf(lines: OperatingLine[]): LineRow[] {
    const totals = this.current().lines;
    return lines.map((line) => ({
      line,
      label: this.t()(`operating.line.${line}` as MessageKey),
      amount: totals[line],
      link: WHERE[line],
      linkLabel: this.t()(`operating.where.${line}` as MessageKey),
    }));
  }

  protected periodLabel(period: string): string {
    return period.length === 7 ? `${period.slice(5, 7)}/${period.slice(0, 4)}` : period;
  }

  protected setYear(value: string) {
    this.year.set(value);
  }

  protected setScoop(value: string) {
    this.scoopFilter.set(value);
  }

  private async load(filters: { year: number; scoopId: string }) {
    this.loading.set(true);
    try {
      this.account.set(await getOperatingAccount({ year: filters.year, scoopId: filters.scoopId || undefined }));
    } finally {
      this.loading.set(false);
    }
  }
}
