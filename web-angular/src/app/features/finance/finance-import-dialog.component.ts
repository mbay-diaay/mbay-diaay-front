import { Component, computed, inject, input, output, signal } from "@angular/core";

import { ApiError } from "@/lib/api/client";
import {
  importFinanceFile,
  previewFinanceImport,
  type FinanceImportPreview,
  type FinanceImportStatus,
  type FinanceKind,
} from "@/lib/api/finance";
import { fmtDate, nf } from "@/lib/format";
import { LocaleService } from "@shared/locale.service";
import {
  IconComponent,
  ModalComponent,
  SelectComponent,
  SnackbarService,
  TONE,
  UiLoadingComponent,
  V2_PAGE_STYLES,
  type SelectOption,
} from "@shared/ui";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
type PickName = "skipSimilar" | "includeCancelled" | "skipTracked";

/** Import du modèle financier rempli : choisir le fichier, vérifier l'aperçu, puis enregistrer. */
@Component({
  selector: "app-finance-import-dialog",
  imports: [IconComponent, ModalComponent, SelectComponent, UiLoadingComponent],
  styles: [
    V2_PAGE_STYLES,
    `
      .drop {
        display: flex;
        cursor: pointer;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        border: 2px dashed var(--v2-separateur);
        border-radius: 20px;
        padding: 28px 20px;
        text-align: center;
      }
      .drop:hover,
      .drop:focus-within {
        border-color: var(--v2-foret);
      }
      .note {
        border-radius: 16px;
        padding: 12px 16px;
        font-size: 14px;
        font-weight: 600;
      }
    `,
  ],
  template: `
    <ui-modal [open]="true" [title]="t()('finance.import.title')" [description]="t()('finance.import.hint')" icon="upload_file" tone="brand" [width]="860" (closed)="close()">
      <div class="grid gap-4">
        @if (scoops().length > 1) {
          <div>
            <p class="lbl mb-2">{{ t()("finance.form.scoop") }}</p>
            <ui-select [label]="t()('finance.form.scoop')" [options]="scoops()" [value]="scoopId()" (valueChange)="changeScoop($event)" />
          </div>
        }

        <label class="drop" (dragover)="$event.preventDefault()" (drop)="dropped($event)">
          <ui-icon name="upload_file" [size]="28" />
          <span class="font-bold">{{ file()?.name ?? t()("finance.import.choose") }}</span>
          <span class="sub">{{ t()(file() ? "finance.import.change" : "finance.import.chooseHint") }}</span>
          <input type="file" class="sr-only" accept=".xlsx" [disabled]="busy()" (change)="picked($any($event.target))" />
        </label>

        @if (busy()) {
          <ui-loading />
        }
        @if (failure()) {
          <p class="note" role="alert" [style.background]="tone.erreur.bg" [style.color]="tone.erreur.fg">{{ failure() }}</p>
        }

        @if (preview(); as data) {
          @if (!data.cooperativeMatches) {
            <p class="note" role="alert" [style.background]="tone.erreur.bg" [style.color]="tone.erreur.fg">
              {{ t()("finance.import.otherCooperative", { inFile: data.cooperativeInFile, chosen: scoopLabel() }) }}
            </p>
          }
          <div class="flex flex-wrap gap-2" role="status">
            @for (badge of badges(); track badge.status) {
              <span class="badge" [style.background]="badge.bg" [style.color]="badge.fg">{{ badge.count }} · {{ badge.label }}</span>
            }
          </div>
          <p class="font-bold">
            {{ t()("finance.import.totals", { income: nf.format(data.counts.incomeFcfa), expense: nf.format(data.counts.expenseFcfa) }) }}
          </p>
          @for (choice of choices(); track choice.name) {
            <label class="note flex items-start gap-3" [style.background]="tone.attente.bg" [style.color]="tone.attente.fg">
              <input type="checkbox" class="mt-1" [checked]="picks()[choice.name]" [disabled]="busy()" (change)="changePick(choice.name, $any($event.target).checked)" />
              <span>{{ choice.label }}</span>
            </label>
          }
          <div class="overflow-x-auto">
            <table class="tbl">
              <thead>
                <tr>
                  <th>{{ t()("finance.import.col.row") }}</th>
                  <th>{{ t()("finance.import.col.status") }}</th>
                  <th>{{ t()("finance.col.date") }}</th>
                  <th>{{ t()("finance.col.label") }}</th>
                  <th class="num">{{ t()("finance.col.amount") }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of data.items; track line.row) {
                  <tr>
                    <td>{{ line.row }}</td>
                    <td>
                      <span class="badge" [style.background]="look(line.status).bg" [style.color]="look(line.status).fg">{{ statusLabel(line.status) }}</span>
                    </td>
                    <td>{{ line.entryDate ? fmtDate(line.entryDate) : "—" }}</td>
                    <td>
                      <span class="font-bold">{{ line.label || "—" }}</span>
                      @for (message of line.errors; track message) {
                        <span class="block text-sm" [style.color]="tone.erreur.fg">{{ message }}</span>
                      }
                      @for (message of line.warnings; track message) {
                        <span class="sub block text-sm">{{ message }}</span>
                      }
                    </td>
                    <td class="num font-bold">{{ line.amountFcfa === undefined ? "—" : sign(line.kind) + nf.format(line.amountFcfa) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (data.counts.total > data.items.length) {
            <p class="sub">{{ t()("finance.import.more", { shown: data.items.length, total: data.counts.total }) }}</p>
          }
          @if (data.counts.errors) {
            <p class="sub">{{ t()("finance.import.fixHint") }}</p>
          }
        }
      </div>
      <div modal-footer class="flex justify-end gap-3">
        <button type="button" class="btn btn-ghost" [disabled]="saving()" (click)="close()">{{ t()("common.cancel") }}</button>
        <button type="button" class="btn btn-primary" [disabled]="!canImport()" (click)="submit()">
          <span>{{ preview() && !newCount() ? t()("finance.import.nothing") : t()("finance.import.confirm", { count: newCount() }) }}</span>
          <span class="btn-chip" aria-hidden="true"><ui-icon name="arrow_forward" [size]="16" /></span>
        </button>
      </div>
    </ui-modal>
  `,
})
export class FinanceImportDialogComponent {
  readonly scoops = input.required<SelectOption[]>();
  readonly initialScoop = input("");
  readonly closed = output<void>();
  readonly imported = output<void>();

  protected readonly t = inject(LocaleService).t;
  private readonly snackbar = inject(SnackbarService);
  protected readonly nf = nf;
  protected readonly fmtDate = fmtDate;
  protected readonly tone = TONE;

  private readonly chosenScoop = signal<string | null>(null);
  /** Sans choix explicite, seule une coopérative unique ou déjà filtrée est retenue : jamais la première d'une liste. */
  protected readonly scoopId = computed(() => {
    const chosen = this.chosenScoop();
    if (chosen !== null) return chosen;
    return this.initialScoop() || (this.scoops().length === 1 ? this.scoops()[0].value : "");
  });
  protected readonly scoopLabel = computed(() => this.scoops().find((option) => option.value === this.scoopId())?.label ?? "");
  protected readonly file = signal<File | null>(null);
  protected readonly picks = signal({ skipSimilar: false, includeCancelled: false, skipTracked: false });
  protected readonly preview = signal<FinanceImportPreview | null>(null);
  protected readonly failure = signal("");
  protected readonly checking = signal(false);
  protected readonly saving = signal(false);
  protected readonly busy = computed(() => this.checking() || this.saving());
  protected readonly newCount = computed(() => this.preview()?.counts.new ?? 0);
  protected readonly canImport = computed(() => !this.busy() && this.newCount() > 0);
  /** Cases à cocher utiles pour ce fichier seulement. */
  protected readonly choices = computed(() => {
    const data = this.preview();
    if (!data) return [];
    const all: { name: PickName; count: number }[] = [
      { name: "skipSimilar", count: data.similarCount },
      { name: "includeCancelled", count: data.cancelledCount },
      { name: "skipTracked", count: data.trackedCount },
    ];
    return all.filter(({ count }) => count > 0).map(({ name, count }) => ({ name, label: this.t()(`finance.import.${name}`, { count }) }));
  });
  protected readonly badges = computed(() => {
    const counts = this.preview()?.counts;
    if (!counts) return [];
    const byStatus: [FinanceImportStatus, number][] = [
      ["new", counts.new],
      ["error", counts.errors],
      ["known", counts.known],
      ["cancelled", counts.cancelled],
      ["skipped", counts.skipped],
    ];
    return byStatus.filter(([, count]) => count > 0).map(([status, count]) => ({ status, count, label: this.statusLabel(status), ...this.look(status) }));
  });
  /** Numéro du dernier contrôle demandé : une réponse plus ancienne est ignorée. */
  private lastCheck = 0;

  protected statusLabel(status: FinanceImportStatus): string {
    return this.t()(`finance.import.status.${status}`);
  }

  protected look(status: FinanceImportStatus) {
    return { new: TONE.succes, error: TONE.erreur, known: TONE.info, cancelled: TONE.attente, skipped: TONE.attente }[status];
  }

  protected sign(kind?: FinanceKind): string {
    return kind === "recette" ? "+ " : kind === "dépense" ? "− " : "";
  }

  protected picked(field: HTMLInputElement) {
    const file = field.files?.[0];
    // Vidé pour pouvoir reprendre le même fichier après l'avoir corrigé.
    field.value = "";
    if (file) this.choose(file);
  }

  protected dropped(event: DragEvent) {
    event.preventDefault();
    const file = event.dataTransfer?.files[0];
    if (file && !this.busy()) this.choose(file);
  }

  private choose(file: File) {
    this.resetPicks();
    this.file.set(file);
    void this.check();
  }

  protected changeScoop(scoopId: string) {
    this.chosenScoop.set(scoopId);
    this.resetPicks();
    void this.check();
  }

  protected changePick(name: PickName, checked: boolean) {
    this.picks.update((picks) => ({ ...picks, [name]: checked }));
    void this.check();
  }

  /** Autre fichier ou autre coopérative : les choix précédents ne s'appliquent plus. */
  private resetPicks() {
    this.picks.set({ skipSimilar: false, includeCancelled: false, skipTracked: false });
  }

  private options() {
    return { scoopId: this.scoopId(), ...this.picks() };
  }

  private async check() {
    const file = this.file();
    const check = ++this.lastCheck;
    this.preview.set(null);
    this.failure.set("");
    this.checking.set(false);
    if (!file) return;
    if (!this.scoopId()) return this.failure.set(this.t()("finance.import.chooseScoop"));
    if (!file.name.toLowerCase().endsWith(".xlsx")) return this.failure.set(this.t()("finance.import.wrongType"));
    if (file.size > MAX_FILE_BYTES) return this.failure.set(this.t()("finance.import.tooBig"));
    this.checking.set(true);
    try {
      const preview = await previewFinanceImport(file, this.options());
      if (check === this.lastCheck) this.preview.set(preview);
    } catch (error) {
      if (check === this.lastCheck) this.failure.set(this.message(error));
    } finally {
      if (check === this.lastCheck) this.checking.set(false);
    }
  }

  protected async submit() {
    const file = this.file();
    if (!file || !this.canImport()) return;
    this.saving.set(true);
    this.failure.set("");
    try {
      const { counts } = await importFinanceFile(file, this.options());
      this.snackbar.success(this.t()("finance.import.done", { count: counts.new }));
      this.imported.emit();
    } catch (error) {
      this.failure.set(this.message(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected close() {
    if (!this.saving()) this.closed.emit();
  }

  /** Le serveur explique en français pourquoi un fichier est refusé ; le reste (réseau, panne) a un message commun. */
  private message(error: unknown): string {
    return error instanceof ApiError && [403, 422, 429].includes(error.status) ? error.message : this.t()("finance.import.failed");
  }
}
