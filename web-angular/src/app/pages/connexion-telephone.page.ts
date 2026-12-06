import { Component, inject, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";

import { ApiError } from "@/lib/api/client";
import { signInByPhone } from "@/lib/api/registration";
import { hydrateSessionFromApi } from "@/lib/api/session";
import { setAccessToken } from "@/lib/api/tokens";
import { isSenegalPhone } from "@/lib/phone-sn";
import { AUTH_FORM_STYLES } from "@shared/auth-form.styles";
import { AuthShellComponent } from "@shared/auth-shell.component";
import { LocaleService } from "@shared/locale.service";
import { TextFieldComponent } from "@shared/ui/text-field.component";

/**
 * Connexion d'un technicien ou d'un producteur : numéro de téléphone + code à 5 chiffres choisi à l'inscription.
 * Tant que la coopérative n'a pas validé la demande, la personne lit « validation en cours ».
 */
@Component({
  selector: "app-connexion-telephone-page",
  imports: [RouterLink, AuthShellComponent, TextFieldComponent],
  styles: AUTH_FORM_STYLES,
  template: `
    <app-auth-shell>
      <h1 class="text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] lg:text-[40px]">{{ t()("auth.login.title") }}</h1>
      <form class="mt-6 space-y-5" novalidate (submit)="$event.preventDefault(); submit()">
        <ui-text-field preset="phoneSn" [label]="t()('registration.login.phone')" [value]="phone()" [error]="phoneError()" (valueChange)="phone.set($event); phoneError.set('')" />
        <ui-text-field type="password" mask="digits" inputmode="numeric" autocomplete="current-password" [maxlength]="5" [label]="t()('registration.login.code')" [value]="code()" [error]="codeError()" (valueChange)="code.set($event); codeError.set('')" />

        @if (message()) {
          <p role="alert" class="alert" [attr.data-kind]="messageKind()">{{ message() }}</p>
        }

        <button type="submit" class="btn-primary !mt-7" [disabled]="busy()">
          <span>{{ busy() ? t()("auth.login.submitting") : t()("auth.login.submit") }}</span>
        </button>
      </form>
      <p class="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
        <a routerLink="/inscription" class="link">{{ t()("registration.register") }}</a>
        <a routerLink="/login" class="link">{{ t()("registration.login.mode.email") }}</a>
      </p>
    </app-auth-shell>
  `,
})
export default class ConnexionTelephonePage {
  private readonly router = inject(Router);
  protected readonly locale = inject(LocaleService);
  protected readonly t = this.locale.t;

  protected readonly phone = signal("");
  protected readonly code = signal("");
  protected readonly phoneError = signal("");
  protected readonly codeError = signal("");
  protected readonly message = signal("");
  protected readonly messageKind = signal<"pending" | "error">("error");
  protected readonly busy = signal(false);

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    const t = this.t();
    this.message.set("");
    if (!isSenegalPhone(this.phone())) {
      this.phoneError.set(t("registration.login.errorPhone"));
      return;
    }
    if (!/^\d{5}$/.test(this.code())) {
      this.codeError.set(t("registration.login.errorCode"));
      return;
    }
    this.busy.set(true);
    try {
      const data = await signInByPhone(this.phone(), this.code());
      setAccessToken(data.accessToken);
      if (!(await hydrateSessionFromApi())) throw new Error("session");
      await this.router.navigate([data.user.role === "producteur" ? "/dashboard/dossiers" : `/dashboard/${data.user.role}`]);
    } catch (error) {
      const cause = error instanceof ApiError ? ((error.details as { code?: string } | undefined)?.code ?? error.code) : "";
      if (cause === "REGISTRATION_PENDING") {
        this.messageKind.set("pending");
        this.message.set(t("registration.login.pending"));
      } else if (cause === "REGISTRATION_REFUSED") {
        this.message.set(error instanceof ApiError && error.message ? error.message : t("registration.login.refused"));
      } else if (error instanceof ApiError && error.status === 429) {
        this.message.set(t("auth.error.rate_limited"));
      } else {
        this.message.set(t("registration.login.invalid"));
      }
    } finally {
      this.busy.set(false);
    }
  }
}
