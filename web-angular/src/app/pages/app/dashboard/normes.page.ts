import { Component, computed, effect, inject, signal, untracked } from "@angular/core";

import { isApiMode } from "@/lib/api/config";
import { listProductionNorms, saveProductionNorm, type ProductionNormDto } from "@/lib/api/exploitation";
import { fmtDate, nf } from "@/lib/format";
import { inScope, isConsolidated } from "@/lib/scope";
import { cropDrawing } from "../../../features/agronomy/crop-drawing";
import { AppShellComponent } from "@shared/app-shell.component";
import { LocaleService } from "@shared/locale.service";
import { StoreService } from "@shared/store.service";
import {
  IconComponent,
  ModalComponent,
  SelectComponent,
  SnackbarService,
  StatCardsComponent,
  TextFieldComponent,
  TONE,
  UiEmptyComponent,
  UiPageHeaderComponent,
  V2_PAGE_STYLES,
  type SelectOption,
  type StatCard,
} from "@shared/ui";

/** Référentiels de production des Niayes : valeurs à l'hectare auxquelles les comptes sont comparés. */
@Component({
  selector: "app-normes-page",
  imports: [AppShellComponent, UiPageHeaderComponent, UiEmptyComponent, IconComponent, ModalComponent, SelectComponent, StatCardsComponent, TextFieldComponent],
  styles: [
    V2_PAGE_STYLES,
    `
      .crop {
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .drawing {
        display: grid;
        height: 52px;
        width: 52px;
        flex-shrink: 0;
        place-items: center;
        border-radius: 16px;
        background: var(--v2-sauge);
        font-size: 28px;
        line-height: 1;
      }
      .margin {
        border-radius: 18px;
        background: var(--v2-foret);
        color: var(--v2-blanc);
        padding: 14px 16px;
      }
      .margin .mono {
        color: var(--v2-citron);
      }
      .margin strong {
        display: block;
        margin-top: 4px;
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums;
      }
      .margin.pending {
        border: 1.5px dashed var(--v2-gris-trait);
        background: var(--v2-creme);
        color: var(--v2-gris-texte);
      }
      .margin.pending .mono {
        color: var(--v2-ardoise);
      }
      .margin.pending strong {
        font-size: 15px;
        letter-spacing: 0;
      }
      .line {
        display: flex;
        align-items: center;
        gap: 12px;
        border-top: 1px solid var(--v2-separateur);
        padding: 11px 0;
      }
      .line dt {
        flex: 1;
        min-width: 0;
        font-size: 13px;
        font-weight: 600;
        color: var(--v2-gris-texte);
      }
      .line dd {
        font-size: 14px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .foot {
        margin-top: auto;
        border-top: 1px solid var(--v2-separateur);
        background: var(--v2-creme);
        padding: 14px 20px;
      }
    `,
  ],
  template: `
    <app-shell [perm]="perms" [area]="t()('nav.item.normes')">
      <ui-page-header [title]="t()('nav.item.normes')" [description]="t()('exploitation.norms.description')">
        @if (apiMode && canEdit()) {
          <button actions type="button" class="btn btn-primary" (click)="open(null)">
            <span>{{ t()("exploitation.norms.add") }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="add" [size]="16" /></span>
          </button>
        }
      </ui-page-header>

      @if (apiMode) {
        <ui-stat-cards class="rise mt-6" [stats]="stats()" />

        @if (scopeOptions().length > 1) {
          <div class="card mt-4 max-w-md p-4">
            <p class="lbl">{{ t()("exploitation.norms.scope") }}</p>
            <ui-select [label]="t()('exploitation.norms.scope')" [options]="scopeOptions()" [value]="scoopId()" (valueChange)="chooseScope($event)" />
          </div>
        }

        <div class="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          @for (norm of norms(); track norm.cropKey) {
            <article class="card crop rise">
              <div class="flex items-center gap-3 p-5 pb-4">
                <span class="drawing" aria-hidden="true">{{ drawing(norm.cropKey) }}</span>
                <div class="min-w-0 flex-1">
                  <h2 class="text-lg font-extrabold leading-tight break-words">{{ norm.crop }}</h2>
                  <span class="badge mt-1" [style.background]="status(norm).tone.bg" [style.color]="status(norm).tone.fg">{{ t()(status(norm).label) }}</span>
                  @if (scoopId()) {
                    <span class="sub mt-1 block">{{ t()(norm.origin === "coop" ? "exploitation.norms.fromCoop" : "exploitation.norms.fromZone") }}</span>
                  }
                </div>
                @if (canEdit()) {
                  <button type="button" class="act" [attr.aria-label]="t()('exploitation.norms.edit') + ' · ' + norm.crop" [title]="t()('exploitation.norms.edit')" (click)="open(norm)">
                    <ui-icon name="edit" [size]="18" />
                  </button>
                }
              </div>

              <div class="px-5">
                <div class="margin" [class.pending]="margin(norm) === null">
                  <span class="mono">{{ t()("exploitation.norms.margin") }}</span>
                  <strong>{{ margin(norm) ?? t()("exploitation.norms.pending") }}</strong>
                </div>
                <dl class="mt-2">
                  <div class="line">
                    <dt>{{ t()("exploitation.norms.yield") }}</dt>
                    <dd [class.zero]="norm.yieldKgHa === null">{{ value(norm.yieldKgHa, "kg") }}</dd>
                  </div>
                  <div class="line">
                    <dt>{{ t()("exploitation.norms.revenue") }}</dt>
                    <dd [class.zero]="norm.revenueHaFcfa === null">{{ value(norm.revenueHaFcfa, "FCFA") }}</dd>
                  </div>
                  <div class="line">
                    <dt>{{ t()("exploitation.norms.charges") }}</dt>
                    <dd [class.zero]="norm.chargesHaFcfa === null">{{ value(norm.chargesHaFcfa, "FCFA") }}</dd>
                  </div>
                </dl>
              </div>

              <div class="foot">
                <p class="mono">{{ t()("exploitation.norms.source") }}</p>
                <p class="mt-1 text-sm font-bold break-words">{{ norm.source || t()("exploitation.norms.noSource") }}</p>
                @if (norm.updatedAt) {
                  <p class="sub">{{ t()("exploitation.norms.updated") }} {{ fmtDate(norm.updatedAt) }}</p>
                }
              </div>
            </article>
          }
        </div>

        <div class="notice mt-4" [style.background]="tone.info.bg" [style.color]="tone.info.fg">
          <ui-icon name="info" [size]="20" />
          <span>{{ t()(canEdit() ? "exploitation.norms.footEditor" : "exploitation.norms.foot") }}</span>
        </div>
      } @else {
        <div class="surface"><ui-empty>{{ t()("commercial.empty") }}</ui-empty></div>
      }
    </app-shell>

    @if (editing()) {
      <ui-modal [open]="true" [title]="t()('exploitation.norms.formTitle')" [description]="t()(scoopId() ? 'exploitation.norms.coopHint' : 'exploitation.norms.formHint')" icon="analytics" tone="brand" (closed)="editing.set(false)">
        <div class="grid gap-4">
          <ui-text-field [label]="t()('apercu.col.crop')" [placeholder]="t()('commercial.ph.product')" [value]="crop()" [disabled]="renaming()" (valueChange)="crop.set($event)" />
          <div class="grid items-start gap-4 sm:grid-cols-2">
            <ui-text-field mask="decimal" [label]="t()('exploitation.norms.yield')" type="number" [value]="yieldKg()" (valueChange)="yieldKg.set($event)" />
            <ui-text-field mask="decimal" [label]="t()('exploitation.norms.revenue')" type="number" [value]="revenue()" (valueChange)="revenue.set($event)" />
          </div>
          <ui-text-field mask="decimal" [label]="t()('exploitation.norms.charges')" type="number" [value]="charges()" (valueChange)="charges.set($event)" />
          <ui-text-field [label]="t()('exploitation.norms.source')" [placeholder]="t()('exploitation.norms.sourceExample')" [value]="source()" (valueChange)="source.set($event)" />
        </div>
        <div modal-footer class="flex justify-end gap-3">
          <button type="button" class="btn btn-ghost" (click)="editing.set(false)">{{ t()("common.cancel") }}</button>
          <button type="button" class="btn btn-primary" [disabled]="saving() || !crop().trim()" (click)="save()">
            <span>{{ t()("commercial.prices.save") }}</span>
            <span class="btn-chip" aria-hidden="true"><ui-icon name="arrow_forward" [size]="16" /></span>
          </button>
        </div>
      </ui-modal>
    }
  `,
})
export default class NormesPage {
  private readonly store = inject(StoreService);
  private readonly snackbar = inject(SnackbarService);
  protected readonly t = inject(LocaleService).t;
  protected readonly apiMode = isApiMode();
  protected readonly perms = ["exploitation.read"] as const;
  protected readonly fmtDate = fmtDate;
  /** Coopérative choisie ; `null` : choix par défaut selon la session. */
  private readonly chosenScope = signal<string | null>(null);
  private readonly ownScoops = computed(() => {
    const state = this.store.state();
    return inScope(
      state.scoops.map((scoop) => ({ scoopId: scoop.id, name: scoop.name })),
      state.session,
    );
  });
  /** La zone pour le réseau ; sa propre coopérative pour un compte limité à une seule. */
  protected readonly scoopId = computed(() => {
    const chosen = this.chosenScope();
    if (chosen !== null) return chosen;
    const own = this.ownScoops();
    return isConsolidated(this.store.state().session) || own.length !== 1 ? "" : own[0]!.scoopId;
  });
  protected readonly scopeOptions = computed<SelectOption[]>(() => {
    const own = this.ownScoops().map((scoop) => ({ value: scoop.scoopId, label: scoop.name }));
    const zone = { value: "", label: this.t()("exploitation.norms.zone") };
    return [zone, ...own];
  });
  /** La référence de la zone est réservée au super administrateur ; chaque coopérative écrit les siennes. */
  protected readonly canEdit = computed(() =>
    this.scoopId() ? this.store.can("norm.manage") || this.store.can("role.configure") : this.store.can("role.configure"),
  );
  /** En modification, le nom identifie la fiche : le changer en créerait une seconde. */
  protected readonly renaming = signal(false);
  protected readonly norms = signal<ProductionNormDto[]>([]);
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly crop = signal("");
  protected readonly yieldKg = signal("");
  protected readonly revenue = signal("");
  protected readonly charges = signal("");
  protected readonly source = signal("");

  constructor() {
    effect(() => {
      const scoopId = this.scoopId();
      if (this.apiMode) untracked(() => void this.load(scoopId));
    });
  }

  protected chooseScope(scoopId: string) {
    this.chosenScope.set(scoopId);
  }

  protected readonly tone = TONE;

  protected readonly stats = computed<StatCard[]>(() => {
    const t = this.t();
    const norms = this.norms();
    const complete = norms.filter((norm) => this.margin(norm) !== null).length;
    const pending = norms.length - complete;
    return [
      { label: t("exploitation.norms.stat.crops"), value: nf.format(norms.length), sub: "", icon: "grass", bg: "", fg: "" },
      { label: t("exploitation.norms.stat.complete"), value: nf.format(complete), sub: t("exploitation.norms.stat.completeHint"), icon: "check_circle", ...TONE.succes },
      { label: t("exploitation.norms.stat.pending"), value: nf.format(pending), sub: "", icon: "schedule", ...(pending ? TONE.attente : TONE.neutre) },
      { label: t("exploitation.norms.stat.sourced"), value: nf.format(norms.filter((norm) => norm.source).length), sub: "", icon: "info", ...TONE.info },
    ];
  });

  protected drawing(cropKey: string): string {
    return cropDrawing(cropKey);
  }

  /** Une référence est complète quand le revenu et les charges à l'hectare sont connus. */
  protected status(norm: ProductionNormDto) {
    if (this.margin(norm) !== null) return { label: "exploitation.norms.state.complete", tone: TONE.succes } as const;
    const started = norm.yieldKgHa !== null || norm.revenueHaFcfa !== null || norm.chargesHaFcfa !== null;
    return started
      ? ({ label: "exploitation.norms.state.partial", tone: TONE.info } as const)
      : ({ label: "exploitation.norms.state.missing", tone: TONE.attente } as const);
  }

  protected value(amount: number | null, unit: string): string {
    return amount === null ? "—" : `${nf.format(amount)} ${unit}`;
  }

  protected margin(norm: ProductionNormDto): string | null {
    return norm.revenueHaFcfa === null || norm.chargesHaFcfa === null ? null : this.value(norm.revenueHaFcfa - norm.chargesHaFcfa, "FCFA");
  }

  protected open(norm: ProductionNormDto | null) {
    const text = (amount: number | null | undefined) => (amount === null || amount === undefined ? "" : String(amount));
    this.renaming.set(!!norm);
    this.crop.set(norm?.crop ?? "");
    this.yieldKg.set(text(norm?.yieldKgHa));
    this.revenue.set(text(norm?.revenueHaFcfa));
    this.charges.set(text(norm?.chargesHaFcfa));
    this.source.set(norm?.source ?? "");
    this.editing.set(true);
  }

  protected async save() {
    if (this.saving()) return;
    this.saving.set(true);
    const amount = (text: string) => (text.trim() ? Math.round(Number(text)) : null);
    try {
      await saveProductionNorm({
        scoopId: this.scoopId() || undefined,
        crop: this.crop().trim(),
        yieldKgHa: amount(this.yieldKg()),
        revenueHaFcfa: amount(this.revenue()),
        chargesHaFcfa: amount(this.charges()),
        source: this.source().trim(),
      });
      this.editing.set(false);
      this.snackbar.success(this.t()("exploitation.norms.saved"));
      await this.load(this.scoopId());
    } finally {
      this.saving.set(false);
    }
  }

  private async load(scoopId: string) {
    const norms = await listProductionNorms(scoopId);
    if (scoopId === this.scoopId()) this.norms.set(norms);
  }
}
