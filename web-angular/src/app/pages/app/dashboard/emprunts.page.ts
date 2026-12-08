import { ActivatedRoute } from "@angular/router";
import { Component, computed, effect, inject, signal, untracked } from "@angular/core";

import { isApiMode } from "@/lib/api/config";
import {
  cancelLoan,
  cancelLoanRepayment,
  createLoan,
  getLoansSummary,
  listLoanRepayments,
  listLoans,
  recordLoanRepayment,
  type LoanDto,
  type LoanFilters,
  type LoanRepaymentDto,
  type LoanStatus,
  type LoansSummaryDto,
} from "@/lib/api/finance";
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
  StatCardsComponent,
  TextFieldComponent,
  TONE,
  UiEmptyComponent,
  UiEmptyStateComponent,
  UiPageHeaderComponent,
  V2_PAGE_STYLES,
  type SelectOption,
  type StatCard,
  UiLoadingComponent,
} from "@shared/ui";

import { injectOwners } from "../../../features/agronomy/owners";

const fcfa = (value: number) => `${nf.format(value)} FCFA`;

/** Emprunts contractés par la coopérative elle-même (banque, institution), suivis à part des crédits aux membres. */
@Component({
  selector: "app-emprunts-page",
  imports: [
    UiLoadingComponent,
    AppShellComponent,
    UiPageHeaderComponent,
    UiEmptyComponent,
    UiEmptyStateComponent,
    PaginationComponent,
    StatCardsComponent,
    IconComponent,
    ModalComponent,
    SelectComponent,
    TextFieldComponent,
  ],
  styles: [V2_PAGE_STYLES],
  template: `
    <app-shell perm="finance.read" [area]="t()('nav.item.loans')">
      <ui-page-header [title]="t()('nav.item.loans')" [description]="t()('loans.description')">
        @if (store.can("finance.write")) {
          <button actions type="button" class="btn btn-primary" (click)="openCreate()">
            <span>{{ t()("loans.new") }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="add" [size]="16" /></span>
          </button>
        }
      </ui-page-header>

      @if (apiMode) {
        <section class="card mt-6 p-5" aria-labelledby="loans-how">
          <h2 id="loans-how" class="font-bold">{{ t()("loans.how.title") }}</h2>
          <p class="sub mt-2">{{ t()("loans.how.body") }}</p>
        </section>

        <ui-stat-cards class="rise mt-6" [stats]="stats()" />

        <div class="toolbar card mt-4">
          <div class="search">
            <ui-icon name="search" [size]="18" />
            <input type="search" [placeholder]="t()('loans.search')" [attr.aria-label]="t()('loans.search')" [value]="q()" (input)="filter('q', $any($event.target).value)" />
          </div>
          <ui-select variant="compact" leadingIcon="task_alt" [label]="t()('loans.col.status')" [options]="statusOptions()" [value]="status()" [highlight]="!!status()" (valueChange)="filter('status', $event)" />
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
                <th>{{ t()("loans.col.received") }}</th>
                <th>{{ t()("loans.col.lender") }}</th>
                <th>{{ t()("loans.col.purpose") }}</th>
                <th class="num">{{ t()("loans.col.principal") }}</th>
                <th class="num">{{ t()("loans.col.due") }}</th>
                <th class="num">{{ t()("loans.col.repaid") }}</th>
                <th class="num">{{ t()("loans.col.balance") }}</th>
                <th>{{ t()("loans.col.dueAt") }}</th>
                <th>{{ t()("loans.col.status") }}</th>
                <th>{{ t()("agro.owner.column") }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of pager.items(); track row.id) {
                <tr>
                  <td>{{ fmtDate(row.receivedAt) }}</td>
                  <td class="font-bold" [style.text-decoration]="row.cancelledAt ? 'line-through' : null">{{ row.lender }}</td>
                  <td>{{ row.purpose || "—" }}</td>
                  <td class="num">{{ nf.format(row.principalFcfa) }}</td>
                  <td class="num">{{ nf.format(row.totalDueFcfa) }}</td>
                  <td class="num">{{ nf.format(row.repaidFcfa) }}</td>
                  <td class="num font-bold">{{ nf.format(row.totalDueFcfa - row.repaidFcfa) }}</td>
                  <td>{{ row.dueAt ? fmtDate(row.dueAt) : "—" }}</td>
                  <td>
                    @if (row.cancelledAt) {
                      <span class="badge" [style.background]="tone.erreur.bg" [style.color]="tone.erreur.fg" [title]="row.cancelReason ?? ''">{{ t()("finance.cancelled") }}</span>
                    } @else {
                      <span class="badge" [style.background]="row.status === 'soldé' ? tone.succes.bg : tone.attente.bg" [style.color]="row.status === 'soldé' ? tone.succes.fg : tone.attente.fg">{{ row.status === "soldé" ? t()("loans.status.paid") : t()("loans.status.open") }}</span>
                    }
                  </td>
                  <td>{{ owners.label(row.scoopId) }}</td>
                  <td class="num"><div class="flex flex-wrap justify-end gap-1">
                    @if (!row.cancelledAt) {
                      <button type="button" class="btn btn-ghost" style="height: 32px; padding: 0 10px; font-size: 12px" (click)="openHistory(row)">{{ t()("loans.history") }}</button>
                      @if (row.status !== "soldé" && owners.canManage("finance.write", row.scoopId)) {
                        <button type="button" class="btn btn-ghost" style="height: 32px; padding: 0 10px; font-size: 12px" (click)="openRepay(row)">{{ t()("loans.repay") }}</button>
                      }
                      @if (row.repaidFcfa === 0 && owners.canManage("finance.write", row.scoopId)) {
                        <button type="button" class="btn btn-ghost" style="height: 32px; padding: 0 10px; font-size: 12px" (click)="openCancel(row)">{{ t()("finance.cancel") }}</button>
                      }
                    }
                  </div></td>
                </tr>
              }
            </tbody>
          </table>
          @if (!pager.items().length && !loading()) {
            <ui-empty-state icon="account_balance" [title]="t()('loans.empty')" [description]="t()('loans.emptyHint')" />
          }
          <ui-pagination class="px-5 pb-5" [pager]="pager" />
        </section>
      } @else {
        <div class="surface"><ui-empty>{{ t()("commercial.empty") }}</ui-empty></div>
      }
    </app-shell>

    @if (createOpen()) {
      <ui-modal [open]="true" [title]="t()('loans.form.title')" [description]="t()('loans.form.hint')" icon="account_balance" tone="brand" (closed)="createOpen.set(false)">
        <div class="grid gap-4">
          @if (scoopChoices().length > 1) {
            <div>
              <p class="lbl mb-2">{{ t()("finance.form.scoop") }}</p>
              <ui-select [label]="t()('finance.form.scoop')" [options]="scoopChoices()" [value]="formScoop()" (valueChange)="formScoop.set($event)" />
            </div>
          }
          <ui-text-field [label]="t()('loans.form.lender')" [placeholder]="t()('loans.ph.lender')" [maxlength]="200" [value]="formLender()" (valueChange)="formLender.set($event)" />
          <ui-text-field [label]="t()('loans.form.purpose')" [optional]="t()('finance.form.optional')" [placeholder]="t()('loans.ph.purpose')" [maxlength]="240" [value]="formPurpose()" (valueChange)="formPurpose.set($event)" />
          <div class="grid items-start gap-4 sm:grid-cols-2">
            <ui-text-field mask="digits" type="number" [label]="t()('loans.form.principal')" [placeholder]="t()('loans.ph.principal')" [value]="formPrincipal()" (valueChange)="formPrincipal.set($event)" />
            <ui-text-field mask="digits" type="number" [label]="t()('loans.form.totalDue')" [optional]="t()('finance.form.optional')" [value]="formTotalDue()" (valueChange)="formTotalDue.set($event)" />
          </div>
          <p class="sub">{{ t()("loans.form.totalDueHint") }}</p>
          <div class="grid items-start gap-4 sm:grid-cols-2">
            <ui-text-field type="date" [label]="t()('loans.form.receivedAt')" [value]="formReceivedAt()" (valueChange)="formReceivedAt.set($event)" />
            <ui-text-field type="date" [label]="t()('loans.form.dueAt')" [optional]="t()('finance.form.optional')" [value]="formDueAt()" (valueChange)="formDueAt.set($event)" />
          </div>
          <ui-text-field [label]="t()('finance.form.note')" [optional]="t()('finance.form.optional')" [maxlength]="1000" [value]="formNote()" (valueChange)="formNote.set($event)" />
        </div>
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="createOpen.set(false)">{{ t()("common.cancel") }}</button>
          <button type="button" class="btn btn-primary" [disabled]="!canCreate()" (click)="submitCreate()">
            <span>{{ t()("finance.form.save") }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="arrow_forward" [size]="16" /></span>
          </button>
        </div>
      </ui-modal>
    }

    @if (repayTarget(); as target) {
      <ui-modal [open]="true" [title]="t()('loans.repayTitle')" [description]="t()('loans.repayHint', { balance: fcfa(target.totalDueFcfa - target.repaidFcfa) })" icon="payments" tone="brand" (closed)="repayTarget.set(null)">
        <p class="sub mb-3">{{ target.lender }}</p>
        <div class="grid gap-4">
          <ui-text-field mask="digits" type="number" [label]="t()('loans.repayAmount')" [value]="repayAmount()" (valueChange)="repayAmount.set($event)" />
          <ui-text-field type="date" [label]="t()('loans.repayDate')" [value]="repayDate()" (valueChange)="repayDate.set($event)" />
          <ui-text-field [label]="t()('finance.form.note')" [optional]="t()('finance.form.optional')" [maxlength]="400" [value]="repayNote()" (valueChange)="repayNote.set($event)" />
        </div>
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="repayTarget.set(null)">{{ t()("common.cancel") }}</button>
          <button type="button" class="btn btn-primary" [disabled]="saving() || !(+repayAmount() >= 1) || +repayAmount() > target.totalDueFcfa - target.repaidFcfa || !repayDate()" (click)="submitRepay()">{{ t()("loans.repaySave") }}</button>
        </div>
      </ui-modal>
    }

    @if (historyTarget(); as target) {
      <ui-modal [open]="true" [title]="t()('loans.historyTitle')" [description]="target.lender" icon="history" tone="brand" (closed)="historyTarget.set(null)">
        @if (!history().length) {
          <p class="sub">{{ t()("loans.historyEmpty") }}</p>
        } @else {
          <ul class="grid gap-3">
            @for (item of history(); track item.id) {
              <li class="flex items-center justify-between gap-3">
                <div>
                  <p class="font-bold" [style.text-decoration]="item.cancelledAt ? 'line-through' : null">{{ fcfa(item.amountFcfa) }}</p>
                  <p class="sub">{{ fmtDate(item.paidAt) }} · {{ item.recordedBy }}{{ item.note ? " · " + item.note : "" }}</p>
                  @if (item.cancelledAt) {
                    <p class="sub" [style.color]="tone.erreur.fg">{{ t()("finance.cancelled") }} : {{ item.cancelReason }}</p>
                  }
                </div>
                @if (!item.cancelledAt && owners.canManage("finance.write", target.scoopId)) {
                  <button type="button" class="btn btn-ghost" (click)="undoRepayment(item)">{{ t()("finance.cancel") }}</button>
                }
              </li>
            }
          </ul>
        }
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="historyTarget.set(null)">{{ t()("finance.cancelBack") }}</button>
        </div>
      </ui-modal>
    }

    @if (undoTarget(); as item) {
      <ui-modal [open]="true" [title]="t()('loans.undoTitle')" [description]="t()('finance.cancelHint')" icon="undo" tone="danger" (closed)="undoTarget.set(null)">
        <p class="sub mb-3">{{ fcfa(item.amountFcfa) }} · {{ fmtDate(item.paidAt) }}</p>
        <ui-text-field [placeholder]="t()('finance.ph.reason')" [label]="t()('finance.cancelReason')" [maxlength]="400" [value]="undoReason()" (valueChange)="undoReason.set($event)" />
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="undoTarget.set(null)">{{ t()("finance.cancelBack") }}</button>
          <button type="button" class="btn btn-primary" [disabled]="saving() || !undoReason().trim()" (click)="submitUndo()">{{ t()("finance.cancelConfirm") }}</button>
        </div>
      </ui-modal>
    }

    @if (cancelTarget(); as target) {
      <ui-modal [open]="true" [title]="t()('loans.cancelTitle')" [description]="t()('finance.cancelHint')" icon="undo" tone="danger" (closed)="cancelTarget.set(null)">
        <p class="sub mb-3">{{ target.lender }} · {{ fcfa(target.principalFcfa) }}</p>
        <ui-text-field [placeholder]="t()('finance.ph.reason')" [label]="t()('finance.cancelReason')" [maxlength]="400" [value]="cancelReason()" (valueChange)="cancelReason.set($event)" />
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="cancelTarget.set(null)">{{ t()("finance.cancelBack") }}</button>
          <button type="button" class="btn btn-primary" [disabled]="saving() || !cancelReason().trim()" (click)="submitCancel()">{{ t()("loans.cancelConfirm") }}</button>
        </div>
      </ui-modal>
    }
  `,
})
export default class EmpruntsPage {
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
  protected readonly status = signal("");
  private readonly route = inject(ActivatedRoute);
  protected readonly scoopFilter = signal(this.route.snapshot.queryParamMap.get("scoop") ?? "");
  protected readonly hasFilters = computed(() => !!(this.q() || this.status() || this.scoopFilter()));
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private readonly reloadTick = signal(0);

  private readonly page = signal(1);
  private readonly limit = signal(20);
  private readonly meta = signal<PageMeta>({ total: 0, page: 1, limit: 20, pages: 1 });
  private readonly rows = signal<LoanDto[]>([]);
  protected readonly pager = createServerPager({ items: this.rows, meta: this.meta, page: this.page, limit: this.limit });
  private readonly summary = signal<LoansSummaryDto | null>(null);

  protected readonly statusOptions = computed<SelectOption[]>(() => [
    { value: "", label: this.t()("loans.filter.all") },
    { value: "en cours", label: this.t()("loans.status.open") },
    { value: "soldé", label: this.t()("loans.status.paid") },
  ]);

  protected readonly stats = computed<StatCard[]>(() => {
    const data = this.summary();
    const balance = data?.balanceFcfa ?? 0;
    return [
      { label: this.t()("loans.stat.borrowed"), value: fcfa(data?.borrowedFcfa ?? 0), sub: this.t()("loans.stat.count", { count: nf.format(data?.count ?? 0) }), icon: "account_balance", ...TONE.info },
      { label: this.t()("loans.stat.due"), value: fcfa(data?.dueFcfa ?? 0), sub: this.t()("loans.stat.dueHint"), icon: "payments", bg: "", fg: "" },
      { label: this.t()("loans.stat.repaid"), value: fcfa(data?.repaidFcfa ?? 0), sub: "", icon: "task_alt", ...TONE.succes },
      { label: this.t()("loans.stat.balance"), value: fcfa(balance), sub: "", icon: "account_balance_wallet", ...(balance > 0 ? TONE.attente : TONE.neutre) },
    ];
  });

  protected readonly createOpen = signal(false);
  protected readonly formScoop = signal("");
  protected readonly formLender = signal("");
  protected readonly formPurpose = signal("");
  protected readonly formPrincipal = signal("");
  protected readonly formTotalDue = signal("");
  protected readonly formReceivedAt = signal("");
  protected readonly formDueAt = signal("");
  protected readonly formNote = signal("");
  protected readonly scoopChoices = computed(() => this.owners.createOptions().filter((option) => option.value !== ""));
  protected readonly canCreate = computed(
    () =>
      !this.saving() &&
      !!this.formScoop() &&
      !!this.formLender().trim() &&
      Number(this.formPrincipal()) >= 1 &&
      (this.formTotalDue().trim() === "" || Number(this.formTotalDue()) >= Number(this.formPrincipal())) &&
      !!this.formReceivedAt() &&
      (!this.formDueAt() || this.formDueAt() >= this.formReceivedAt()),
  );

  protected readonly repayTarget = signal<LoanDto | null>(null);
  protected readonly repayAmount = signal("");
  protected readonly repayDate = signal("");
  protected readonly repayNote = signal("");

  protected readonly historyTarget = signal<LoanDto | null>(null);
  protected readonly history = signal<LoanRepaymentDto[]>([]);
  protected readonly undoTarget = signal<LoanRepaymentDto | null>(null);
  protected readonly undoReason = signal("");

  protected readonly cancelTarget = signal<LoanDto | null>(null);
  protected readonly cancelReason = signal("");

  constructor() {
    effect(() => {
      if (!this.apiMode) return;
      const request = { filters: this.filters(), page: { page: this.page(), limit: this.limit() }, tick: this.reloadTick() };
      untracked(() => void this.load(request.filters, request.page));
    });
  }

  private filters(): LoanFilters {
    return { scoopId: this.scoopFilter(), status: (this.status() || undefined) as LoanStatus | undefined, q: this.q() };
  }

  protected filter(name: "q" | "status" | "scoopFilter", value: string) {
    this[name].set(value);
    this.page.set(1);
  }

  protected reset() {
    this.q.set("");
    this.status.set("");
    this.scoopFilter.set("");
    this.page.set(1);
  }

  protected openCreate() {
    this.formScoop.set(this.scoopFilter() || this.scoopChoices()[0]?.value || "");
    this.formLender.set("");
    this.formPurpose.set("");
    this.formPrincipal.set("");
    this.formTotalDue.set("");
    this.formReceivedAt.set(new Date().toISOString().slice(0, 10));
    this.formDueAt.set("");
    this.formNote.set("");
    this.createOpen.set(true);
  }

  protected async submitCreate() {
    if (!this.canCreate()) return;
    this.saving.set(true);
    try {
      await createLoan({
        scoopId: this.formScoop(),
        lender: this.formLender().trim(),
        purpose: this.formPurpose().trim() || undefined,
        principalFcfa: Math.round(Number(this.formPrincipal())),
        totalDueFcfa: this.formTotalDue().trim() ? Math.round(Number(this.formTotalDue())) : undefined,
        receivedAt: this.formReceivedAt(),
        dueAt: this.formDueAt() || undefined,
        note: this.formNote().trim() || undefined,
      });
      this.createOpen.set(false);
      this.reloadTick.update((tick) => tick + 1);
      this.snackbar.success(this.t()("loans.saved"));
    } finally {
      this.saving.set(false);
    }
  }

  protected openRepay(row: LoanDto) {
    this.repayAmount.set("");
    this.repayNote.set("");
    this.repayDate.set(new Date().toISOString().slice(0, 10));
    this.repayTarget.set(row);
  }

  protected async submitRepay() {
    const target = this.repayTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    try {
      await recordLoanRepayment(target.id, { amountFcfa: Math.round(Number(this.repayAmount())), paidAt: this.repayDate(), note: this.repayNote().trim() || undefined });
      this.repayTarget.set(null);
      this.reloadTick.update((tick) => tick + 1);
      this.snackbar.success(this.t()("loans.repaySaved"));
    } finally {
      this.saving.set(false);
    }
  }

  protected async openHistory(row: LoanDto) {
    this.history.set([]);
    this.historyTarget.set(row);
    await this.loadHistory(row.id);
  }

  private async loadHistory(loanId: string) {
    const response = await listLoanRepayments(loanId, { page: 1, limit: 100 });
    this.history.set(response.items);
  }

  protected undoRepayment(item: LoanRepaymentDto) {
    this.undoReason.set("");
    this.undoTarget.set(item);
  }

  protected async submitUndo() {
    const item = this.undoTarget();
    const loan = this.historyTarget();
    if (!item || !loan || this.saving()) return;
    this.saving.set(true);
    try {
      await cancelLoanRepayment(item.id, this.undoReason().trim());
      this.undoTarget.set(null);
      await this.loadHistory(loan.id);
      this.reloadTick.update((tick) => tick + 1);
      this.snackbar.info(this.t()("loans.undoDone"));
    } finally {
      this.saving.set(false);
    }
  }

  protected openCancel(row: LoanDto) {
    this.cancelReason.set("");
    this.cancelTarget.set(row);
  }

  protected async submitCancel() {
    const target = this.cancelTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    try {
      await cancelLoan(target.id, this.cancelReason().trim());
      this.cancelTarget.set(null);
      this.reloadTick.update((tick) => tick + 1);
      this.snackbar.info(this.t()("loans.cancelDone"));
    } finally {
      this.saving.set(false);
    }
  }

  private async load(filters: LoanFilters, page: { page: number; limit: number }) {
    this.loading.set(true);
    try {
      const [summary, loans] = await Promise.all([getLoansSummary(filters), listLoans(filters, page)]);
      this.summary.set(summary);
      this.rows.set(loans.items);
      this.meta.set({ total: loans.total, page: loans.page, limit: loans.limit, pages: loans.pages });
    } finally {
      this.loading.set(false);
    }
  }
}
