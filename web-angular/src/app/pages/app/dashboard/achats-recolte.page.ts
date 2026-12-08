import { Component, computed, effect, inject, signal, untracked } from "@angular/core";

import { isApiMode } from "@/lib/api/config";
import { listCredits, type CreditDto } from "@/lib/api/commercial";
import {
  cancelHarvestPurchase,
  createHarvestPurchase,
  getHarvestSummary,
  listHarvestPurchases,
  type HarvestFilters,
  type HarvestPurchaseDto,
  type HarvestSummaryDto,
} from "@/lib/api/harvest";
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
  ProducerSelectComponent,
  SelectComponent,
  SnackbarService,
  StatCardsComponent,
  TextFieldComponent,
  TONE,
  UiEmptyComponent,
  UiEmptyStateComponent,
  UiPageHeaderComponent,
  V2_PAGE_STYLES,
  type ProducerSelection,
  type SelectOption,
  type StatCard,
  UiLoadingComponent,
} from "@shared/ui";

import { CampaignFieldComponent } from "../../../features/agronomy/campaign-field.component";
import { injectOwners } from "../../../features/agronomy/owners";

const fcfa = (value: number) => `${nf.format(value)} FCFA`;
const PAY_CASH = "cash";
const PAY_CREDIT = "credit";

/** Achats de récolte : la coopérative achète la production de ses producteurs, en argent ou en remboursement de crédit. */
@Component({
  selector: "app-achats-recolte-page",
  imports: [
    UiLoadingComponent,
    AppShellComponent,
    CampaignFieldComponent,
    UiPageHeaderComponent,
    UiEmptyComponent,
    UiEmptyStateComponent,
    PaginationComponent,
    StatCardsComponent,
    IconComponent,
    ModalComponent,
    ProducerSelectComponent,
    SelectComponent,
    TextFieldComponent,
  ],
  styles: [V2_PAGE_STYLES],
  template: `
    <app-shell perm="sales.read" [area]="t()('nav.item.harvest')">
      <ui-page-header [title]="t()('nav.item.harvest')" [description]="t()('harvest.description')">
        @if (store.can("sales.manage")) {
          <button actions type="button" class="btn btn-primary" (click)="openCreate()">
            <span>{{ t()("harvest.new") }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="add" [size]="16" /></span>
          </button>
        }
      </ui-page-header>

      @if (apiMode) {
        <section class="card mt-6 p-5" aria-labelledby="harvest-how">
          <h2 id="harvest-how" class="font-bold">{{ t()("harvest.how.title") }}</h2>
          <ol class="mt-3 grid gap-3 sm:grid-cols-3">
            <li class="sub"><strong>1.</strong> {{ t()("harvest.how.step1") }}</li>
            <li class="sub"><strong>2.</strong> {{ t()("harvest.how.step2") }}</li>
            <li class="sub"><strong>3.</strong> {{ t()("harvest.how.step3") }}</li>
          </ol>
        </section>

        <ui-stat-cards class="rise mt-6" [stats]="stats()" />

        <div class="toolbar card mt-4">
          <div class="search">
            <ui-icon name="search" [size]="18" />
            <input type="search" [placeholder]="t()('harvest.search')" [attr.aria-label]="t()('harvest.search')" [value]="q()" (input)="filter('q', $any($event.target).value)" />
          </div>
          <input type="date" class="btn btn-ghost" [title]="t()('finance.filter.from')" [attr.aria-label]="t()('finance.filter.from')" [value]="fromDate()" (change)="filter('fromDate', $any($event.target).value)" />
          <input type="date" class="btn btn-ghost" [title]="t()('finance.filter.to')" [attr.aria-label]="t()('finance.filter.to')" [value]="toDate()" (change)="filter('toDate', $any($event.target).value)" />
          @if (owners.canFilter()) {
            <ui-select variant="compact" leadingIcon="apartment" [label]="t()('agro.owner.cooperative')" [options]="owners.filterOptions()" [value]="scoopFilter()" [highlight]="!!scoopFilter()" (valueChange)="filter('scoopFilter', $event)" />
          }
          @if (hasFilters()) {
            <button type="button" class="btn btn-ghost" (click)="reset()">{{ t()("finance.filter.reset") }}</button>
          }
        </div>

        <section class="card mt-4 overflow-x-auto">
          @if (loading()) {
            <ui-loading />
          }
          <table class="tbl">
            <thead>
              <tr>
                <th>{{ t()("finance.col.date") }}</th>
                <th>{{ t()("harvest.col.producer") }}</th>
                <th>{{ t()("harvest.col.crop") }}</th>
                <th class="num">{{ t()("harvest.col.quantity") }}</th>
                <th class="num">{{ t()("harvest.col.price") }}</th>
                <th class="num">{{ t()("harvest.col.value") }}</th>
                <th>{{ t()("harvest.col.settlement") }}</th>
                <th>{{ t()("agro.owner.column") }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of pager.items(); track row.id) {
                <tr>
                  <td>{{ fmtDate(row.purchaseDate) }}</td>
                  <td class="font-bold">{{ row.producerName }}</td>
                  <td>{{ row.crop }}</td>
                  <td class="num">{{ nf.format(row.quantityKg) }} kg</td>
                  <td class="num">{{ nf.format(row.pricePerKgFcfa) }}</td>
                  <td class="num font-bold" [style.text-decoration]="row.cancelledAt ? 'line-through' : null">{{ nf.format(row.totalFcfa) }}</td>
                  <td>
                    @if (row.creditOffsetFcfa > 0) {
                      <span class="badge" [style.background]="tone.info.bg" [style.color]="tone.info.fg">{{ t()("harvest.settle.credit", { amount: fcfa(row.creditOffsetFcfa) }) }}</span>
                    }
                    @if (row.cashPaidFcfa > 0) {
                      <span class="badge" [style.background]="tone.succes.bg" [style.color]="tone.succes.fg">{{ t()("harvest.settle.cash", { amount: fcfa(row.cashPaidFcfa) }) }}</span>
                    }
                  </td>
                  <td>{{ owners.label(row.scoopId) }}</td>
                  <td class="num">
                    @if (row.cancelledAt) {
                      <span class="badge" [style.background]="tone.erreur.bg" [style.color]="tone.erreur.fg" [title]="row.cancelReason ?? ''">{{ t()("finance.cancelled") }}</span>
                    } @else if (owners.canManage("sales.manage", row.scoopId)) {
                      <button type="button" class="btn btn-ghost" (click)="openCancel(row)">{{ t()("finance.cancel") }}</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
          @if (!pager.items().length && !loading()) {
            <ui-empty-state icon="agriculture" [title]="t()('harvest.empty')" [description]="t()('harvest.emptyHint')" />
          }
          <ui-pagination class="px-5 pb-5" [pager]="pager" />
        </section>
      } @else {
        <div class="surface"><ui-empty>{{ t()("commercial.empty") }}</ui-empty></div>
      }
    </app-shell>

    @if (createOpen()) {
      <ui-modal [open]="true" [title]="t()('harvest.form.title')" [description]="t()('harvest.form.hint')" icon="agriculture" tone="brand" (closed)="createOpen.set(false)">
        <div class="grid gap-4">
          <ui-producer-select [label]="t()('harvest.form.producer')" [scoopId]="scoopFilter() || undefined" [selected]="producer()" (selectedChange)="pickProducer($event)" />
          <div class="grid items-start gap-4 sm:grid-cols-2">
            <ui-text-field [label]="t()('harvest.form.crop')" [placeholder]="t()('harvest.ph.crop')" [maxlength]="120" [value]="crop()" (valueChange)="crop.set($event)" />
            <app-campaign-field [scoopId]="producer()?.scoopId ?? ''" [value]="campaign()" (valueChange)="campaign.set($event)" />
          </div>
          <div class="grid items-start gap-4 sm:grid-cols-3">
            <ui-text-field mask="decimal" type="number" [label]="t()('harvest.form.quantity')" [placeholder]="t()('harvest.ph.quantity')" [value]="quantity()" (valueChange)="quantity.set($event)" />
            <ui-text-field mask="digits" type="number" [label]="t()('harvest.form.price')" [placeholder]="t()('harvest.ph.price')" [value]="price()" (valueChange)="price.set($event)" />
            <ui-text-field type="date" [label]="t()('harvest.form.date')" [value]="date()" (valueChange)="date.set($event)" />
          </div>

          <div>
            <p class="lbl mb-2">{{ t()("harvest.form.settlement") }}</p>
            <ui-select [label]="t()('harvest.form.settlement')" [options]="settlementOptions()" [value]="settlement()" (valueChange)="changeSettlement($event)" />
          </div>
          @if (settlement() === "credit") {
            @if (creditsLoading()) {
              <p class="sub">{{ t()("harvest.form.creditsLoading") }}</p>
            } @else if (!credits().length) {
              <p class="sub" role="status">{{ t()("harvest.form.noCredit") }}</p>
            } @else {
              <div>
                <p class="lbl mb-2">{{ t()("harvest.form.credit") }}</p>
                <ui-select [label]="t()('harvest.form.credit')" [options]="creditOptions()" [value]="creditId()" (valueChange)="pickCredit($event)" />
              </div>
              <ui-text-field mask="digits" type="number" [label]="t()('harvest.form.offset')" [value]="offset()" (valueChange)="offset.set($event)" />
            }
          }

          <div class="card p-4" role="status" aria-live="polite">
            <p class="font-bold">{{ t()("harvest.recap.title") }}</p>
            <p class="sub mt-1">{{ t()("harvest.recap.value", { amount: fcfa(total()) }) }}</p>
            @if (settlement() === "credit" && creditId()) {
              <p class="sub">{{ t()("harvest.recap.credit", { amount: fcfa(effectiveOffset()) }) }}</p>
            }
            <p class="sub">{{ t()("harvest.recap.cash", { amount: fcfa(cashToPay()) }) }}</p>
          </div>
          <ui-text-field [label]="t()('finance.form.note')" [optional]="t()('finance.form.optional')" [maxlength]="1000" [value]="note()" (valueChange)="note.set($event)" />
        </div>
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="createOpen.set(false)">{{ t()("common.cancel") }}</button>
          <button type="button" class="btn btn-primary" [disabled]="!canSave()" (click)="submitCreate()">
            <span>{{ t()("harvest.form.save") }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="arrow_forward" [size]="16" /></span>
          </button>
        </div>
      </ui-modal>
    }

    @if (cancelTarget(); as target) {
      <ui-modal [open]="true" [title]="t()('harvest.cancelTitle')" [description]="t()('harvest.cancelHint')" icon="undo" tone="danger" (closed)="cancelTarget.set(null)">
        <p class="sub mb-3">{{ target.producerName }} · {{ target.crop }} · {{ fcfa(target.totalFcfa) }}</p>
        <ui-text-field [placeholder]="t()('finance.ph.reason')" [label]="t()('finance.cancelReason')" [maxlength]="400" [value]="cancelReason()" (valueChange)="cancelReason.set($event)" />
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="cancelTarget.set(null)">{{ t()("finance.cancelBack") }}</button>
          <button type="button" class="btn btn-primary" [disabled]="saving() || !cancelReason().trim()" (click)="submitCancel()">{{ t()("harvest.cancelConfirm") }}</button>
        </div>
      </ui-modal>
    }
  `,
})
export default class AchatsRecoltePage {
  protected readonly store = inject(StoreService);
  private readonly snackbar = inject(SnackbarService);
  protected readonly t = inject(LocaleService).t;
  protected readonly apiMode = isApiMode();
  protected readonly nf = nf;
  protected readonly fmtDate = fmtDate;
  protected readonly fcfa = fcfa;
  protected readonly tone = TONE;
  protected readonly owners = injectOwners();

  protected readonly q = signal("");
  protected readonly fromDate = signal("");
  protected readonly toDate = signal("");
  protected readonly scoopFilter = signal("");
  protected readonly hasFilters = computed(() => !!(this.q() || this.fromDate() || this.toDate() || this.scoopFilter()));
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private readonly reloadTick = signal(0);

  private readonly page = signal(1);
  private readonly limit = signal(20);
  private readonly meta = signal<PageMeta>({ total: 0, page: 1, limit: 20, pages: 1 });
  private readonly rows = signal<HarvestPurchaseDto[]>([]);
  protected readonly pager = createServerPager({ items: this.rows, meta: this.meta, page: this.page, limit: this.limit });
  private readonly summary = signal<HarvestSummaryDto | null>(null);

  protected readonly stats = computed<StatCard[]>(() => {
    const data = this.summary();
    return [
      { label: this.t()("harvest.stat.quantity"), value: `${nf.format(data?.quantityKg ?? 0)} kg`, sub: this.t()("harvest.stat.count", { count: nf.format(data?.count ?? 0) }), icon: "agriculture", bg: "", fg: "" },
      { label: this.t()("harvest.stat.value"), value: fcfa(data?.totalFcfa ?? 0), sub: "", icon: "payments", ...TONE.info },
      { label: this.t()("harvest.stat.cash"), value: fcfa(data?.cashPaidFcfa ?? 0), sub: "", icon: "account_balance_wallet", ...TONE.succes },
      { label: this.t()("harvest.stat.credit"), value: fcfa(data?.creditOffsetFcfa ?? 0), sub: this.t()("harvest.stat.creditHint"), icon: "task_alt", ...TONE.attente },
    ];
  });

  protected readonly createOpen = signal(false);
  protected readonly producer = signal<ProducerSelection | null>(null);
  protected readonly crop = signal("");
  protected readonly campaign = signal("");
  protected readonly quantity = signal("");
  protected readonly price = signal("");
  protected readonly date = signal("");
  protected readonly note = signal("");
  protected readonly settlement = signal(PAY_CASH);
  protected readonly credits = signal<CreditDto[]>([]);
  protected readonly creditsLoading = signal(false);
  protected readonly creditId = signal("");
  protected readonly offset = signal("");

  protected readonly settlementOptions = computed<SelectOption[]>(() => [
    { value: PAY_CASH, label: this.t()("harvest.settle.optionCash") },
    { value: PAY_CREDIT, label: this.t()("harvest.settle.optionCredit") },
  ]);
  protected readonly creditOptions = computed<SelectOption[]>(() =>
    this.credits().map((credit) => ({ value: credit.id, label: this.t()("harvest.form.creditOption", { purpose: credit.purpose || this.t()("harvest.form.creditNoPurpose"), remaining: fcfa(credit.totalDueFcfa - credit.repaidFcfa) }) })),
  );
  protected readonly total = computed(() => Math.round((Number(this.quantity()) || 0) * (Number(this.price()) || 0)));
  private readonly selectedCredit = computed(() => this.credits().find((credit) => credit.id === this.creditId()) ?? null);
  /** Part de la valeur qui rembourse le crédit : jamais plus que la valeur de la récolte ni que le reste dû. */
  protected readonly effectiveOffset = computed(() => {
    const credit = this.selectedCredit();
    if (this.settlement() !== PAY_CREDIT || !credit) return 0;
    const ceiling = Math.min(this.total(), credit.totalDueFcfa - credit.repaidFcfa);
    const asked = this.offset().trim() === "" ? ceiling : Number(this.offset());
    return Math.max(0, Math.min(Math.round(asked) || 0, ceiling));
  });
  protected readonly cashToPay = computed(() => this.total() - this.effectiveOffset());
  protected readonly canSave = computed(
    () =>
      !this.saving() &&
      !!this.producer() &&
      !!this.crop().trim() &&
      Number(this.quantity()) > 0 &&
      Number(this.price()) >= 1 &&
      !!this.date() &&
      (this.settlement() !== PAY_CREDIT || (!!this.creditId() && this.effectiveOffset() > 0)),
  );

  protected readonly cancelTarget = signal<HarvestPurchaseDto | null>(null);
  protected readonly cancelReason = signal("");

  constructor() {
    effect(() => {
      if (!this.apiMode) return;
      const request = { filters: this.filters(), page: { page: this.page(), limit: this.limit() }, tick: this.reloadTick() };
      untracked(() => void this.load(request.filters, request.page));
    });
  }

  private filters(): HarvestFilters {
    return { scoopId: this.scoopFilter(), q: this.q(), fromDate: this.fromDate(), toDate: this.toDate() };
  }

  protected filter(name: "q" | "fromDate" | "toDate" | "scoopFilter", value: string) {
    this[name].set(value);
    this.page.set(1);
  }

  protected reset() {
    this.q.set("");
    this.fromDate.set("");
    this.toDate.set("");
    this.scoopFilter.set("");
    this.page.set(1);
  }

  protected openCreate() {
    this.producer.set(null);
    this.crop.set("");
    this.campaign.set("");
    this.quantity.set("");
    this.price.set("");
    this.date.set(new Date().toISOString().slice(0, 10));
    this.note.set("");
    this.settlement.set(PAY_CASH);
    this.credits.set([]);
    this.creditId.set("");
    this.offset.set("");
    this.createOpen.set(true);
  }

  protected pickProducer(selected: ProducerSelection | null) {
    this.producer.set(selected);
    this.credits.set([]);
    this.creditId.set("");
    if (this.settlement() === PAY_CREDIT) void this.loadCredits();
  }

  protected changeSettlement(value: string) {
    this.settlement.set(value);
    if (value === PAY_CREDIT) void this.loadCredits();
  }

  protected pickCredit(value: string) {
    this.creditId.set(value);
    this.offset.set("");
  }

  /** Crédits encore à rembourser du producteur choisi : on ne propose que ceux qui peuvent recevoir un remboursement. */
  private async loadCredits() {
    const selected = this.producer();
    if (!selected) return;
    this.creditsLoading.set(true);
    try {
      const response = await listCredits({ scoopId: selected.scoopId, q: selected.name, limit: 100 });
      const open = response.items.filter((credit) => credit.status !== "soldé" && (credit.memberId === selected.id || credit.memberName === selected.name));
      this.credits.set(open);
      this.creditId.set(open[0]?.id ?? "");
    } finally {
      this.creditsLoading.set(false);
    }
  }

  protected async submitCreate() {
    const selected = this.producer();
    if (!selected || !this.canSave()) return;
    this.saving.set(true);
    try {
      const withCredit = this.settlement() === PAY_CREDIT && !!this.creditId();
      await createHarvestPurchase({
        scoopId: selected.scoopId,
        producerId: selected.id,
        producerName: selected.name,
        crop: this.crop().trim(),
        campaign: this.campaign().trim() || undefined,
        quantityKg: Number(this.quantity()),
        pricePerKgFcfa: Math.round(Number(this.price())),
        purchaseDate: this.date(),
        creditId: withCredit ? this.creditId() : undefined,
        creditOffsetFcfa: withCredit ? this.effectiveOffset() : undefined,
        note: this.note().trim() || undefined,
      });
      this.createOpen.set(false);
      this.reloadTick.update((tick) => tick + 1);
      this.snackbar.success(this.t()("harvest.saved"));
    } finally {
      this.saving.set(false);
    }
  }

  protected openCancel(row: HarvestPurchaseDto) {
    this.cancelReason.set("");
    this.cancelTarget.set(row);
  }

  protected async submitCancel() {
    const target = this.cancelTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    try {
      await cancelHarvestPurchase(target.id, this.cancelReason().trim());
      this.cancelTarget.set(null);
      this.reloadTick.update((tick) => tick + 1);
      this.snackbar.info(this.t()("harvest.cancelDone"));
    } finally {
      this.saving.set(false);
    }
  }

  private async load(filters: HarvestFilters, page: { page: number; limit: number }) {
    this.loading.set(true);
    try {
      const [summary, purchases] = await Promise.all([getHarvestSummary(filters), listHarvestPurchases(filters, page)]);
      this.summary.set(summary);
      this.rows.set(purchases.items);
      this.meta.set({ total: purchases.total, page: purchases.page, limit: purchases.limit, pages: purchases.pages });
    } finally {
      this.loading.set(false);
    }
  }
}
