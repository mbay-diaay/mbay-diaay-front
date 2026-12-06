import { Component, computed, effect, inject, signal } from "@angular/core";

import { isApiMode } from "@/lib/api/config";
import {
  addOperationPhoto,
  createOperation,
  deleteOperation,
  getAgronomyStats,
  listCalendars,
  listOperations,
  listPlans,
  listUpcomingSteps,
  removeOperationPhoto,
  OPERATION_KINDS,
  updateOperation,
  type AgronomyStatsDto,
  type CalendarDto,
  type UpcomingStepDto,
  type OperationDto,
  type OperationKindDto,
  type PlanDto,
} from "@/lib/api/agronomy";
import { mediaSrc } from "@/lib/api/media";
import type { PageMeta } from "@/lib/api/pagination";
import { prepareImage } from "@/lib/image";
import { PageTabsComponent, type PageTab } from "../../../features/commercial/page-tabs.component";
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
} from "@shared/ui";

@Component({
  selector: "app-suivi-page",
  imports: [
    AppShellComponent,
    PageTabsComponent,
    UiPageHeaderComponent,
    UiEmptyComponent,
    UiEmptyStateComponent,
    StatCardsComponent,
    PaginationComponent,
    IconComponent,
    ModalComponent,
    SelectComponent,
    TextFieldComponent,
  ],
  styles: [V2_PAGE_STYLES],
  template: `
    <app-shell [perm]="perms" [area]="t()('nav.item.suivi')">
      <ui-page-header [title]="t()('nav.item.suivi')" [description]="t()('agronomique.suivi.description')">
        @if (apiMode && store.can("operation.write")) {
          <button actions type="button" class="btn btn-primary" (click)="openCreate()">
            <span>Enregistrer une opération</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="add" [size]="16" /></span>
          </button>
        }
      </ui-page-header>

      @if (apiMode) {
        <ui-stat-cards class="rise mt-6" [stats]="stats()" />
        <app-page-tabs class="mt-6" [label]="t()('agro.suivi.tab.label')" [tabs]="tabs()" [value]="view()" (valueChange)="view.set($event)" />

        @if (view() === "done") {
        <div class="toolbar card mt-4">
          <div class="search">
            <ui-icon name="search" [size]="18" />
            <input type="search" placeholder="Rechercher un producteur, une culture ou une note…" [value]="q()" (input)="onSearch($any($event.target).value)" />
          </div>
          @if (scoopFilterOptions().length > 2) {
            <ui-select
              variant="compact"
              leadingIcon="apartment"
              label="Coopérative"
              [options]="scoopFilterOptions()"
              [value]="scoopFilter()"
              [highlight]="!!scoopFilter()"
              (valueChange)="onFilterChange('scoop', $event)"
            />
          }
          <ui-select variant="compact" label="Opération" [options]="kindFilterOptions" [value]="kind()" [highlight]="!!kind()" (valueChange)="onFilterChange('kind', $event)" />
          @if (q() || kind() || scoopFilter()) {
            <button type="button" class="btn btn-ghost" style="height: 40px; padding: 0 14px; font-size: 13px" (click)="resetFilters()">
              Réinitialiser
            </button>
          }
        </div>

        <section class="card mt-4 overflow-x-auto">
          <table class="tbl">
            <thead>
              <tr>
                <th>Date</th>
                <th>Producteur</th>
                <th>Culture</th>
                <th>Opération</th>
                <th>Note</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (row of pager().items(); track row.id) {
                <tr class="row-link" (click)="detailTarget.set(row)">
                  <td>{{ fmtDate(row.doneAt) }}</td>
                  <td class="font-bold">{{ planOf(row.planId)?.producerName ?? "—" }}</td>
                  <td>{{ planOf(row.planId)?.lines?.[row.lineIndex]?.crop ?? "—" }}</td>
                  <td><span class="badge" style="background: var(--v2-sauge); color: var(--v2-foret)">{{ row.kind }}</span></td>
                  <td class="max-w-xs truncate">{{ row.note || "—" }}</td>
                  <td (click)="$event.stopPropagation()">
                    <span class="flex justify-end gap-2">
                      <button type="button" class="act" title="Voir le détail" aria-label="Voir le détail" (click)="detailTarget.set(row)">
                        <ui-icon name="visibility" [size]="18" />
                      </button>
                      @if (store.can("operation.write")) {
                        <button type="button" class="act" title="Modifier l’opération" aria-label="Modifier l’opération" (click)="openEdit(row)">
                          <ui-icon name="edit" [size]="18" />
                        </button>
                        <button type="button" class="act act-danger" title="Supprimer l’opération" aria-label="Supprimer l’opération" (click)="deleteTarget.set(row)">
                          <ui-icon name="delete" [size]="18" />
                        </button>
                      }
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          @if (!pager().items().length && !loading()) {
            <ui-empty-state
              [icon]="q() || kind() || scoopFilter() ? 'search' : 'task_alt'"
              [title]="q() || kind() || scoopFilter() ? t()('emptyState.filtered.title') : 'Aucune opération enregistrée'"
              [description]="q() || kind() || scoopFilter() ? t()('emptyState.filtered.description') : 'Les opérations culturales rattachées aux plans apparaîtront ici.'"
            >
              @if (!(q() || kind() || scoopFilter()) && apiMode && store.can("operation.write")) {
                <button type="button" class="btn btn-primary" (click)="openCreate()">
                  <span>Enregistrer une opération</span>
                  <span class="btn-chip" aria-hidden="true"><ui-icon name="add" [size]="16" /></span>
                </button>
              }
            </ui-empty-state>
          }
          <ui-pagination class="px-5 pb-5" [pager]="pager()" />
        </section>
        } @else {
          <div class="toolbar card mt-4">
            <div class="search">
              <ui-icon name="search" [size]="18" />
              <input type="search" [placeholder]="t()('agro.todo.search')" [attr.aria-label]="t()('agro.todo.search')" [value]="todoQ()" (input)="searchTodo($any($event.target).value)" />
            </div>
          </div>
          <section class="card mt-4 overflow-x-auto">
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ t()("agro.todo.due") }}</th>
                  <th>{{ t()("agro.prod.producer") }}</th>
                  <th>{{ t()("agro.prod.crop") }}</th>
                  <th>{{ t()("agro.todo.operation") }}</th>
                  <th>{{ t()("agro.todo.advice") }}</th>
                  <th>{{ t()("agro.todo.state") }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (step of todoPager.items(); track step.id) {
                  <tr>
                    <td class="whitespace-nowrap">{{ fmtDate(step.dueDate) }}</td>
                    <td><span class="block font-bold">{{ step.producerName }}</span><span class="sub block">{{ step.campaign }}</span></td>
                    <td>{{ step.crop }}{{ step.plotCode ? " · " + step.plotCode : "" }}</td>
                    <td><span class="badge" style="background: var(--v2-sauge); color: var(--v2-foret)">{{ step.kind }}</span></td>
                    <td class="max-w-xs">{{ step.advice || "—" }}</td>
                    <td><span class="badge" [style]="stateTone(step.state)">{{ step.state }}</span></td>
                    <td class="text-right">
                      @if (store.can("operation.write")) {
                        <button type="button" class="act" [title]="t()('agro.todo.record')" [attr.aria-label]="t()('agro.todo.record')" (click)="recordStep(step)">
                          <ui-icon name="task_alt" [size]="18" />
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            @if (!todoPager.items().length) {
              <ui-empty-state icon="calendar_today" [title]="t()('agro.todo.empty')" [description]="t()('agro.todo.emptyHint')" />
            }
            <ui-pagination class="px-5 pb-5" [pager]="todoPager" />
          </section>
        }
      } @else {
        <div class="surface"><ui-empty>{{ t()("commercial.empty") }}</ui-empty></div>
      }
    </app-shell>

    @if (formOpen()) {
      <ui-modal
        [open]="formOpen()"
        [title]="editing() ? 'Modifier l’opération' : 'Enregistrer une opération'"
        icon="task_alt"
        tone="brand"
        (closed)="formOpen.set(false)"
      >
        <div class="grid gap-4">
          @if (!editing()) {
            <ui-select label="Plan (producteur · culture)" [options]="planOptions()" [value]="formPlanId()" (valueChange)="choosePlan($event)" />
            @if (lineOptions().length > 1) {
              <div>
                <p class="lbl mb-2">{{ t()("agro.suivi.line") }}</p>
                <ui-select [label]="t()('agro.suivi.line')" [options]="lineOptions()" [value]="'' + formLine()" (valueChange)="chooseLine($event)" />
              </div>
            }
            @if (stepOptions().length > 1) {
              <div>
                <p class="lbl mb-2">{{ t()("agro.suivi.step") }}</p>
                <ui-select [label]="t()('agro.suivi.step')" [options]="stepOptions()" [value]="formStep()" (valueChange)="chooseStep($event)" />
              </div>
            }
          }
          <div class="grid items-start gap-4 sm:grid-cols-2">
            <ui-select label="Opération" [options]="kindOptions" [value]="formKind()" (valueChange)="formKind.set($any($event))" />
            <ui-text-field label="Date" type="date" [value]="formDate()" (valueChange)="formDate.set($event)" />
          </div>
          @if (formKind() === "récolte") {
            <ui-text-field mask="decimal" [label]="t()('agro.suivi.harvest')" type="number" [placeholder]="t()('agro.suivi.harvestExample')" [value]="formHarvest()" (valueChange)="formHarvest.set($event)" />
          }
          <ui-text-field label="Note" optional="facultatif" placeholder="Ex. : feuilles jaunies sur le bord de la parcelle" [value]="formNote()" (valueChange)="formNote.set($event)" />
        </div>
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="formOpen.set(false)">Annuler</button>
          <button type="button" class="btn btn-primary" [disabled]="saving() || (!editing() && !formPlanId())" (click)="submitForm()">
            <span>{{ editing() ? "Enregistrer" : "Enregistrer" }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="check" [size]="16" /></span>
          </button>
        </div>
      </ui-modal>
    }

    @if (detailTarget(); as op) {
      <ui-modal
        [open]="!!detailTarget()"
        [title]="op.kind + ' · ' + (planOf(op.planId)?.producerName ?? 'Producteur')"
        [description]="(planOf(op.planId)?.lines?.[op.lineIndex]?.crop ?? 'Culture') + ' · ' + fmtDate(op.doneAt)"
        icon="task_alt"
        tone="brand"
        (closed)="detailTarget.set(null)"
      >
        <div class="grid gap-3 text-[13px]">
          <div class="flex items-center justify-between rounded-xl border p-3.5" style="border-color: var(--border)">
            <span class="font-semibold" style="color: var(--ink-2)">Campagne</span>
            <span class="font-bold">{{ planOf(op.planId)?.campaign ?? "—" }}</span>
          </div>
          <div class="rounded-xl border p-3.5" style="border-color: var(--border)">
            <p class="lbl mb-1">Note d’observation</p>
            <p>{{ op.note || "Aucune note saisie." }}</p>
          </div>
          @if (op.harvestKg !== null && op.harvestKg !== undefined) {
            <div class="flex items-center justify-between rounded-xl border p-3.5" style="border-color: var(--border)">
              <span class="font-semibold" style="color: var(--ink-2)">{{ t()("agro.suivi.harvest") }}</span>
              <span class="font-bold">{{ nf.format(op.harvestKg) }}</span>
            </div>
          }
          <div class="rounded-xl border p-3.5" style="border-color: var(--border)">
            <p class="lbl mb-2">{{ t()("agro.suivi.photos") }}</p>
            <div class="flex flex-wrap gap-3">
              @for (photo of op.photos ?? []; track photo.name) {
                <div class="relative">
                  @if (photo.url) {
                    <img class="h-24 w-24 rounded-xl object-cover" [src]="mediaSrc(photo.url)" [alt]="t()('agro.suivi.photos') + ' ' + photo.name" />
                  }
                  @if (store.can("operation.write")) {
                    <button type="button" class="act act-danger absolute right-1 top-1" [title]="t()('agro.suivi.removePhoto')" [attr.aria-label]="t()('agro.suivi.removePhoto')" [disabled]="saving()" (click)="removePhoto(op, photo.name)">
                      <ui-icon name="delete" [size]="16" />
                    </button>
                  }
                </div>
              } @empty {
                <p class="sub">{{ t()("agro.suivi.noPhoto") }}</p>
              }
            </div>
            @if (store.can("operation.write") && (op.photos?.length ?? 0) < 4) {
              <label class="btn btn-ghost mt-3" style="height: 40px; font-size: 13px">
                <ui-icon name="add" [size]="16" />{{ t()("agro.suivi.addPhoto") }}
                <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" [disabled]="saving()" (change)="addPhoto(op, $event)" />
              </label>
            }
            <p class="sub mt-2">{{ t()("agro.suivi.photoHint") }}</p>
          </div>
        </div>
        <div modal-footer class="flex justify-end gap-3">
          @if (store.can("operation.write")) {
            <button type="button" class="btn btn-ghost" (click)="detailTarget.set(null); openEdit(op)">Modifier</button>
          }
          <button type="button" class="btn btn-primary" (click)="detailTarget.set(null)">Fermer</button>
        </div>
      </ui-modal>
    }

    @if (deleteTarget(); as op) {
      <ui-modal
        [open]="!!deleteTarget()"
        title="Supprimer cette opération ?"
        [description]="op.kind + ' du ' + fmtDate(op.doneAt) + ' (' + (planOf(op.planId)?.producerName ?? '—') + ')'"
        icon="delete"
        tone="danger"
        (closed)="deleteTarget.set(null)"
      >
        <p class="text-[13px]" style="color: var(--ink-2)">Cette opération sera retirée du suivi et l’action sera journalisée.</p>
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="deleteTarget.set(null)">Annuler</button>
          <button type="button" class="btn btn-danger" [disabled]="saving()" (click)="confirmDelete(op)">Supprimer</button>
        </div>
      </ui-modal>
    }
  `,
})
export default class SuiviPage {
  protected readonly store = inject(StoreService);
  private readonly snackbar = inject(SnackbarService);
  protected readonly t = inject(LocaleService).t;
  protected readonly apiMode = isApiMode();
  protected readonly perms = ["operation.read"] as const;
  protected readonly fmtDate = fmtDate;

  protected readonly q = signal("");
  protected readonly kind = signal("");
  protected readonly scoopFilter = signal("");
  protected readonly page = signal(1);
  protected readonly limit = signal(20);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private readonly rows = signal<OperationDto[]>([]);
  private readonly meta = signal<PageMeta>({ total: 0, page: 1, limit: 20, pages: 1 });
  private readonly overview = signal<AgronomyStatsDto | null>(null);
  private readonly plans = signal<Map<string, PlanDto>>(new Map());
  private readonly reloadTick = signal(0);

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<OperationDto | null>(null);
  protected readonly formPlanId = signal("");
  protected readonly formKind = signal<OperationKindDto>("semis");
  protected readonly formDate = signal(new Date().toISOString().slice(0, 10));
  protected readonly formNote = signal("");
  protected readonly detailTarget = signal<OperationDto | null>(null);
  protected readonly deleteTarget = signal<OperationDto | null>(null);

  protected readonly scoopFilterOptions = computed<SelectOption[]>(() => [
    { value: "", label: "Toutes les coopératives" },
    ...this.store.state().scoops.map((s) => ({ value: s.id, label: s.name })),
  ]);
  protected readonly kindFilterOptions: SelectOption[] = [{ value: "", label: "Toutes les opérations" }, ...OPERATION_KINDS.map((k) => ({ value: k, label: k }))];
  protected readonly kindOptions: SelectOption[] = OPERATION_KINDS.map((k) => ({ value: k, label: k }));
  protected readonly planOptions = computed<SelectOption[]>(() =>
    [...this.plans().values()]
      .filter((p) => p.status !== "brouillon")
      .map((p) => ({ value: p.id, label: `${p.producerName} · ${p.lines.map((l) => l.crop).join(", ")}` })),
  );

  protected readonly nf = nf;
  protected readonly mediaSrc = mediaSrc;
  protected readonly view = signal("done");
  protected readonly tabs = computed<PageTab[]>(() => [
    { value: "done", label: this.t()("agro.suivi.tab.done") },
    { value: "todo", label: this.t()("agro.suivi.tab.todo") },
  ]);
  protected readonly todoQ = signal("");
  private readonly todoRows = signal<UpcomingStepDto[]>([]);
  private readonly todoMeta = signal<PageMeta>({ total: 0, page: 1, limit: 20, pages: 1 });
  private readonly todoPage = signal(1);
  private readonly todoLimit = signal(20);
  private readonly todoCounts = signal({ late: 0, due: 0, soon: 0 });
  protected readonly todoPager = createServerPager({ items: this.todoRows, meta: this.todoMeta, page: this.todoPage, limit: this.todoLimit });

  private readonly calendars = signal<CalendarDto[]>([]);
  protected readonly formLine = signal(0);
  protected readonly formStep = signal("");
  protected readonly formHarvest = signal("");
  protected readonly lineOptions = computed<SelectOption[]>(() =>
    (this.plans().get(this.formPlanId())?.lines ?? []).map((line, index) => ({ value: String(index), label: line.plotCode ? `${line.crop} · ${line.plotCode}` : line.crop })),
  );
  private readonly lineSteps = computed(() => {
    const plan = this.plans().get(this.formPlanId());
    const crop = plan?.lines[this.formLine()]?.crop.trim().toLowerCase();
    const matching = this.calendars().filter((calendar) => calendar.crop.trim().toLowerCase() === crop);
    // Le calendrier de la coopérative l'emporte sur celui de la zone.
    const calendar = matching.find((entry) => entry.scoopId === plan?.scoopId) ?? matching.find((entry) => !entry.scoopId);
    return calendar?.steps ?? [];
  });
  protected readonly stepOptions = computed<SelectOption[]>(() => [
    { value: "", label: this.t()("agro.suivi.offCalendar") },
    ...this.lineSteps().map((step) => ({ value: step.id, label: `${step.kind} (J${step.offsetDays >= 0 ? "+" : ""}${step.offsetDays})` })),
  ]);

  private readonly serverPager = createServerPager({ items: this.rows, meta: this.meta, page: this.page, limit: this.limit });
  protected readonly pager = computed(() => this.serverPager);

  protected readonly stats = computed<StatCard[]>(() => [
    { label: "Opérations saisies", value: nf.format(this.overview()?.operations ?? 0), sub: "", icon: "task_alt", ...TONE.succes },
    { label: "Campagne active", value: this.overview()?.runningCampaign ?? "—", sub: "", icon: "calendar_month", ...TONE.info },
    { label: "Calendriers validés", value: nf.format(this.overview()?.validatedCalendars ?? 0), sub: "", icon: "verified", ...TONE.neutre },
    { label: this.t()("agro.todo.late"), value: nf.format(this.todoCounts().late), sub: `${this.t()("agro.todo.now")} : ${this.todoCounts().due} · ${this.t()("agro.todo.soon")} : ${this.todoCounts().soon}`, icon: "warning", ...TONE.attente },
  ]);

  constructor() {
    effect(() => {
      if (!this.apiMode) return;
      const page = this.page();
      const limit = this.limit();
      const kind = this.kind();
      const scoopId = this.scoopFilter();
      const q = this.q();
      this.reloadTick();
      void this.load(page, limit, kind, scoopId, q);
    });
    effect(() => {
      if (!this.apiMode) return;
      const filters = { page: this.todoPage(), limit: this.todoLimit(), q: this.todoQ() };
      this.reloadTick();
      void this.loadTodo(filters);
    });
  }

  private async loadTodo(filters: { page: number; limit: number; q: string }) {
    const response = await listUpcomingSteps(filters);
    this.todoMeta.set({ total: response.total, page: response.page, limit: response.limit, pages: response.pages });
    this.todoRows.set(response.items);
    this.todoCounts.set({ late: response.late, due: response.due, soon: response.soon });
  }

  private async load(page: number, limit: number, kind: string, scoopId: string, q: string) {
    this.loading.set(true);
    try {
      const [res, overview, plans, calendars] = await Promise.all([
        listOperations({ page, limit, q, kind: kind || undefined, scoopId: scoopId || undefined }),
        getAgronomyStats(),
        listPlans({ limit: 100 }),
        listCalendars({ status: "validé", limit: 100 }),
      ]);
      this.calendars.set(calendars.items);
      this.meta.set({ total: res.total, page: res.page, limit: res.limit, pages: res.pages });
      this.rows.set(res.items);
      this.overview.set(overview);
      this.plans.set(new Map(plans.items.map((plan) => [plan.id, plan])));
    } finally {
      this.loading.set(false);
    }
  }

  protected planOf(id: string): PlanDto | undefined {
    return this.plans().get(id);
  }

  protected onSearch(value: string) {
    this.q.set(value);
    this.page.set(1);
  }

  protected searchTodo(value: string) {
    this.todoQ.set(value);
    this.todoPage.set(1);
  }

  protected stateTone(state: UpcomingStepDto["state"]) {
    const tone = state === "en retard" ? TONE.erreur : state === "à faire" ? TONE.attente : TONE.info;
    return `background:${tone.bg};color:${tone.fg}`;
  }

  protected choosePlan(planId: string) {
    this.formPlanId.set(planId);
    this.formLine.set(0);
    this.formStep.set("");
  }

  protected chooseLine(line: string) {
    this.formLine.set(Number(line));
    this.formStep.set("");
  }

  protected chooseStep(stepId: string) {
    this.formStep.set(stepId);
    const step = this.lineSteps().find((candidate) => candidate.id === stepId);
    if (step) this.formKind.set(step.kind);
  }

  /** Ouvre la saisie préremplie à partir d'un rappel. */
  protected recordStep(step: UpcomingStepDto) {
    this.openCreate();
    this.formPlanId.set(step.planId);
    this.formLine.set(step.lineIndex);
    this.formStep.set(step.stepId);
    this.formKind.set(step.kind);
  }

  protected async addPhoto(operation: OperationDto, event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file || this.saving()) return;
    await this.changePhotos(async () => addOperationPhoto(operation.id, (await prepareImage(file)).blob));
  }

  protected async removePhoto(operation: OperationDto, slot: string) {
    if (this.saving()) return;
    await this.changePhotos(() => removeOperationPhoto(operation.id, slot));
  }

  private async changePhotos(change: () => Promise<OperationDto>) {
    this.saving.set(true);
    try {
      this.detailTarget.set(await change());
      this.reloadTick.update((value) => value + 1);
    } catch {
      this.snackbar.error(this.t()("agro.suivi.photoError"));
    } finally {
      this.saving.set(false);
    }
  }

  protected onFilterChange(field: "kind" | "scoop", value: string) {
    if (field === "kind") this.kind.set(value);
    else this.scoopFilter.set(value);
    this.page.set(1);
  }

  protected resetFilters() {
    this.q.set("");
    this.kind.set("");
    this.scoopFilter.set("");
    this.page.set(1);
  }

  protected openCreate() {
    this.editing.set(null);
    this.choosePlan(this.planOptions()[0]?.value ?? "");
    this.formHarvest.set("");
    this.formKind.set("semis");
    this.formDate.set(new Date().toISOString().slice(0, 10));
    this.formNote.set("");
    this.formOpen.set(true);
  }

  protected openEdit(row: OperationDto) {
    this.editing.set(row);
    this.formKind.set(row.kind);
    this.formDate.set(row.doneAt.slice(0, 10));
    this.formNote.set(row.note ?? "");
    this.formHarvest.set(row.harvestKg === null || row.harvestKg === undefined ? "" : String(row.harvestKg));
    this.formOpen.set(true);
  }

  protected async submitForm() {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      const target = this.editing();
      if (target) {
        await updateOperation(target.id, {
          kind: this.formKind(),
          doneAt: this.formDate(),
          note: this.formNote().trim(),
          harvestKg: this.harvest(),
        });
        this.snackbar.success("Opération mise à jour.");
      } else {
        await createOperation({
          planId: this.formPlanId(),
          lineIndex: this.formLine(),
          stepId: this.formStep() || undefined,
          harvestKg: this.harvest(),
          kind: this.formKind(),
          doneAt: this.formDate(),
          note: this.formNote().trim() || undefined,
        });
        this.snackbar.success("Opération enregistrée.");
      }
      this.formOpen.set(false);
      this.reloadTick.update((v) => v + 1);
    } catch {
      this.snackbar.error("Impossible d’enregistrer l’opération.");
    } finally {
      this.saving.set(false);
    }
  }

  private harvest(): number | undefined {
    return this.formKind() === "récolte" && this.formHarvest().trim() ? Math.round(Number(this.formHarvest())) : undefined;
  }

  protected async confirmDelete(row: OperationDto) {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      await deleteOperation(row.id);
      this.deleteTarget.set(null);
      this.reloadTick.update((v) => v + 1);
      this.snackbar.info("Opération supprimée.");
    } catch {
      this.snackbar.error("Impossible de supprimer cette opération.");
    } finally {
      this.saving.set(false);
    }
  }
}
