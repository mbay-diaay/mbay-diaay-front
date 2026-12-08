import { Component, computed, effect, inject, input, output, signal, untracked } from "@angular/core";
import { isApiMode } from "@/lib/api/config";
import {
  approveRegistration,
  listRegistrations,
  refuseRegistration,
  type RegistrationRequest,
  type RegistrationRole,
} from "@/lib/api/registration";
import { technicianApiError } from "@/lib/api/technician-errors";
import { inScope } from "@/lib/scope";
import { LocaleService } from "@shared/locale.service";
import { StoreService } from "@shared/store.service";
import { IconComponent, ModalComponent, SnackbarService, TextFieldComponent, V2_PAGE_STYLES } from "@shared/ui";

type ScoopRequest = RegistrationRequest & { scoopId: string; scoopName: string };

/**
 * Demandes d'inscription d'un seul rôle (techniciens sur la page Techniciens, producteurs sur la page Producteurs) :
 * la coopérative valide ou refuse avec un motif. Rien ne s'affiche s'il n'y a aucune demande en attente.
 */
@Component({
  selector: "app-registration-requests",
  imports: [IconComponent, ModalComponent, TextFieldComponent],
  styles: [V2_PAGE_STYLES],
  template: `
    @if (pendingRequests().length) {
      <section class="card rise mt-8 overflow-hidden" [attr.aria-labelledby]="'requests-title-' + role()">
        <div class="px-5 pt-5">
          <h2 [id]="'requests-title-' + role()" class="text-[20px] font-extrabold tracking-[-0.02em]">
            {{ t()(role() === "technicien" ? "registration.requests.title.technicien" : "registration.requests.title.producteur") }}
            <span class="badge ml-2" style="background: var(--v2-attente-bg); color: var(--v2-attente-fg)">{{ pendingRequests().length }}</span>
          </h2>
          <p class="sub mt-1">
            {{ t()(role() === "technicien" ? "registration.requests.text" : "registration.requests.text.producteur") }}
          </p>
        </div>
        <ul class="divide-y px-5 pb-3" style="border-color: var(--v2-bord-carte)">
          @for (request of pendingRequests(); track request.id) {
            <li class="flex flex-wrap items-center justify-between gap-3 py-4">
              <div class="min-w-0">
                <p class="font-extrabold">{{ request.name }}</p>
                <p class="sub">
                  {{ request.phone ? store.phone(request.phone) : "—" }}
                  @if (request.sex) { · {{ t()(request.sex === "F" ? "registration.sex.F" : "registration.sex.H") }} }
                  @if (request.organisationName) { · {{ request.organisationName }} }
                  · {{ request.scoopName }}
                </p>
              </div>
              <span class="flex gap-2">
                <button type="button" class="btn btn-ghost" (click)="openRefuse(request)">
                  <ui-icon name="close" [size]="18" />{{ t()("registration.refuse") }}
                </button>
                <button type="button" class="btn btn-primary" [disabled]="busy()" (click)="approve(request)">
                  {{ t()("registration.approve") }}<span class="btn-chip"><ui-icon name="check" [size]="18" /></span>
                </button>
              </span>
            </li>
          }
        </ul>
      </section>
    }

    @if (refusing(); as refused) {
      <ui-modal [open]="true" tone="danger" [title]="t()('registration.refuse.title', { name: refused.name })" [description]="t()('registration.refuse.text')" icon="close" [width]="520" [closeLabel]="t()('common.close')" (closed)="refusing.set(null)">
        <div class="pb-6">
          <ui-text-field [label]="t()('registration.refuse.reason')" [maxlength]="300" [value]="refusalReason()" [error]="refusalError()" (valueChange)="refusalReason.set($event); refusalError.set('')" />
        </div>
        <button modal-footer type="button" class="btn btn-ghost" (click)="refusing.set(null)">{{ t()("common.cancel") }}</button>
        <button modal-footer type="button" class="btn btn-danger" [disabled]="busy()" (click)="refuse(refused)">{{ t()("registration.refuse") }}</button>
      </ui-modal>
    }
  `,
})
export class RegistrationRequestsComponent {
  protected readonly store = inject(StoreService);
  private readonly snackbar = inject(SnackbarService);
  private readonly locale = inject(LocaleService);
  protected readonly t = this.locale.t;

  /** Rôle des demandes affichées. */
  readonly role = input.required<RegistrationRole>();
  /** Émis après une validation : la page recharge sa liste (nouveau technicien, nouvelle fiche producteur). */
  readonly approved = output<void>();

  private readonly requests = signal<ScoopRequest[]>([]);
  protected readonly pendingRequests = computed(() =>
    this.requests().filter((request) => request.status === "en attente" && request.role === this.role()),
  );
  protected readonly refusing = signal<ScoopRequest | null>(null);
  protected readonly refusalReason = signal("");
  protected readonly refusalError = signal("");
  protected readonly busy = signal(false);

  /** Coopératives visibles par la session : un gestionnaire ne voit que la sienne. */
  private readonly visibleScoopIds = computed(() => {
    const state = this.store.state();
    return inScope(
      state.scoops.filter((scoop) => !scoop.archived).map((scoop) => ({ ...scoop, scoopId: scoop.id })),
      state.session,
    ).map((scoop) => scoop.id);
  });

  private readonly _load = effect(() => {
    if (!isApiMode() || !this.store.can("technician.invite")) return;
    const scoopIds = this.visibleScoopIds();
    untracked(() => void this.load(scoopIds));
  });

  /** Charge les demandes de chaque coopérative visible (une à la fois : pas de rafale vers le serveur). */
  private async load(scoopIds: string[]): Promise<void> {
    const found: ScoopRequest[] = [];
    for (const scoopId of scoopIds) {
      try {
        const scoopName = this.store.state().scoops.find((scoop) => scoop.id === scoopId)?.name ?? scoopId;
        for (const request of await listRegistrations(scoopId)) found.push({ ...request, scoopId, scoopName });
      } catch {
        // Droit manquant sur cette coopérative : on passe à la suivante.
      }
    }
    this.requests.set(found);
  }

  private showApiError(error: unknown): void {
    this.snackbar.error(this.locale.tNow(technicianApiError(error).key));
  }

  protected openRefuse(request: ScoopRequest): void {
    this.refusalReason.set("");
    this.refusalError.set("");
    this.refusing.set(request);
  }

  protected async approve(request: ScoopRequest): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await approveRegistration(request.scoopId, request.id);
      this.requests.update((current) => current.filter((candidate) => candidate.id !== request.id));
      this.snackbar.success(this.t()("registration.approved", { name: request.name }));
      this.approved.emit();
    } catch (error) {
      this.showApiError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async refuse(request: ScoopRequest): Promise<void> {
    const reason = this.refusalReason().trim();
    if (reason.length < 3) {
      this.refusalError.set(this.t()("registration.refuse.reasonRequired"));
      return;
    }
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await refuseRegistration(request.scoopId, request.id, reason);
      this.requests.update((current) => current.filter((candidate) => candidate.id !== request.id));
      this.snackbar.success(this.t()("registration.refused", { name: request.name }));
      this.refusing.set(null);
    } catch (error) {
      this.showApiError(error);
    } finally {
      this.busy.set(false);
    }
  }
}
