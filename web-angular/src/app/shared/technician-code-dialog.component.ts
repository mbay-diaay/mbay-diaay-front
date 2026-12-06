import { Component, inject, model, signal } from "@angular/core";

import type { MessageKey } from "@/lib/i18n";
import { isApiMode } from "@/lib/api/config";
import { technicianApiError } from "@/lib/api/technician-errors";
import { setAccessCode } from "@/lib/api/users";

import { LocaleService } from "./locale.service";
import { StoreService } from "./store.service";
import { IconComponent } from "./ui/icon.component";
import { ModalComponent } from "./ui/modal.component";
import { SnackbarService } from "./ui/snackbar.service";
import { TextFieldComponent } from "./ui/text-field.component";
import { V2_PAGE_STYLES } from "./ui/v2-page.styles";

/** Compte (technicien ou producteur) dont la coopérative définit un nouveau code. */
export interface TechnicianCodeView {
  userId: string;
  name: string;
  /** Coopérative qui définit le code (celle du gestionnaire). */
  scoopId: string;
}

/**
 * Code perdu (charte V2) : la coopérative saisit un nouveau code à 5 chiffres et le communique à la personne. Le code
 * n'est jamais relu ni affiché ensuite : le serveur n'en garde que l'empreinte.
 *
 * `<app-technician-code-dialog [(view)]="codeView" />` : ouvert tant que `view` contient un compte.
 */
@Component({
  selector: "app-technician-code-dialog",
  imports: [IconComponent, ModalComponent, TextFieldComponent],
  styles: [V2_PAGE_STYLES],
  template: `
    @if (view(); as shown) {
      <ui-modal
        [open]="true"
        [title]="t()('tech.code.title', { name: shown.name })"
        [description]="t()('tech.code.description')"
        icon="lock"
        tone="brand"
        [width]="520"
        [closeLabel]="t()('common.close')"
        (closed)="close()"
      >
        <div class="pb-6">
          <ui-text-field
            [label]="t()('tech.code.field')"
            icon="lock"
            inputmode="numeric"
            autocomplete="off"
            mask="digits"
            [maxlength]="5"
            [hint]="t()('tech.code.hint')"
            [value]="code()"
            [error]="error()"
            (valueChange)="code.set($event); error.set('')"
          />
        </div>
        <button modal-footer type="button" class="btn btn-ghost" (click)="close()">{{ t()("common.cancel") }}</button>
        <button modal-footer type="button" class="btn btn-primary" (click)="save(shown)">
          {{ t()("tech.code.save") }}<span class="btn-chip"><ui-icon name="check" [size]="18" /></span>
        </button>
      </ui-modal>
    }
  `,
})
export class TechnicianCodeDialogComponent {
  readonly view = model<TechnicianCodeView | null>(null);

  private readonly store = inject(StoreService);
  private readonly locale = inject(LocaleService);
  private readonly snackbar = inject(SnackbarService);
  protected readonly t = this.locale.t;

  protected readonly code = signal("");
  protected readonly error = signal("");
  private saving = false;

  protected close(): void {
    this.code.set("");
    this.error.set("");
    this.view.set(null);
  }

  protected async save(shown: TechnicianCodeView): Promise<void> {
    if (this.saving) return;
    if (!/^\d{5}$/.test(this.code())) {
      this.error.set(this.t()("errors.technician.code"));
      return;
    }
    this.saving = true;
    try {
      if (isApiMode()) {
        const user = await setAccessCode(shown.scoopId, shown.userId, this.code());
        this.store.actions.mergeUsersFromApi([user]);
      } else {
        const result = this.store.actions.setTechnicianCode(shown.userId, this.code());
        if (!result.ok) {
          this.snackbar.error(this.locale.tNow(result.error as MessageKey));
          return;
        }
      }
      this.snackbar.success(this.t()("tech.code.saved", { name: shown.name }));
      this.close();
    } catch (failure) {
      this.snackbar.error(this.locale.tNow(technicianApiError(failure).key));
    } finally {
      this.saving = false;
    }
  }
}
