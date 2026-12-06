import { Component, computed, effect, inject, input, model, signal, untracked } from "@angular/core";

import type { MessageKey } from "@/lib/i18n";
import { isApiMode } from "@/lib/api/config";
import { isTechnicalEmail, linkTechnicianToScoop, updateUser } from "@/lib/api/users";
import { technicianApiError } from "@/lib/api/technician-errors";
import { inScope } from "@/lib/scope";

import { LocaleService } from "./locale.service";
import { StoreService } from "./store.service";
import { CheckListComponent } from "./ui/check-list.component";
import { IconComponent } from "./ui/icon.component";
import { ModalComponent } from "./ui/modal.component";
import { SelectComponent, type SelectOption } from "./ui/select.component";
import { SnackbarService } from "./ui/snackbar.service";

type Errors = Partial<Record<"scoops" | "pick", string>>;

/**
 * Ajouter un technicien déjà inscrit à d'autres coopératives (charte V2), utilisable depuis n'importe quel écran.
 * Un nouveau technicien ne se crée plus ici : il s'inscrit lui-même depuis l'application ou le site, et sa coopérative
 * valide la demande (page Techniciens, « Demandes d'inscription »).
 *
 * `<app-technician-dialog [(open)]="techOpen" [scoopId]="id()" />` : `scoopId` pré-coche une coopérative.
 * La liste des coopératives suit le périmètre de la session (l'admin voit tout le réseau).
 */
@Component({
  selector: "app-technician-dialog",
  imports: [CheckListComponent, IconComponent, ModalComponent, SelectComponent],
  styles: `
    .sec {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 24px 0 12px;
      font-size: 14px;
      font-weight: 800;
      color: var(--v2-foret);
    }
    .modes {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 8px;
    }
    .mode {
      display: flex;
      align-items: center;
      gap: 10px;
      border-radius: 16px;
      border: 1.5px solid var(--v2-bord-carte);
      background: var(--v2-blanc);
      padding: 12px 14px;
      text-align: left;
      font-size: 14px;
      font-weight: 800;
      cursor: pointer;
    }
    .mode:hover {
      border-color: var(--v2-gris-texte);
    }
    .mode.on {
      border: 2px solid var(--v2-foret);
      background: var(--v2-sauge);
      padding: 11.5px 13.5px;
    }
    .mode:focus-visible {
      outline: 2px solid var(--v2-foret);
      outline-offset: 2px;
    }
    .mode .ico {
      display: grid;
      height: 34px;
      width: 34px;
      flex-shrink: 0;
      place-items: center;
      border-radius: 10px;
      background: var(--v2-creme);
      color: var(--v2-foret);
    }
    .mode.on .ico {
      background: var(--v2-foret);
      color: var(--v2-citron);
    }
    .lbl {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--v2-ardoise);
    }
    .field-err {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 6px;
      font-size: 13px;
      font-weight: 700;
      color: var(--v2-erreur-fg);
    }
    .btn {
      display: inline-flex;
      height: 48px;
      align-items: center;
      gap: 10px;
      border-radius: 16px;
      padding: 0 18px;
      font-size: 15px;
      font-weight: 800;
      cursor: pointer;
    }
    .btn-primary {
      padding: 0 6px 0 18px;
      background: var(--v2-foret);
      color: var(--v2-blanc);
    }
    .btn-primary:hover {
      background: var(--v2-foret-clair);
    }
    .btn-ghost {
      border: 1.5px solid var(--v2-gris-trait);
      background: var(--v2-blanc);
      color: var(--v2-encre);
    }
    .btn-ghost:hover {
      border-color: var(--v2-gris-texte);
    }
    .chip {
      display: grid;
      height: 36px;
      width: 36px;
      place-items: center;
      border-radius: 12px;
      background: var(--v2-citron);
      color: var(--v2-foret);
    }
  `,
  template: `
    <ui-modal [open]="open()" [title]="t()('tech.dialog.title')" [description]="t()('tech.dialog.description')" icon="group" tone="brand" [width]="680" [closeLabel]="t()('common.close')" (closed)="open.set(false)">
      <div class="pb-6">
        <h3 class="sec"><ui-icon name="group" [size]="18" />{{ t()("tech.dialog.section.pick") }}</h3>
        @if (techOptions().length) {
          <p class="lbl">{{ t()("tech.dialog.pick") }}</p>
          <ui-select class="mt-2 block" [label]="t()('tech.dialog.pick')" leadingIcon="person" [options]="techOptions()" [value]="pickId()" (valueChange)="pick($event)" />
          @if (err().pick) {
            <p class="field-err"><ui-icon name="warning" [size]="16" />{{ err().pick }}</p>
          } @else {
            <p class="mt-1.5 text-[13px] font-medium" style="color: var(--v2-gris-texte)">{{ t()("tech.dialog.pickHint") }}</p>
          }
        } @else {
          <p class="rounded-[16px] px-4 py-3 text-[13px] font-medium" style="background: var(--v2-creme); color: var(--v2-gris-texte)">{{ t()("tech.dialog.noneExisting") }}</p>
        }

        <ui-check-list class="mt-6" [label]="t()('tech.dialog.section.scoops')" [options]="scoopOptions()" [value]="scoopIds()" [error]="err().scoops ?? ''" (valueChange)="scoopIds.set($event); clear('scoops')" />
      </div>

      <button modal-footer type="button" class="btn btn-ghost" (click)="open.set(false)">{{ t()("producteurs.index.cancel") }}</button>
      <button modal-footer type="button" class="btn btn-primary" (click)="submit()">
        {{ t()("tech.dialog.submitExisting") }}
        <span class="chip"><ui-icon name="check" [size]="18" /></span>
      </button>
    </ui-modal>
  `,
})
export class TechnicianDialogComponent {
  readonly open = model(false);
  /** Coopérative pré-cochée (fiche coopérative). */
  readonly scoopId = input<string | null>(null);

  private readonly store = inject(StoreService);
  private readonly locale = inject(LocaleService);
  private readonly snackbar = inject(SnackbarService);
  protected readonly t = this.locale.t;

  protected readonly pickId = signal("");
  protected readonly scoopIds = signal<string[]>([]);
  protected readonly err = signal<Errors>({});

  /** Coopératives du périmètre, hors archivées. */
  protected readonly scoopOptions = computed<SelectOption[]>(() => {
    const s = this.store.state();
    return inScope(
      s.scoops.filter((c) => !c.archived).map((c) => ({ ...c, scoopId: c.id })),
      s.session,
    )
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => ({ value: c.id, label: c.name, ...(c.code ? { hint: c.code } : {}) }));
  });

  /** Techniciens qui couvrent au moins une coopérative du périmètre. */
  private readonly technicians = computed(() => {
    const s = this.store.state();
    const visible = new Set(this.scoopOptions().map((o) => o.value));
    return s.users
      .filter((u) => u.role === "technicien")
      .filter((u) => (u.scoopIds ?? (u.scoopId ? [u.scoopId] : [])).some((id) => visible.has(id)))
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  protected readonly techOptions = computed<SelectOption[]>(() =>
    this.technicians().map((u) => ({
      value: u.id,
      label: u.name,
      icon: "person",
      hint: this.t()("tech.dialog.scoopsCount", { count: (u.scoopIds ?? []).length || 1 }),
    })),
  );

  constructor() {
    effect(() => {
      if (!this.open()) return;
      untracked(() => this.reset());
    });
  }

  private reset(): void {
    const pre = this.scoopId();
    this.pickId.set("");
    this.scoopIds.set(pre ? [pre] : []);
    this.err.set({});
  }

  /** Choisir un technicien coche ses coopératives actuelles (+ celle de la fiche). */
  protected pick(id: string): void {
    this.pickId.set(id);
    const u = this.technicians().find((x) => x.id === id);
    const current = u?.scoopIds ?? (u?.scoopId ? [u.scoopId] : []);
    const pre = this.scoopId();
    this.scoopIds.set([...new Set([...current, ...(pre ? [pre] : [])])]);
    this.clear("pick");
  }

  protected clear(k: keyof Errors): void {
    this.err.update((e) => {
      const { [k]: _gone, ...rest } = e;
      return rest;
    });
  }

  protected submit(): void {
    const t = this.t();
    const err: Errors = {};
    if (!this.scoopIds().length) err.scoops = t("errors.technician.scoops");
    if (!this.pickId()) err.pick = t("errors.technician.notFound");
    this.err.set(err);
    if (Object.keys(err).length) return;

    // Mode API : le rattachement est fait par le serveur, jamais par le navigateur.
    if (isApiMode()) {
      void this.submitToApi();
      return;
    }

    const u = this.technicians().find((x) => x.id === this.pickId());
    const res = this.store.actions.setTechnicianScoops(this.pickId(), this.scoopIds());
    if (!res.ok) {
      this.snackbar.error(this.locale.tNow(res.error as MessageKey));
      return;
    }
    this.open.set(false);
    this.snackbar.success(t("tech.dialog.saved", { name: u?.name ?? "" }));
  }

  /** Évite un double envoi pendant que l'API répond. */
  private submitting = false;

  /** Une erreur de l'API : sous le champ concerné si on le connaît, sinon en message. */
  private showApiError(error: unknown): void {
    const { key } = technicianApiError(error);
    this.snackbar.error(this.locale.tNow(key));
  }

  private async submitToApi(): Promise<void> {
    if (this.submitting) return;
    this.submitting = true;
    try {
      await this.linkOnApi();
    } catch (error) {
      this.showApiError(error);
    } finally {
      this.submitting = false;
    }
  }

  /** Technicien déjà inscrit : on le rattache aux coopératives choisies. */
  private async linkOnApi(): Promise<void> {
    const person = this.technicians().find((candidate) => candidate.id === this.pickId());
    if (!person) return;
    const alreadyLinked = new Set(person.scoopIds ?? (person.scoopId ? [person.scoopId] : []));
    const toLink = this.scoopIds().filter((scoopId) => !alreadyLinked.has(scoopId));
    let latest = null;
    for (const scoopId of toLink) {
      latest = isTechnicalEmail(person.email)
        ? await updateUser(person.id, { scoopIds: [...alreadyLinked, ...toLink] })
        : await linkTechnicianToScoop(scoopId, person.email);
    }
    if (latest) this.store.actions.mergeUsersFromApi([latest]);
    this.open.set(false);
    this.snackbar.success(this.t()("tech.dialog.saved", { name: person.name }));
  }

}
