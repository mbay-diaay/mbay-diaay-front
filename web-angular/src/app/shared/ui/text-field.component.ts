import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from "@angular/core";

import { formatSenegalPhone } from "@/lib/phone-sn";

import { LocaleService } from "../locale.service";
import { FIELD_PRESETS, type FieldMask, type FieldPreset } from "./field-presets";

import { IconComponent, type IconName } from "./icon.component";

let nextId = 0;

/** Ne garde que les caractères permis par le masque (collage compris). */
function applyMask(mask: FieldMask | null, raw: string, maxlength: number | null): string {
  if (mask === "phoneSn") return formatSenegalPhone(raw);
  if (mask === "digits") {
    const digits = raw.replace(/\D/g, "");
    return maxlength ? digits.slice(0, maxlength) : digits;
  }
  if (mask === "decimal") {
    const cleaned = raw.replace(",", ".").replace(/[^\d.]/g, "");
    const dot = cleaned.indexOf(".");
    const single = dot < 0 ? cleaned : cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, "");
    return maxlength ? single.slice(0, maxlength) : single;
  }
  return raw;
}

/**
 * Champ de saisie (charte V2) : libellé en capitales, icône facultative, aide et message d'erreur.
 *
 * `<ui-text-field label="Commune" [value]="commune()" (valueChange)="commune.set($event)" [error]="errors().commune" />`
 *
 * - Bordure visible au repos, contour forêt + halo au focus, rouge si `error` est renseigné.
 * - L'erreur est reliée au champ (`aria-invalid` + `aria-describedby`) et annoncée par les lecteurs d'écran.
 * - `focus()` permet au parent de placer le curseur sur le premier champ fautif.
 * - `preset` (prénom, téléphone, CNI, montant…) : placeholder d'exemple, icône, clavier et longueur
 *   communs à toute l'app (`field-presets.ts`) ; une valeur passée explicitement l'emporte.
 */
@Component({
  selector: "ui-text-field",
  imports: [IconComponent],
  host: { class: "block" },
  styles: `
    .label {
      display: flex;
      align-items: baseline;
      gap: 6px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--v2-ardoise);
    }
    .optional {
      text-transform: none;
      letter-spacing: 0;
      font-weight: 500;
      color: var(--v2-gris-texte);
    }
    .box {
      position: relative;
      margin-top: 8px;
    }
    .icon {
      pointer-events: none;
      position: absolute;
      inset: 0 auto 0 0;
      display: grid;
      width: 48px;
      place-items: center;
      color: var(--v2-gris-texte);
    }
    input {
      height: 52px;
      width: 100%;
      border-radius: 16px;
      border: 1.5px solid var(--v2-gris-trait);
      background: var(--v2-blanc);
      padding: 0 16px;
      font-size: 15px;
      font-weight: 600;
      color: var(--v2-encre);
      transition:
        border-color 0.15s ease,
        box-shadow 0.15s ease;
    }
    input.with-toggle {
      padding-right: 52px;
    }
    .toggle {
      position: absolute;
      inset: 0 0 0 auto;
      display: grid;
      width: 48px;
      place-items: center;
      border-radius: 0 16px 16px 0;
      color: var(--v2-ardoise);
      cursor: pointer;
    }
    .toggle:focus-visible {
      outline: 2px solid var(--v2-foret);
      outline-offset: -4px;
    }
    input.with-icon {
      padding-left: 48px;
    }
    input::placeholder {
      color: var(--v2-gris-texte);
      font-weight: 500;
      opacity: 0.8;
    }
    input:hover {
      border-color: var(--v2-gris-texte);
    }
    input:focus-visible {
      outline: none;
      border: 2px solid var(--v2-foret);
      box-shadow: var(--v2-halo);
    }
    input:disabled {
      background: var(--v2-creme);
      color: var(--v2-gris-texte);
      cursor: not-allowed;
    }
    input[aria-invalid="true"] {
      border: 2px solid var(--v2-erreur-fg);
    }
    .hint {
      margin-top: 6px;
      font-size: 13px;
      font-weight: 500;
      color: var(--v2-gris-texte);
    }
    .error {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 6px;
      font-size: 13px;
      font-weight: 700;
      color: var(--v2-erreur-fg);
    }
  `,
  template: `
    <label class="label" [for]="inputId">
      {{ label() }}
      @if (optional()) {
        <span class="optional">{{ optional() }}</span>
      }
    </label>
    <div class="box">
      @if (eff().icon; as iconName) {
        <span class="icon" aria-hidden="true"><ui-icon [name]="iconName" [size]="20" /></span>
      }
      <input
        #field
        [id]="inputId"
        [type]="eff().type === 'password' && revealed() ? 'text' : eff().type"
        [class.with-icon]="!!eff().icon"
        [class.with-toggle]="eff().type === 'password'"
        [placeholder]="eff().placeholder"
        [attr.autocomplete]="eff().autocomplete || null"
        [attr.inputmode]="eff().inputmode || null"
        [attr.maxlength]="eff().maxlength || null"
        [attr.aria-invalid]="error() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [value]="value()"
        [disabled]="disabled()"
        (input)="onInput($any($event.target))"
      />
      @if (eff().type === "password") {
        <button
          type="button"
          class="toggle"
          [disabled]="disabled()"
          [attr.aria-label]="revealed() ? t()('auth.password.hide') : t()('auth.password.show')"
          [attr.aria-pressed]="revealed()"
          (click)="revealed.set(!revealed())"
        >
          <ui-icon [name]="revealed() ? 'visibility_off' : 'visibility'" [size]="20" />
        </button>
      }
    </div>
    @if (error()) {
      <p class="error" [id]="errorId" role="alert"><ui-icon name="warning" [size]="16" />{{ error() }}</p>
    } @else if (hint()) {
      <p class="hint" [id]="hintId">{{ hint() }}</p>
    }
  `,
})
export class TextFieldComponent {
  readonly label = input.required<string>();
  readonly value = input("");
  readonly placeholder = input("");
  readonly type = input<"text" | "email" | "tel" | "password" | "date" | "datetime-local" | "number" | null>(null);
  readonly hint = input("");
  readonly error = input("");
  /** Mention « (facultatif) » à côté du libellé. */
  readonly optional = input("");
  readonly icon = input<IconName | null>(null);
  readonly autocomplete = input("");
  readonly inputmode = input("");
  readonly maxlength = input<number | null>(null);
  readonly disabled = input(false);
  /** Champ type de l'app : placeholder d'exemple, icône, clavier, longueur (voir `field-presets.ts`). */
  readonly preset = input<FieldPreset | null>(null);
  /** Mise en forme à la frappe (voir `FieldMask`) ; sans valeur : celle du champ type, sinon « decimal » pour `type="number"`. */
  readonly mask = input<FieldMask | null>(null);
  readonly valueChange = output<string>();

  private readonly t = inject(LocaleService).t;
  /** Mot de passe affiché en clair (bouton œil) : remis à « masqué » à chaque ouverture du formulaire. */
  protected readonly revealed = signal(false);

  /** Valeurs effectives : ce qui est passé au champ, sinon le champ type, sinon rien. */
  protected readonly eff = computed(() => {
    const p = this.preset() ? FIELD_PRESETS[this.preset()!] : null;
    const requestedType = this.type() ?? p?.type ?? "text";
    // Un nombre n'est jamais un `type="number"` natif : il laisserait passer « e », « + », « - » et la molette.
    const mask: FieldMask | null =
      this.mask() ?? p?.mask ?? (requestedType === "number" ? "decimal" : null);
    return {
      type: requestedType === "number" ? "text" : requestedType,
      placeholder: this.placeholder() || (p ? this.t()(p.placeholder) : ""),
      icon: this.icon() ?? p?.icon ?? null,
      autocomplete: this.autocomplete() || p?.autocomplete || "",
      inputmode: this.inputmode() || p?.inputmode || (mask === "decimal" ? "decimal" : mask === "digits" ? "numeric" : ""),
      maxlength: this.maxlength() ?? p?.maxlength ?? null,
      mask,
    };
  });

  private readonly uid = nextId++;
  protected readonly inputId = `tf-${this.uid}`;
  protected readonly hintId = `tf-${this.uid}-hint`;
  protected readonly errorId = `tf-${this.uid}-error`;
  protected readonly describedBy = computed(() => (this.error() ? this.errorId : this.hint() ? this.hintId : null));

  private readonly field = viewChild<ElementRef<HTMLInputElement>>("field");

  /** Applique le masque du champ type (ex. téléphone sénégalais) puis rend la valeur, y compris dans la zone de saisie. */
  protected onInput(target: HTMLInputElement): void {
    const formatted = applyMask(this.eff().mask, target.value, this.eff().maxlength);
    if (formatted !== target.value) target.value = formatted;
    this.valueChange.emit(formatted);
  }

  focus(): void {
    this.field()?.nativeElement.focus();
  }
}
