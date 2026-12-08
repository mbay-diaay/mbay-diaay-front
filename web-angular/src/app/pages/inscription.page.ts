import { Component, computed, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";

import { ApiError } from "@/lib/api/client";
import {
  listPublicOrganisations,
  listPublicScoops,
  registerAccount,
  type PublicOrganisation,
  type PublicScoop,
  type RegistrationRole,
} from "@/lib/api/registration";
import { isSenegalPhone } from "@/lib/phone-sn";
import { AUTH_FORM_STYLES } from "@shared/auth-form.styles";
import { AuthShellComponent } from "@shared/auth-shell.component";
import { LocaleService } from "@shared/locale.service";
import { SelectComponent, type SelectOption } from "@shared/ui/select.component";
import { TextFieldComponent } from "@shared/ui/text-field.component";

/**
 * Inscription d'un technicien ou d'un producteur : identité, téléphone, coopérative, GIE (facultatif) et un code de
 * 5 chiffres choisi par la personne. La coopérative choisie valide la demande avant la première connexion.
 */
@Component({
  selector: "app-inscription-page",
  imports: [RouterLink, AuthShellComponent, SelectComponent, TextFieldComponent],
  styles: AUTH_FORM_STYLES,
  template: `
    <app-auth-shell>
      <span class="mono inline-flex rounded-full px-3 py-1.5" style="background: var(--v2-sauge); color: var(--v2-foret)">
        {{ t()("registration.page.eyebrow") }}
      </span>
      <h1 class="mt-7 text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] lg:text-[40px]">
        {{ t()("registration.page.title") }}
      </h1>

      @if (done()) {
        <div class="mt-6 rounded-[16px] border p-5" style="border-color: var(--v2-bord-carte); background: var(--v2-sauge)">
          <p class="text-[18px] font-extrabold">{{ t()("registration.done.title") }}</p>
          <p class="mt-2 text-base font-medium">{{ t()("registration.done.text") }}</p>
        </div>
        <p class="mt-8 text-[15px]"><a routerLink="/login" class="link">{{ t()("registration.done.back") }}</a></p>
      } @else {
        <p class="mt-3 text-base font-medium" style="color: var(--v2-gris-texte)">{{ t()("registration.page.description") }}</p>

        <form class="mt-6 space-y-5" novalidate (submit)="$event.preventDefault(); submit()">
          <div>
            <p class="mono mb-2" style="color: var(--v2-gris-texte)">{{ t()("registration.role.label") }}</p>
            <div class="flex gap-2" role="radiogroup" [attr.aria-label]="t()('registration.role.label')">
              @for (option of roles; track option) {
                <button
                  type="button"
                  role="radio"
                  class="flex-1 rounded-[16px] border-2 px-4 py-3 text-[15px] font-extrabold"
                  [style.border-color]="role() === option ? 'var(--v2-foret)' : 'var(--v2-bord-carte)'"
                  [style.background]="role() === option ? 'var(--v2-sauge)' : 'var(--v2-blanc)'"
                  [attr.aria-checked]="role() === option"
                  (click)="role.set(option)"
                >
                  {{ t()(option === "technicien" ? "registration.role.technicien" : "registration.role.producteur") }}
                </button>
              }
            </div>
          </div>

          <div class="grid gap-5 sm:grid-cols-2">
            <ui-text-field preset="firstName" [label]="t()('registration.firstName')" [value]="firstName()" [error]="errors().name ?? ''" (valueChange)="firstName.set($event)" />
            <ui-text-field preset="lastName" [label]="t()('registration.lastName')" [value]="lastName()" (valueChange)="lastName.set($event)" />
          </div>
          <div>
            <p class="mono mb-2" style="color: var(--v2-gris-texte)">{{ t()("registration.sex.label") }}</p>
            <div class="flex gap-2" role="radiogroup" [attr.aria-label]="t()('registration.sex.label')">
              @for (option of sexes; track option) {
                <button
                  type="button"
                  role="radio"
                  class="flex-1 rounded-[16px] border-2 px-4 py-3 text-[15px] font-extrabold"
                  [style.border-color]="sex() === option ? 'var(--v2-foret)' : errors().sex ? 'var(--v2-erreur-fg)' : 'var(--v2-bord-carte)'"
                  [style.background]="sex() === option ? 'var(--v2-sauge)' : 'var(--v2-blanc)'"
                  [attr.aria-checked]="sex() === option"
                  (click)="sex.set(option); errors.update((current) => ({ ...current, sex: '' }))"
                >
                  {{ t()(option === "F" ? "registration.sex.F" : "registration.sex.H") }}
                </button>
              }
            </div>
            @if (errors().sex) {
              <p class="alert mt-2">{{ errors().sex }}</p>
            }
          </div>
          <ui-text-field preset="phoneSn" [label]="t()('registration.phone')" [value]="phone()" [error]="errors().phone ?? ''" (valueChange)="phone.set($event)" />

          @if (scoops().length) {
            <ui-select [label]="t()('registration.scoop')" leadingIcon="apartment" [placeholder]="t()('registration.scoop.placeholder')" [options]="scoopOptions()" [value]="scoopId()" (valueChange)="chooseScoop($event)" />
            @if (errors().scoop) {
              <p class="alert">{{ errors().scoop }}</p>
            }
          } @else if (!loading()) {
            <p class="alert">{{ closedMessage() || t()("registration.noScoops") }}</p>
          }

          @if (scoopId() && organisationOptions().length > 1) {
            <ui-select [label]="t()('registration.organisation') + ' (' + t()('registration.organisation.optional') + ')'" leadingIcon="hub" [options]="organisationOptions()" [value]="organisationId()" (valueChange)="organisationId.set($event)" />
          }

          <div class="grid gap-5 sm:grid-cols-2">
            <ui-text-field type="password" mask="digits" inputmode="numeric" autocomplete="new-password" [maxlength]="5" [label]="t()('registration.code')" [hint]="t()('registration.code.hint')" [value]="code()" [error]="errors().code ?? ''" (valueChange)="code.set($event)" />
            <ui-text-field type="password" mask="digits" inputmode="numeric" autocomplete="new-password" [maxlength]="5" [label]="t()('registration.codeConfirm')" [value]="codeConfirm()" [error]="errors().codeConfirm ?? ''" (valueChange)="codeConfirm.set($event)" />
          </div>

          @if (apiError()) {
            <p role="alert" class="alert">{{ apiError() }}</p>
          }

          <button type="submit" class="btn-primary !mt-7" [disabled]="busy() || !scoops().length">
            <span>{{ busy() ? t()("registration.submitting") : t()("registration.submit") }}</span>
          </button>
        </form>

        <p class="mt-8 text-[15px]"><a routerLink="/login" class="link">{{ t()("registration.already") }}</a></p>
      }
    </app-auth-shell>
  `,
})
export default class InscriptionPage {
  protected readonly locale = inject(LocaleService);
  protected readonly t = this.locale.t;

  protected readonly roles: readonly RegistrationRole[] = ["technicien", "producteur"];
  protected readonly role = signal<RegistrationRole>("producteur");
  protected readonly sexes = ["F", "H"] as const;
  /** Obligatoire : aucune valeur par défaut, pour ne pas fausser les chiffres femmes / hommes. */
  protected readonly sex = signal<"F" | "H" | "">("");
  protected readonly firstName = signal("");
  protected readonly lastName = signal("");
  protected readonly phone = signal("");
  protected readonly code = signal("");
  protected readonly codeConfirm = signal("");
  protected readonly scoopId = signal("");
  protected readonly organisationId = signal("");

  protected readonly scoops = signal<PublicScoop[]>([]);
  protected readonly organisations = signal<PublicOrganisation[]>([]);
  protected readonly loading = signal(true);
  protected readonly closedMessage = signal("");
  protected readonly errors = signal<Partial<Record<"name" | "sex" | "phone" | "code" | "codeConfirm" | "scoop", string>>>({});
  protected readonly apiError = signal("");
  protected readonly busy = signal(false);
  protected readonly done = signal(false);

  protected readonly scoopOptions = computed<SelectOption[]>(() => this.scoops().map((scoop) => ({ value: scoop.id, label: scoop.name })));
  protected readonly organisationOptions = computed<SelectOption[]>(() => [
    { value: "", label: this.t()("registration.organisation.none") },
    ...this.organisations().map((organisation) => ({ value: organisation.id, label: organisation.name, ...(organisation.village ? { hint: organisation.village } : {}) })),
  ]);

  constructor() {
    void this.loadScoops();
  }

  private async loadScoops(): Promise<void> {
    try {
      this.scoops.set(await listPublicScoops());
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) this.closedMessage.set(this.t()("registration.error.closed"));
    } finally {
      this.loading.set(false);
    }
  }

  protected async chooseScoop(id: string): Promise<void> {
    this.scoopId.set(id);
    this.organisationId.set("");
    this.organisations.set([]);
    this.errors.update((current) => ({ ...current, scoop: "" }));
    try {
      this.organisations.set(await listPublicOrganisations(id));
    } catch {
      // Le GIE est facultatif : sans liste, on s'inscrit sans GIE.
    }
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    const t = this.t();
    const found: ReturnType<typeof this.errors> = {};
    if (!this.firstName().trim() || !this.lastName().trim()) found.name = t("registration.error.name");
    if (!this.sex()) found.sex = t("registration.error.sex");
    if (!isSenegalPhone(this.phone())) found.phone = t("registration.error.phone");
    if (!/^\d{5}$/.test(this.code())) found.code = t("registration.error.code");
    else if (this.code() !== this.codeConfirm()) found.codeConfirm = t("registration.error.codeMismatch");
    if (!this.scoopId()) found.scoop = t("registration.error.scoop");
    this.errors.set(found);
    this.apiError.set("");
    const sex = this.sex();
    if (Object.keys(found).length || !sex) return;

    this.busy.set(true);
    try {
      await registerAccount({
        role: this.role(),
        firstName: this.firstName().trim(),
        lastName: this.lastName().trim(),
        sex,
        phone: this.phone(),
        code: this.code(),
        scoopId: this.scoopId(),
        ...(this.organisationId() && { organisationId: this.organisationId() }),
      });
      this.done.set(true);
    } catch (error) {
      const cause = error instanceof ApiError ? ((error.details as { code?: string } | undefined)?.code ?? error.code) : "";
      this.apiError.set(
        cause === "PHONE_TAKEN"
          ? t("registration.error.phoneTaken")
          : cause === "REGISTRATION_CLOSED"
            ? t("registration.error.closed")
            : t("registration.error.generic"),
      );
    } finally {
      this.busy.set(false);
    }
  }
}
