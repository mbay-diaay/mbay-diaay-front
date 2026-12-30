import { Component, computed, effect, inject, signal, untracked } from "@angular/core";
import { RouterLink } from "@angular/router";

import { isApiMode } from "@/lib/api/config";
import {
  cancelFinanceEntry,
  createFinanceEntry,
  getFinanceSummary,
  listFinanceEntries,
  type FinanceEntryDto,
  type FinanceFilters,
  type FinanceKind,
  downloadFinanceTemplate,
  type FinanceSummaryDto,
  updateFinanceEntry,
} from "@/lib/api/finance";
import { saveBlobAsFile } from "@/lib/api/reports";
import type { PageMeta } from "@/lib/api/pagination";
import { fmtDate, nf } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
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
  UiLoadingComponent,
  UiPageHeaderComponent,
  V2_PAGE_STYLES,
  type SelectOption,
  type StatCard,
} from "@shared/ui";

import { injectOwners } from "../../../features/agronomy/owners";
import { FinanceImportDialogComponent } from "../../../features/finance/finance-import-dialog.component";
import { PageTabsComponent, type PageTab } from "../../../features/commercial/page-tabs.component";

const INCOME_CATEGORIES = ["cotisations", "subventions", "prestations", "location", "dons", "autre"];
const EXPENSE_CATEGORIES = [
  "salaires",
  "fonctionnement",
  "loyer",
  "eau_electricite",
  "transport",
  "carburant",
  "entretien",
  "equipement",
  "formation",
  "reunions",
  "communication",
  "frais_bancaires",
  "impots",
  "assurance",
  "autre",
];
const PAYMENT_METHODS = ["especes", "wave", "orange_money", "virement", "cheque", "autre"];
const OTHER = "autre";

const fcfa = (value: number) => `${nf.format(value)} FCFA`;

/** Finances propres de la coopérative : recettes, dépenses, solde et synthèse (isolées par coopérative). */
@Component({
  selector: "app-finances-page",
  imports: [
    AppShellComponent,
    FinanceImportDialogComponent,
    PageTabsComponent,
    RouterLink,
    UiPageHeaderComponent,
    UiEmptyComponent,
    UiEmptyStateComponent,
    UiLoadingComponent,
    PaginationComponent,
    StatCardsComponent,
    IconComponent,
    ModalComponent,
    SelectComponent,
    TextFieldComponent,
  ],
  styles: [V2_PAGE_STYLES],
  template: `
    <app-shell perm="finance.read" [area]="t()('nav.item.finances')">
      <ui-page-header [title]="t()('nav.item.finances')" [description]="t()('finance.description')">
        @if (apiMode) {
          <button actions type="button" class="btn btn-ghost" [title]="t()('finance.template.hint')" (click)="downloadTemplate()">
            <ui-icon name="download" [size]="18" />
            <span>{{ t()("finance.template.button") }}</span>
          </button>
        }
        @if (apiMode && store.can("finance.write")) {
          <button actions type="button" class="btn btn-ghost" (click)="importOpen.set(true)">
            <ui-icon name="upload_file" [size]="18" />
            <span>{{ t()("finance.import.button") }}</span>
          </button>
        }
        @if (store.can("finance.write")) {
          <button actions type="button" class="btn btn-primary" (click)="openCreate()">
            <span>{{ t()("finance.new") }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="add" [size]="16" /></span>
          </button>
        }
      </ui-page-header>

      @if (apiMode) {
        <section class="card mt-6 p-5" aria-labelledby="finance-hint">
          <h2 id="finance-hint" class="font-bold">{{ t()("finance.hint.title") }}</h2>
          <p class="sub mt-2">{{ t()("finance.hint.body") }}</p>
          <p class="mt-2"><a routerLink="/dashboard/compte-cooperative" class="link">{{ t()("nav.item.operating") }}</a></p>
        </section>

        <ui-stat-cards class="rise mt-6" [stats]="stats()" />

        <app-page-tabs class="mt-6" [label]="t()('finance.tab.label')" [tabs]="tabs()" [value]="view()" (valueChange)="show($event)" />

        <div class="toolbar card mt-4">
          <div class="search">
            <ui-icon name="search" [size]="18" />
            <input type="search" [placeholder]="t()('finance.search')" [attr.aria-label]="t()('finance.search')" [value]="q()" (input)="filter('q', $any($event.target).value)" />
          </div>
          <ui-select variant="compact" leadingIcon="payments" [label]="t()('finance.filter.kind')" [options]="kindFilterOptions()" [value]="kind()" [highlight]="!!kind()" (valueChange)="filter('kind', $event)" />
          <ui-select variant="compact" leadingIcon="sell" [label]="t()('finance.filter.category')" [options]="categoryFilterOptions()" [value]="category()" [highlight]="!!category()" (valueChange)="filter('category', $event)" />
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
          @if (view() === "entries") {
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ t()("finance.col.date") }}</th>
                  <th>{{ t()("finance.col.kind") }}</th>
                  <th>{{ t()("finance.col.category") }}</th>
                  <th>{{ t()("finance.col.label") }}</th>
                  <th>{{ t()("finance.col.counterparty") }}</th>
                  <th>{{ t()("finance.col.reference") }}</th>
                  <th>{{ t()("finance.col.method") }}</th>
                  <th>{{ t()("agro.owner.column") }}</th>
                  <th class="num">{{ t()("finance.col.amount") }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (row of pager.items(); track row.id) {
                  <tr>
                    <td>{{ fmtDate(row.entryDate) }}</td>
                    <td>
                      <span class="badge" [style.background]="row.kind === 'recette' ? tone.succes.bg : tone.attente.bg" [style.color]="row.kind === 'recette' ? tone.succes.fg : tone.attente.fg">{{ kindLabel(row.kind) }}</span>
                    </td>
                    <td>{{ categoryLabel(row.kind, row.category) }}</td>
                    <td class="font-bold" [style.text-decoration]="row.cancelledAt ? 'line-through' : null">{{ row.label }}</td>
                    <td>{{ row.counterparty || "—" }}</td>
                    <td>{{ row.reference || "—" }}</td>
                    <td>{{ methodLabel(row.paymentMethod) }}</td>
                    <td>{{ owners.label(row.scoopId) }}</td>
                    <td class="num font-bold" [style.text-decoration]="row.cancelledAt ? 'line-through' : null">{{ row.kind === "recette" ? "+" : "−" }} {{ nf.format(row.amountFcfa) }}</td>
                    <td class="num">
                      @if (row.cancelledAt) {
                        <span class="badge" [style.background]="tone.erreur.bg" [style.color]="tone.erreur.fg" [title]="row.cancelReason ?? ''">{{ t()("finance.cancelled") }}</span>
                      } @else if (owners.canManage("finance.write", row.scoopId)) {
                        <div class="flex justify-end gap-2">
                          <button type="button" class="btn btn-ghost" (click)="openCancel(row)">{{ t()("finance.cancel") }}</button>
                          <button type="button" class="btn btn-ghost" (click)="openEdit(row)">
                            <ui-icon name="edit" [size]="16" />
                            <span>{{ t()("finance.edit") }}</span>
                          </button>
                        </div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            @if (!pager.items().length && !loading()) {
              <ui-empty-state icon="account_balance" [title]="t()('finance.empty')" [description]="t()('finance.emptyHint')" />
            }
            <ui-pagination class="px-5 pb-5" [pager]="pager" />
          } @else {
            @if (summary(); as data) {
              <div class="grid gap-6 p-5 lg:grid-cols-2">
                <div>
                  <h3 class="font-bold mb-3">{{ t()("finance.summary.byCategory") }}</h3>
                  <table class="tbl">
                    <tbody>
                      @for (row of data.byCategory; track row.kind + row.category) {
                        <tr>
                          <td>{{ categoryLabel(row.kind, row.category) }}</td>
                          <td>
                            <span class="badge" [style.background]="row.kind === 'recette' ? tone.succes.bg : tone.attente.bg" [style.color]="row.kind === 'recette' ? tone.succes.fg : tone.attente.fg">{{ kindLabel(row.kind) }}</span>
                          </td>
                          <td class="num font-bold">{{ nf.format(row.totalFcfa) }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <div>
                  <h3 class="font-bold mb-3">{{ t()("finance.summary.byMonth") }}</h3>
                  <table class="tbl">
                    <thead>
                      <tr>
                        <th>{{ t()("finance.summary.month") }}</th>
                        <th class="num">{{ t()("finance.stat.income") }}</th>
                        <th class="num">{{ t()("finance.stat.expense") }}</th>
                        <th class="num">{{ t()("finance.stat.balance") }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (row of data.byMonth; track row.month) {
                        <tr>
                          <td>{{ monthLabel(row.month) }}</td>
                          <td class="num">{{ nf.format(row.incomeFcfa) }}</td>
                          <td class="num">{{ nf.format(row.expenseFcfa) }}</td>
                          <td class="num font-bold">{{ nf.format(row.balanceFcfa) }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
              @if (!data.byCategory.length) {
                <ui-empty-state icon="account_balance" [title]="t()('finance.summary.empty')" [description]="t()('finance.summary.emptyHint')" />
              }
            }
          }
        </section>
      } @else {
        <div class="surface"><ui-empty>{{ t()("commercial.empty") }}</ui-empty></div>
      }
    </app-shell>

    @if (importOpen()) {
      <app-finance-import-dialog [scoops]="scoopChoices()" [initialScoop]="scoopFilter()" (closed)="importOpen.set(false)" (imported)="afterImport()" />
    }

    @if (createOpen()) {
      <ui-modal [open]="true" [title]="t()(editTarget() ? 'finance.edit.title' : 'finance.form.title')" [description]="t()(editTarget() ? 'finance.edit.hint' : 'finance.form.hint')" icon="account_balance" tone="brand" (closed)="createOpen.set(false)">
        <div class="grid gap-4">
          @if (!editTarget() && scoopChoices().length > 1) {
            <div>
              <p class="lbl mb-2">{{ t()("finance.form.scoop") }}</p>
              <ui-select [label]="t()('finance.form.scoop')" [options]="scoopChoices()" [value]="formScoop()" (valueChange)="formScoop.set($event)" />
            </div>
          }
          <div class="grid items-start gap-4 sm:grid-cols-2">
            <div>
              <p class="lbl mb-2">{{ t()("finance.form.kind") }}</p>
              <ui-select [label]="t()('finance.form.kind')" [options]="kindOptions()" [value]="formKind()" (valueChange)="changeKind($event)" />
            </div>
            <div>
              <p class="lbl mb-2">{{ t()("finance.form.category") }}</p>
              <ui-select [label]="t()('finance.form.category')" [options]="formCategoryOptions()" [value]="formCategory()" (valueChange)="formCategory.set($event)" />
            </div>
          </div>
          @if (formCategory() === "autre") {
            <ui-text-field [label]="t()('finance.form.otherCategory')" [placeholder]="t()('finance.ph.otherCategory')" [maxlength]="60" [value]="formOtherCategory()" (valueChange)="formOtherCategory.set($event)" />
          }
          <ui-text-field [label]="t()('finance.form.label')" [placeholder]="t()('finance.ph.label')" [maxlength]="240" [value]="formLabel()" (valueChange)="formLabel.set($event)" />
          <div class="grid items-start gap-4 sm:grid-cols-2">
            <ui-text-field mask="digits" type="number" [label]="t()('finance.form.amount')" [placeholder]="t()('finance.ph.amount')" [value]="formAmount()" (valueChange)="formAmount.set($event)" />
            <ui-text-field type="date" [label]="t()('finance.form.date')" [value]="formDate()" (valueChange)="formDate.set($event)" />
          </div>
          <div>
            <p class="lbl mb-2">{{ t()("finance.form.method") }}</p>
            <ui-select [label]="t()('finance.form.method')" [options]="methodOptions()" [value]="formMethod()" (valueChange)="formMethod.set($event)" />
          </div>
          @if (formMethod() === "autre") {
            <ui-text-field [label]="t()('finance.form.otherMethod')" [maxlength]="60" [value]="formOtherMethod()" (valueChange)="formOtherMethod.set($event)" />
          }
          <div class="grid items-start gap-4 sm:grid-cols-2">
            <ui-text-field [label]="t()('finance.form.counterparty')" [optional]="t()('finance.form.optional')" [placeholder]="t()('finance.ph.counterparty')" [maxlength]="200" [value]="formCounterparty()" (valueChange)="formCounterparty.set($event)" />
            <ui-text-field [label]="t()('finance.form.reference')" [optional]="t()('finance.form.optional')" [placeholder]="t()('finance.ph.reference')" [maxlength]="120" [value]="formReference()" (valueChange)="formReference.set($event)" />
          </div>
          <ui-text-field [label]="t()('finance.form.note')" [optional]="t()('finance.form.optional')" [maxlength]="1000" [value]="formNote()" (valueChange)="formNote.set($event)" />
        </div>
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="createOpen.set(false)">{{ t()("common.cancel") }}</button>
          <button type="button" class="btn btn-primary" [disabled]="!canSave()" (click)="submitForm()">
            <span>{{ t()(editTarget() ? "finance.edit.save" : "finance.form.save") }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="arrow_forward" [size]="16" /></span>
          </button>
        </div>
      </ui-modal>
    }

    @if (cancelTarget(); as target) {
      <ui-modal [open]="true" [title]="t()('finance.cancelTitle')" [description]="t()('finance.cancelHint')" icon="undo" tone="danger" (closed)="cancelTarget.set(null)">
        <p class="sub mb-3">{{ target.label }} · {{ nf.format(target.amountFcfa) }} FCFA</p>
        <ui-text-field [placeholder]="t()('finance.ph.reason')" [label]="t()('finance.cancelReason')" [maxlength]="400" [value]="cancelReason()" (valueChange)="cancelReason.set($event)" />
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="cancelTarget.set(null)">{{ t()("finance.cancelBack") }}</button>
          <button type="button" class="btn btn-primary" [disabled]="saving() || !cancelReason().trim()" (click)="submitCancel()">{{ t()("finance.cancelConfirm") }}</button>
        </div>
      </ui-modal>
    }
  `,
})
export default class FinancesPage {
  protected readonly store = inject(StoreService);
  private readonly snackbar = inject(SnackbarService);

  protected async downloadTemplate(): Promise<void> {
    try {
      saveBlobAsFile(await downloadFinanceTemplate(), "modele-suivi-financier.xlsx");
    } catch {
      this.snackbar.error(this.t()("finance.template.failed"));
    }
  }
  protected readonly t = inject(LocaleService).t;
  protected readonly apiMode = isApiMode();
  protected readonly nf = nf;
  protected readonly fmtDate = fmtDate;
  protected readonly tone = TONE;
  protected readonly owners = injectOwners();

  protected readonly view = signal("entries");
  protected readonly tabs = computed<PageTab[]>(() => [
    { value: "entries", label: this.t()("finance.tab.entries") },
    { value: "summary", label: this.t()("finance.tab.summary") },
  ]);

  protected readonly q = signal("");
  protected readonly kind = signal("");
  protected readonly category = signal("");
  protected readonly fromDate = signal("");
  protected readonly toDate = signal("");
  protected readonly scoopFilter = signal("");
  protected readonly hasFilters = computed(() => !!(this.q() || this.kind() || this.category() || this.fromDate() || this.toDate() || this.scoopFilter()));
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private readonly reloadTick = signal(0);

  private readonly page = signal(1);
  private readonly limit = signal(20);
  private readonly meta = signal<PageMeta>({ total: 0, page: 1, limit: 20, pages: 1 });
  private readonly rows = signal<FinanceEntryDto[]>([]);
  protected readonly pager = createServerPager({ items: this.rows, meta: this.meta, page: this.page, limit: this.limit });
  protected readonly summary = signal<FinanceSummaryDto | null>(null);

  protected readonly stats = computed<StatCard[]>(() => {
    const data = this.summary();
    const balance = data?.balanceFcfa ?? 0;
    return [
      { label: this.t()("finance.stat.income"), value: fcfa(data?.incomeFcfa ?? 0), sub: "", icon: "payments", ...TONE.succes },
      { label: this.t()("finance.stat.expense"), value: fcfa(data?.expenseFcfa ?? 0), sub: "", icon: "sell", ...TONE.attente },
      { label: this.t()("finance.stat.balance"), value: fcfa(balance), sub: "", icon: "account_balance_wallet", ...(balance < 0 ? TONE.erreur : TONE.info) },
    ];
  });

  protected readonly kindFilterOptions = computed<SelectOption[]>(() => [
    { value: "", label: this.t()("finance.filter.allKinds") },
    { value: "recette", label: this.kindLabel("recette") },
    { value: "dépense", label: this.kindLabel("dépense") },
  ]);
  protected readonly categoryFilterOptions = computed<SelectOption[]>(() => {
    const kind = this.kind();
    const income = kind === "dépense" ? [] : INCOME_CATEGORIES.filter((code) => code !== OTHER).map((code) => ({ value: code, label: this.categoryLabel("recette", code) }));
    const expense = kind === "recette" ? [] : EXPENSE_CATEGORIES.filter((code) => code !== OTHER).map((code) => ({ value: code, label: this.categoryLabel("dépense", code) }));
    return [{ value: "", label: this.t()("finance.filter.allCategories") }, ...income, ...expense];
  });

  protected readonly importOpen = signal(false);
  protected readonly createOpen = signal(false);
  /** Écriture en cours de modification ; `null` : le formulaire en crée une nouvelle. */
  protected readonly editTarget = signal<FinanceEntryDto | null>(null);
  protected readonly formScoop = signal("");
  protected readonly formKind = signal<FinanceKind>("dépense");
  protected readonly formCategory = signal("fonctionnement");
  protected readonly formOtherCategory = signal("");
  protected readonly formLabel = signal("");
  protected readonly formAmount = signal("");
  protected readonly formDate = signal("");
  protected readonly formMethod = signal("especes");
  protected readonly formOtherMethod = signal("");
  protected readonly formCounterparty = signal("");
  protected readonly formReference = signal("");
  protected readonly formNote = signal("");
  /** Une écriture appartient toujours à une coopérative : le choix « zone » n'existe pas ici. */
  protected readonly scoopChoices = computed(() => this.owners.createOptions().filter((option) => option.value !== ""));
  protected readonly kindOptions = computed<SelectOption[]>(() => [
    { value: "dépense", label: this.kindLabel("dépense") },
    { value: "recette", label: this.kindLabel("recette") },
  ]);
  protected readonly formCategoryOptions = computed<SelectOption[]>(() =>
    (this.formKind() === "recette" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((code) => ({ value: code, label: this.categoryLabel(this.formKind(), code) })),
  );
  protected readonly methodOptions = computed<SelectOption[]>(() => PAYMENT_METHODS.map((code) => ({ value: code, label: this.methodLabel(code) })));
  protected readonly canSave = computed(
    () =>
      !this.saving() &&
      !!this.formScoop() &&
      !!this.formLabel().trim() &&
      Number(this.formAmount()) >= 1 &&
      !!this.formDate() &&
      (this.formCategory() !== OTHER || !!this.formOtherCategory().trim()) &&
      (this.formMethod() !== OTHER || !!this.formOtherMethod().trim()),
  );

  protected readonly cancelTarget = signal<FinanceEntryDto | null>(null);
  protected readonly cancelReason = signal("");

  constructor() {
    effect(() => {
      if (!this.apiMode) return;
      const request = {
        filters: this.filters(),
        page: { page: this.page(), limit: this.limit() },
        view: this.view(),
        tick: this.reloadTick(),
      };
      untracked(() => void this.load(request.filters, request.page, request.view));
    });
  }

  private filters(): FinanceFilters {
    return {
      scoopId: this.scoopFilter(),
      kind: (this.kind() || undefined) as FinanceKind | undefined,
      category: this.category(),
      q: this.q(),
      fromDate: this.fromDate(),
      toDate: this.toDate(),
    };
  }

  protected kindLabel(kind: FinanceKind): string {
    return this.t()(kind === "recette" ? "finance.kind.recette" : "finance.kind.depense");
  }

  /** Catégorie proposée : libellé traduit ; catégorie saisie en toutes lettres : telle quelle. */
  protected categoryLabel(kind: FinanceKind, code: string): string {
    const known = kind === "recette" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!known.includes(code)) return code;
    return this.t()(`finance.${kind === "recette" ? "income" : "expense"}.${code}` as MessageKey);
  }

  protected methodLabel(code: string): string {
    if (!code) return "—";
    return PAYMENT_METHODS.includes(code) ? this.t()(`finance.method.${code}` as MessageKey) : code;
  }

  protected monthLabel(month: string): string {
    return `${month.slice(5, 7)}/${month.slice(0, 4)}`;
  }

  protected show(view: string) {
    this.view.set(view);
  }

  protected filter(name: "q" | "kind" | "category" | "fromDate" | "toDate" | "scoopFilter", value: string) {
    this[name].set(value);
    if (name === "kind") this.category.set("");
    this.page.set(1);
  }

  protected reset() {
    this.q.set("");
    this.kind.set("");
    this.category.set("");
    this.fromDate.set("");
    this.toDate.set("");
    this.scoopFilter.set("");
    this.page.set(1);
  }

  protected changeKind(value: string) {
    this.formKind.set(value as FinanceKind);
    this.formCategory.set(value === "recette" ? "cotisations" : "fonctionnement");
    this.formOtherCategory.set("");
  }

  protected afterImport() {
    this.importOpen.set(false);
    this.page.set(1);
    this.reloadTick.update((tick) => tick + 1);
  }

  protected openCreate() {
    this.editTarget.set(null);
    this.formScoop.set(this.scoopFilter() || this.scoopChoices()[0]?.value || "");
    this.changeKind("dépense");
    this.formLabel.set("");
    this.formAmount.set("");
    this.formDate.set(new Date().toISOString().slice(0, 10));
    this.formMethod.set("especes");
    this.formOtherMethod.set("");
    this.formCounterparty.set("");
    this.formReference.set("");
    this.formNote.set("");
    this.createOpen.set(true);
  }

  protected openEdit(row: FinanceEntryDto) {
    const categories = row.kind === "recette" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    // « autre » demande une précision : une valeur en toutes lettres la remplit, et « autre » tout court reste « autre ».
    const isListed = (codes: string[], value: string) => value !== OTHER && codes.includes(value);
    this.editTarget.set(row);
    this.formScoop.set(row.scoopId);
    this.formKind.set(row.kind);
    this.formCategory.set(isListed(categories, row.category) ? row.category : OTHER);
    this.formOtherCategory.set(isListed(categories, row.category) ? "" : row.category);
    this.formLabel.set(row.label);
    this.formAmount.set(String(row.amountFcfa));
    this.formDate.set(row.entryDate);
    this.formMethod.set(!row.paymentMethod || isListed(PAYMENT_METHODS, row.paymentMethod) ? row.paymentMethod : OTHER);
    this.formOtherMethod.set(isListed(PAYMENT_METHODS, row.paymentMethod) ? "" : row.paymentMethod);
    this.formCounterparty.set(row.counterparty);
    this.formReference.set(row.reference);
    this.formNote.set(row.note);
    this.createOpen.set(true);
  }

  protected async submitForm() {
    if (!this.canSave()) return;
    this.saving.set(true);
    try {
      const target = this.editTarget();
      const fields = {
        kind: this.formKind(),
        category: this.formCategory() === OTHER ? this.formOtherCategory().trim() : this.formCategory(),
        label: this.formLabel().trim(),
        amountFcfa: Math.round(Number(this.formAmount())),
        entryDate: this.formDate(),
        paymentMethod: this.formMethod() === OTHER ? this.formOtherMethod().trim() : this.formMethod(),
        counterparty: this.formCounterparty().trim(),
        reference: this.formReference().trim(),
        note: this.formNote().trim(),
      };
      if (target) await updateFinanceEntry(target.id, fields);
      else await createFinanceEntry({ scoopId: this.formScoop(), ...fields });
      this.createOpen.set(false);
      this.reloadTick.update((tick) => tick + 1);
      this.snackbar.success(this.t()(target ? "finance.edit.done" : "finance.saved"));
    } catch (error) {
      if (!this.editTarget()) throw error;
      this.snackbar.error(this.t()("finance.edit.failed"));
    } finally {
      this.saving.set(false);
    }
  }

  protected openCancel(row: FinanceEntryDto) {
    this.cancelReason.set("");
    this.cancelTarget.set(row);
  }

  protected async submitCancel() {
    const target = this.cancelTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    try {
      await cancelFinanceEntry(target.id, this.cancelReason().trim());
      this.cancelTarget.set(null);
      this.reloadTick.update((tick) => tick + 1);
      this.snackbar.info(this.t()("finance.cancelDone"));
    } finally {
      this.saving.set(false);
    }
  }

  private async load(filters: FinanceFilters, page: { page: number; limit: number }, view: string) {
    this.loading.set(true);
    try {
      const [summary, entries] = await Promise.all([getFinanceSummary(filters), view === "entries" ? listFinanceEntries(filters, page) : Promise.resolve(null)]);
      this.summary.set(summary);
      if (entries) {
        this.rows.set(entries.items);
        this.meta.set({ total: entries.total, page: entries.page, limit: entries.limit, pages: entries.pages });
      }
    } finally {
      this.loading.set(false);
    }
  }
}
