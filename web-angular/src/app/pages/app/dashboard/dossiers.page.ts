import { Component, computed, inject, signal } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";

import type { MessageKey } from "@/lib/i18n";
import { type DraftIssue, draftFormatIssues, validateDraft } from "@/lib/dossiers";
import {
  DOCUMENT_KINDS,
  type DossierDocumentKind,
  type DossierDraft,
  type DossierProfile,
  type DossierStatus,
  type ProducerDossier,
} from "@/lib/mock/cooperative";
import { inScope, scopedDossiers } from "@/lib/scope";
import { fmtDate, nf } from "@/lib/format";
import { AppShellComponent } from "@shared/app-shell.component";
import { LocaleService } from "@shared/locale.service";
import { ProducerWorkflow } from "@shared/producer-workflow.service";
import { StoreService } from "@shared/store.service";
import { createPager } from "@shared/pager";
import {
  detailFact,
  detailKpi,
  DetailModalComponent,
  FileSlotsComponent,
  IconComponent,
  ImagePickerComponent,
  initialsOf,
  ModalComponent,
  PaginationComponent,
  SelectComponent,
  SnackbarService,
  StatCardsComponent,
  TextFieldComponent,
  TONE,
  V2_PAGE_STYLES,
  type DetailView,
  type FileSlot,
  type IconName,
  type SelectOption,
  type SlotFile,
  type StatCard,
} from "@shared/ui";

type View = "tous" | "a-traiter" | DossierStatus;
const TO_PROCESS: DossierStatus[] = ["soumis", "en examen"];
const FILTERS = ["brouillon", "complément demandé", "approuvé", "refusé"] as const;
const FILTER_LABEL: Record<(typeof FILTERS)[number], MessageKey> = {
  brouillon: "dossiers.filter.brouillon",
  "complément demandé": "dossiers.filter.complément demandé",
  approuvé: "dossiers.filter.approuvé",
  refusé: "dossiers.filter.refusé",
};

/** Couleur d'état de chaque étape du dossier (charte V2). */
const STATUS: Record<DossierStatus, { bg: string; fg: string }> = {
  brouillon: TONE.neutre,
  soumis: TONE.attente,
  "en examen": TONE.info,
  "complément demandé": TONE.culture,
  approuvé: TONE.succes,
  refusé: TONE.erreur,
};

const DAY = 86_400_000;
/** Même plafond que le store (`addDocument`) : 5 Mo par pièce. */
const MAX_FILE_KB = 5 * 1024;

type NewForm = {
  scoopId: string;
  firstName: string;
  lastName: string;
  sex: "F" | "H";
  age: string;
  birthDate: string;
  phone: string;
  cni: string;
  village: string;
  orgId: string;
  createMember: boolean;
};
/** Étape 2 : tout est facultatif. Les nombres restent du texte tant qu'ils ne sont pas validés. */
type ProfileForm = {
  opStatus: string;
  education: string;
  seniority: string;
  smartphone: boolean | null;
  womanHead: boolean;
  handicap: boolean;
  rotatingFund: boolean;
  consent: boolean;
  plotCount: string;
  totalArea: string;
  cultivatedArea: string;
};
type ProfileFlag = "womanHead" | "handicap" | "rotatingFund" | "consent";
const OP_STATUS: readonly [string, string][] = [
  ["Membre simple", "simple"],
  ["Membre du bureau", "bureau"],
  ["Présidente ou président", "president"],
  ["Responsable de GIE", "gie"],
  ["Autre", "other"],
];
const EDUCATION: readonly [string, string][] = [
  ["Aucun", "none"],
  ["Coranique ou arabe", "koranic"],
  ["Alphabétisé", "literate"],
  ["Primaire", "primary"],
  ["Secondaire", "secondary"],
  ["Supérieur", "higher"],
];
/** Champs de l'étape 1 : « Suivant » les contrôle avant de passer à la suite. */
const STEP_ONE_FIELDS: readonly string[] = [
  "firstName",
  "lastName",
  "age",
  "phone",
  "cni",
  "village",
  "orgId",
];
const emptyProfile = (): ProfileForm => ({
  opStatus: "",
  education: "",
  seniority: "",
  smartphone: null,
  womanHead: false,
  handicap: false,
  rotatingFund: false,
  consent: false,
  plotCount: "",
  totalArea: "",
  cultivatedArea: "",
});
/** « 1,5 » ou « 1.5 » → 1.5 ; vide → null ; invalide → NaN. */
const parseNumber = (text: string): number | null => {
  const clean = text.trim().replace(",", ".");
  return clean === "" ? null : Number(clean);
};
type PendingFile = {
  key: string;
  name: string;
  sizeKb: number;
  mime: string;
  kind: DossierDocumentKind;
};

const emptyForm = (scoopId: string): NewForm => ({
  scoopId,
  firstName: "",
  lastName: "",
  sex: "F",
  age: "",
  birthDate: "",
  phone: "",
  cni: "",
  village: "",
  orgId: "",
  createMember: true,
});

/**
 * Dossiers producteurs (charte V2) : statistiques, recherche + filtres à compteurs, tableau paginé,
 * détail en modale (lien « Ouvrir le dossier » pour instruire), création d'un brouillon en modale.
 */
@Component({
  selector: "app-dossiers-page",
  imports: [
    AppShellComponent,
    FileSlotsComponent,
    ImagePickerComponent,
    IconComponent,
    ModalComponent,
    DetailModalComponent,
    PaginationComponent,
    SelectComponent,
    StatCardsComponent,
    TextFieldComponent,
  ],
  styles: [
    V2_PAGE_STYLES,
    `
      .lbl {
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--v2-ardoise);
      }
      .seg-form button {
        flex: 1;
        justify-content: center;
      }
      .dup {
        background: var(--v2-bloquant-bg);
        color: var(--v2-bloquant-fg);
      }
      .sec {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 26px 0 14px;
        font-size: 14px;
        font-weight: 800;
        color: var(--v2-foret);
      }
      .sec:first-child {
        margin-top: 4px;
      }
      .sec .n {
        border-radius: 999px;
        background: var(--v2-foret);
        padding: 1px 8px;
        font-size: 12px;
        color: var(--v2-citron);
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
      .check {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
      }
      .steps {
        display: flex;
        align-items: flex-start;
        gap: 0;
        margin: 0 0 26px;
        padding: 0;
        list-style: none;
      }
      .step {
        position: relative;
        display: flex;
        flex: 1;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        text-align: center;
      }
      .step:not(:first-child)::before {
        content: "";
        position: absolute;
        top: 19px;
        right: 50%;
        left: -50%;
        height: 2px;
        background: var(--v2-gris-trait);
      }
      .step.done:not(:first-child)::before,
      .step.on:not(:first-child)::before {
        background: var(--v2-foret);
      }
      .step-dot {
        position: relative;
        z-index: 1;
        display: grid;
        height: 40px;
        width: 40px;
        place-items: center;
        border-radius: 999px;
        border: 2px solid var(--v2-gris-trait);
        background: var(--v2-blanc);
        font-size: 15px;
        font-weight: 800;
        color: var(--v2-gris-texte);
      }
      .step-dot:not(:disabled) {
        cursor: pointer;
      }
      .step.on .step-dot {
        border-color: var(--v2-foret);
        background: var(--v2-foret);
        color: var(--v2-citron);
        box-shadow: var(--v2-halo);
      }
      .step.done .step-dot {
        border-color: var(--v2-foret);
        background: var(--v2-creme);
        color: var(--v2-foret);
      }
      .step-label {
        font-size: 13px;
        font-weight: 700;
        color: var(--v2-gris-texte);
      }
      .step.on .step-label {
        color: var(--v2-foret);
      }
      .step-intro {
        margin: 0 0 4px;
        border-radius: 16px;
        background: var(--v2-creme);
        padding: 12px 16px;
        font-size: 14px;
        font-weight: 600;
        color: var(--v2-ardoise);
      }
      .flag {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        border-radius: 16px;
        border: 1.5px solid var(--v2-gris-trait);
        background: var(--v2-blanc);
        padding: 14px 16px;
        cursor: pointer;
        transition:
          border-color 0.15s ease,
          background 0.15s ease;
      }
      .flag:hover {
        border-color: var(--v2-gris-texte);
      }
      .flag.on {
        border-color: var(--v2-foret);
        background: var(--v2-creme);
      }
      .flag input {
        margin-top: 2px;
        height: 20px;
        width: 20px;
        flex-shrink: 0;
        accent-color: var(--v2-foret);
        cursor: pointer;
      }
      .flag-title {
        display: block;
        font-size: 14.5px;
        font-weight: 800;
        color: var(--v2-encre);
      }
      .flag-hint {
        display: block;
        margin-top: 2px;
        font-size: 13px;
        font-weight: 500;
        color: var(--v2-gris-texte);
      }
      .recap {
        margin-bottom: 4px;
        border-radius: 20px;
        background: var(--v2-foret);
        padding: 18px 20px;
        color: var(--v2-blanc);
      }
      .recap-name {
        margin: 0 0 12px;
        font-size: 18px;
        font-weight: 800;
        color: var(--v2-citron);
      }
      .recap-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px 20px;
        margin: 0;
      }
      .recap-grid dt {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        opacity: 0.75;
      }
      .recap-grid dd {
        margin: 2px 0 0;
        font-size: 14.5px;
        font-weight: 700;
        overflow-wrap: anywhere;
      }
      @media (max-width: 480px) {
        .step-label {
          font-size: 12px;
        }
      }
      .check input {
        height: 20px;
        width: 20px;
        accent-color: var(--v2-foret);
        cursor: pointer;
      }
    `,
  ],
  template: `
    <app-shell [perm]="perms" [area]="t()('dossiers.area')">
      <!-- ───── En-tête ───── -->
      <header class="rise flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div class="min-w-0">
          <p class="mono" style="color: var(--v2-gris-texte)">{{ t()("dossiers.eyebrow") }}</p>
          <h1
            class="mt-2 text-[30px] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[38px]"
          >
            {{ t()("dossiers.title") }}
          </h1>
          <p class="mt-2 max-w-2xl text-[16px] font-medium" style="color: var(--v2-gris-texte)">
            {{
              store.can("dossier.review")
                ? t()("dossiers.description.reviewer")
                : t()("dossiers.description.creator")
            }}
          </p>
        </div>
        @if (canCreate()) {
          <button type="button" class="btn btn-primary" (click)="openNew()">
            {{ t()("dossiers.new") }}
            <span class="btn-chip"><ui-icon name="add" [size]="20" /></span>
          </button>
        }
      </header>

      <!-- ───── Statistiques ───── -->
      <ui-stat-cards class="rise mt-8" [stats]="stats()" />

      <!-- ───── Recherche · filtres ───── -->
      <div class="toolbar card mt-6">
        <label class="search">
          <ui-icon name="search" [size]="20" />
          <input
            type="search"
            [placeholder]="t()('dossiers.search.placeholder')"
            [attr.aria-label]="t()('dossiers.search.aria')"
            [value]="q()"
            (input)="q.set($any($event.target).value)"
          />
        </label>
        <div class="seg" role="radiogroup" [attr.aria-label]="t()('dossiers.filter.group')">
          @for (filterButton of filterButtons(); track filterButton.id) {
            <button
              type="button"
              role="radio"
              [class.on]="view() === filterButton.id"
              [attr.aria-checked]="view() === filterButton.id"
              (click)="view.set(filterButton.id)"
            >
              {{ filterButton.label
              }}<span class="n" [class.zero]="!filterButton.count">{{ filterButton.count }}</span>
            </button>
          }
        </div>
      </div>

      <p class="sub mt-4" aria-live="polite">
        {{
          t()("dossiers.count", {
            shown: nf.format(shown().length),
            total: nf.format(mine().length),
          })
        }}
      </p>

      <!-- ───── Liste ───── -->
      <section class="card mt-3 overflow-hidden">
        @if (shown().length) {
          <div class="overflow-x-auto">
            <table class="tbl min-w-[880px]">
              <thead>
                <tr>
                  <th>{{ t()("dossiers.col.future") }}</th>
                  <th>{{ t()("dossiers.col.scoop") }}</th>
                  <th>{{ t()("dossiers.col.tech") }}</th>
                  <th>{{ t()("dossiers.col.updated") }}</th>
                  <th class="text-right">{{ t()("dossiers.col.age") }}</th>
                  <th>{{ t()("dossiers.col.status") }}</th>
                  <th class="text-right">{{ t()("dossiers.col.actions") }}</th>
                </tr>
              </thead>
              <tbody>
                @for (dossier of pager.items(); track dossier.id) {
                  <tr class="row-link" (click)="detailId.set(dossier.id)">
                    <td>
                      <span class="flex items-center gap-3">
                        <span
                          class="avatar"
                          [style.background]="status[dossier.status].bg"
                          [style.color]="status[dossier.status].fg"
                          >{{ initials(name(dossier)) }}</span
                        >
                        <span class="min-w-0">
                          <span class="block truncate font-bold">{{ name(dossier) }}</span>
                          <span class="sub flex items-center gap-1.5 truncate">
                            {{ dossier.draft.village || t()("dossiers.row.noVillage") }}
                            @if (dossier.possibleDuplicateOf) {
                              <span class="badge dup">{{ t()("dossiers.row.duplicate") }}</span>
                            }
                          </span>
                        </span>
                      </span>
                    </td>
                    <td class="max-w-52 truncate font-medium" [title]="scoopName(dossier.scoopId)">
                      {{ scoopName(dossier.scoopId) }}
                    </td>
                    <td class="font-medium">{{ dossier.createdBy }}</td>
                    <td class="whitespace-nowrap font-medium tabular-nums">
                      {{ fmtDate(dossier.updatedAt) }}
                    </td>
                    <td
                      class="whitespace-nowrap text-right font-extrabold tabular-nums"
                      [style.color]="
                        ageDays(dossier) > 14 && isOpen(dossier) ? 'var(--v2-erreur-fg)' : null
                      "
                    >
                      {{
                        t()(
                          ageDays(dossier) > 1 ? "dossiers.age.days.autre" : "dossiers.age.days.un",
                          { count: ageDays(dossier) }
                        )
                      }}
                    </td>
                    <td>
                      <span
                        class="badge"
                        [style.background]="status[dossier.status].bg"
                        [style.color]="status[dossier.status].fg"
                        >{{ t()(statusKey(dossier.status)) }}</span
                      >
                    </td>
                    <td>
                      <span class="flex justify-end">
                        <button
                          type="button"
                          class="act"
                          [title]="t()('common.view')"
                          [attr.aria-label]="t()('dossiers.view.aria', { name: name(dossier) })"
                          (click)="$event.stopPropagation(); detailId.set(dossier.id)"
                        >
                          <ui-icon name="visibility" [size]="18" />
                        </button>
                      </span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <ui-pagination class="px-5 pb-5" [pager]="pager" />
        } @else {
          <div class="flex flex-col items-center gap-3 p-10 text-center">
            <span
              class="grid size-14 place-items-center rounded-[16px]"
              style="background: var(--v2-sauge); color: var(--v2-foret)"
              ><ui-icon name="folder_open" [size]="26"
            /></span>
            <p class="text-[16px] font-extrabold">
              {{ mine().length ? t()("dossiers.empty.filtered") : t()("dossiers.empty.title") }}
            </p>
            @if (!mine().length) {
              <p class="sub max-w-md">
                {{ canCreate() ? t()("dossiers.empty.create") : t()("dossiers.empty.readonly") }}
              </p>
            }
          </div>
        }
      </section>

      <!-- ───── Détail ───── -->
      <ui-detail-modal [view]="detail()" (closed)="detailId.set(null)" />

      <!-- ───── Nouveau dossier : tous les champs du détail + pièces jointes ───── -->
      <ui-modal
        [open]="newOpen()"
        [title]="t()('dossiers.new.title')"
        [description]="t()('dossiers.new.draftHint')"
        icon="folder_shared"
        tone="brand"
        [width]="780"
        [closeLabel]="t()('common.close')"
        (closed)="newOpen.set(false)"
      >
        <div class="pb-6 pt-2">
          <ol class="steps" [attr.aria-label]="t()('dossiers.new.steps.aria')">
            @for (item of stepList(); track item.n) {
              <li
                class="step"
                [class.on]="step() === item.n"
                [class.done]="step() > item.n"
                [attr.aria-current]="step() === item.n ? 'step' : null"
              >
                <button
                  type="button"
                  class="step-dot"
                  [disabled]="item.n > step()"
                  [attr.aria-label]="item.label"
                  (click)="goStep(item.n)"
                >
                  @if (step() > item.n) {
                    <ui-icon name="check" [size]="18" />
                  } @else {
                    {{ item.n }}
                  }
                </button>
                <span class="step-label">{{ item.label }}</span>
              </li>
            }
          </ol>

          @if (step() === 1) {
            <!-- Identité -->
            <h3 class="sec">
              <ui-icon name="person" [size]="18" />{{ t()("dossiers.new.section.identity") }}
            </h3>
            <ui-image-picker
              class="mb-5"
              [value]="photo()"
              [name]="form().firstName + ' ' + form().lastName"
              (picked)="photo.set($event.dataUrl)"
              (cleared)="photo.set(null)"
            />
            <div class="grid gap-5 sm:grid-cols-2">
              <ui-text-field
                preset="firstName"
                [label]="t()('dossiers.new.firstName')"
                [value]="form().firstName"
                [error]="err('firstName')"
                (valueChange)="setField('firstName', $event)"
              />
              <ui-text-field
                preset="lastName"
                [label]="t()('dossiers.new.lastName')"
                [value]="form().lastName"
                [error]="err('lastName')"
                (valueChange)="setField('lastName', $event)"
              />
              <div>
                <p class="lbl">{{ t()("dossiers.new.sex") }}</p>
                <div
                  class="seg seg-form mt-2"
                  role="radiogroup"
                  [attr.aria-label]="t()('dossiers.new.sex')"
                >
                  <button
                    type="button"
                    role="radio"
                    [class.on]="form().sex === 'F'"
                    [attr.aria-checked]="form().sex === 'F'"
                    (click)="setField('sex', 'F')"
                  >
                    {{ t()("dossiers.new.female") }}
                  </button>
                  <button
                    type="button"
                    role="radio"
                    [class.on]="form().sex === 'H'"
                    [attr.aria-checked]="form().sex === 'H'"
                    (click)="setField('sex', 'H')"
                  >
                    {{ t()("dossiers.new.male") }}
                  </button>
                </div>
              </div>
              <ui-text-field
                preset="age"
                [label]="t()('dossiers.detail.info.age')"
                [value]="form().age"
                [error]="err('age')"
                (valueChange)="setField('age', $event)"
              />
              <ui-text-field
                type="date"
                [label]="t()('dossiers.field.birthDate')"
                [hint]="t()('dossiers.field.birthDateHint')"
                [value]="form().birthDate"
                [error]="err('birthDate')"
                (valueChange)="setField('birthDate', $event)"
              />
            </div>

            <!-- Contact et CNI -->
            <h3 class="sec">
              <ui-icon name="call" [size]="18" />{{ t()("dossiers.new.section.contact") }}
            </h3>
            <div class="grid gap-5 sm:grid-cols-2">
              <ui-text-field
                preset="phone"
                [label]="t()('dossiers.detail.info.phone')"
                [value]="form().phone"
                [error]="err('phone')"
                (valueChange)="setField('phone', $event)"
              />
              <ui-text-field
                preset="cni"
                [label]="t()('dossiers.detail.info.cni')"
                [hint]="t()('dossiers.detail.edit.cniHint')"
                [value]="form().cni"
                [error]="err('cni')"
                (valueChange)="setField('cni', $event)"
              />
            </div>

            <!-- Rattachement -->
            <h3 class="sec">
              <ui-icon name="hub" [size]="18" />{{ t()("dossiers.new.section.attach") }}
            </h3>
            <div class="grid gap-5 sm:grid-cols-2">
              @if (createScoops().length > 1) {
                <div>
                  <p class="lbl">{{ t()("dossiers.new.scoop") }}</p>
                  <ui-select
                    class="mt-2 block"
                    [label]="t()('dossiers.new.scoop')"
                    leadingIcon="apartment"
                    [options]="scoopOptions()"
                    [value]="form().scoopId"
                    (valueChange)="setScoop($event)"
                  />
                </div>
              }
              <div>
                <p class="lbl">{{ t()("dossiers.detail.info.org") }}</p>
                <ui-select
                  class="mt-2 block"
                  [label]="t()('dossiers.detail.info.org')"
                  leadingIcon="hub"
                  [options]="orgOptions()"
                  [value]="form().orgId"
                  (valueChange)="setOrg($event)"
                />
                @if (err("orgId")) {
                  <p class="field-err"><ui-icon name="warning" [size]="16" />{{ err("orgId") }}</p>
                }
              </div>
              <ui-text-field
                preset="village"
                [label]="t()('dossiers.detail.info.village')"
                [value]="form().village"
                [error]="err('village')"
                (valueChange)="setField('village', $event)"
              />
            </div>
            <label class="check mt-5">
              <input
                type="checkbox"
                [checked]="form().createMember"
                (change)="setField('createMember', $any($event.target).checked)"
              />
              <span>{{ t()("dossiers.detail.edit.createMember") }}</span>
            </label>

          }

          @if (step() === 2) {
            <p class="step-intro">{{ t()("dossiers.new.profile.intro") }}</p>

            <h3 class="sec">
              <ui-icon name="person" [size]="18" />{{ t()("dossiers.new.profile.section.profile") }}
            </h3>
            <div class="grid gap-5 sm:grid-cols-2">
              <div>
                <p class="lbl">{{ t()("dossiers.new.profile.opStatus") }}</p>
                <ui-select
                  class="mt-2 block"
                  [label]="t()('dossiers.new.profile.opStatus')"
                  leadingIcon="hub"
                  [options]="opStatusOptions()"
                  [value]="profile().opStatus"
                  (valueChange)="setProfile('opStatus', $event)"
                />
              </div>
              <div>
                <p class="lbl">{{ t()("dossiers.new.profile.education") }}</p>
                <ui-select
                  class="mt-2 block"
                  [label]="t()('dossiers.new.profile.education')"
                  leadingIcon="school"
                  [options]="educationOptions()"
                  [value]="profile().education"
                  (valueChange)="setProfile('education', $event)"
                />
              </div>
              <ui-text-field mask="digits"
                type="number"
                inputmode="numeric"
                [maxlength]="2"
                icon="calendar_today"
                [label]="t()('dossiers.new.profile.seniority')"
                [optional]="t()('dossiers.new.optional')"
                [hint]="t()('dossiers.new.profile.seniorityHint')"
                [value]="profile().seniority"
                [error]="profileError('seniority')"
                (valueChange)="setProfile('seniority', $event)"
              />
              <div>
                <p class="lbl">{{ t()("dossiers.new.profile.smartphone") }}</p>
                <div
                  class="seg seg-form mt-2"
                  role="radiogroup"
                  [attr.aria-label]="t()('dossiers.new.profile.smartphone')"
                >
                  <button
                    type="button"
                    role="radio"
                    [class.on]="profile().smartphone === true"
                    [attr.aria-checked]="profile().smartphone === true"
                    (click)="toggleSmartphone(true)"
                  >
                    {{ t()("dossiers.new.yes") }}
                  </button>
                  <button
                    type="button"
                    role="radio"
                    [class.on]="profile().smartphone === false"
                    [attr.aria-checked]="profile().smartphone === false"
                    (click)="toggleSmartphone(false)"
                  >
                    {{ t()("dossiers.new.no") }}
                  </button>
                </div>
              </div>
            </div>

            <h3 class="sec">
              <ui-icon name="fact_check" [size]="18" />{{ t()("dossiers.new.profile.section.situation") }}
            </h3>
            <div class="grid gap-3 sm:grid-cols-2">
              @for (flag of situationFlags(); track flag.key) {
                <label class="flag" [class.on]="profile()[flag.key]">
                  <input
                    type="checkbox"
                    [checked]="profile()[flag.key]"
                    (change)="setProfile(flag.key, $any($event.target).checked)"
                  />
                  <span class="min-w-0">
                    <span class="flag-title">{{ flag.label }}</span>
                    <span class="flag-hint">{{ flag.hint }}</span>
                  </span>
                </label>
              }
            </div>

            <h3 class="sec">
              <ui-icon name="landscape" [size]="18" />{{ t()("dossiers.new.profile.section.farm") }}
            </h3>
            <div class="grid gap-5 sm:grid-cols-3">
              <ui-text-field mask="digits"
                type="number"
                inputmode="numeric"
                [maxlength]="3"
                [label]="t()('dossiers.new.profile.plotCount')"
                [optional]="t()('dossiers.new.optional')"
                [value]="profile().plotCount"
                [error]="profileError('plotCount')"
                (valueChange)="setProfile('plotCount', $event)"
              />
              <ui-text-field mask="decimal"
                inputmode="decimal"
                [maxlength]="7"
                [label]="t()('dossiers.new.profile.totalArea')"
                [optional]="t()('dossiers.new.optional')"
                [hint]="t()('dossiers.new.profile.areaHint')"
                [value]="profile().totalArea"
                [error]="profileError('totalArea')"
                (valueChange)="setProfile('totalArea', $event)"
              />
              <ui-text-field mask="decimal"
                inputmode="decimal"
                [maxlength]="7"
                [label]="t()('dossiers.new.profile.cultivatedArea')"
                [optional]="t()('dossiers.new.optional')"
                [value]="profile().cultivatedArea"
                [error]="profileError('cultivatedArea')"
                (valueChange)="setProfile('cultivatedArea', $event)"
              />
            </div>
          }

          @if (step() === 3) {
            <section class="recap" [attr.aria-label]="t()('dossiers.new.recap.title')">
              <p class="recap-name">{{ recapName() }}</p>
              <dl class="recap-grid">
                @for (row of recapRows(); track row.label) {
                  <div>
                    <dt>{{ row.label }}</dt>
                    <dd>{{ row.value }}</dd>
                  </div>
                }
              </dl>
            </section>
            <!-- Pièces jointes -->
            <h3 class="sec">
              <ui-icon name="upload_file" [size]="18" />{{ t()("dossiers.new.section.pieces") }}
              @if (files().length) {
                <span class="n">{{ files().length }}</span>
              }
            </h3>
            <ui-file-slots
              [slots]="fileSlots()"
              [files]="slotFiles()"
              accept="image/*,application/pdf"
              [hint]="t()('dossiers.new.filesHint', { mb: maxMb })"
              (added)="addFiles($event.slot, $event.files)"
              (removed)="removeFile($event)"
            />
            @if (err("pièces")) {
              <p class="field-err"><ui-icon name="warning" [size]="16" />{{ err("pièces") }}</p>
            }
          }
        </div>
        @if (step() === 1) {
          <button modal-footer type="button" class="btn btn-ghost" (click)="newOpen.set(false)">
            {{ t()("common.cancel") }}
          </button>
        } @else {
          <button modal-footer type="button" class="btn btn-ghost" (click)="goStep(step() - 1)">
            <ui-icon name="arrow_back" [size]="18" />{{ t()("dossiers.new.back") }}
          </button>
        }
        <button
          modal-footer
          type="button"
          class="btn btn-ghost"
          [disabled]="!canDraft()"
          (click)="submitNew(false)"
        >
          {{ t()("dossiers.new.submit") }}
        </button>
        @if (step() < 3) {
          <button modal-footer type="button" class="btn btn-primary" (click)="next()">
            {{ t()("dossiers.new.next") }}
            <span class="btn-chip"><ui-icon name="arrow_forward" [size]="18" /></span>
          </button>
        } @else if (store.can("dossier.submit")) {
          <button modal-footer type="button" class="btn btn-primary" (click)="submitNew(true)">
            {{ t()("dossiers.new.submitNow") }}
            <span class="btn-chip"><ui-icon name="arrow_forward" [size]="18" /></span>
          </button>
        }
      </ui-modal>
    </app-shell>
  `,
})
export default class DossiersPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly snackbar = inject(SnackbarService);
  protected readonly store = inject(StoreService);
  private readonly flow = inject(ProducerWorkflow);
  protected readonly locale = inject(LocaleService);
  protected readonly t = this.locale.t;
  protected readonly nf = nf;
  protected readonly fmtDate = fmtDate;
  protected readonly initials = initialsOf;
  protected readonly status = STATUS;
  protected readonly perms = ["dossier.create", "dossier.review"] as const;
  protected readonly q = signal("");
  protected readonly view = signal<View>("tous");
  protected readonly newOpen = signal(false);
  protected readonly detailId = signal<string | null>(null);

  /** Formulaire de création : mêmes champs que le détail du dossier (`DossierDraft`) + SCOOP. */
  protected readonly form = signal<NewForm>(emptyForm(""));
  /** Erreurs par champ, affichées seulement après un essai d'envoi. */
  protected readonly issues = signal<DraftIssue[]>([]);
  protected readonly files = signal<PendingFile[]>([]);
  protected readonly maxMb = MAX_FILE_KB / 1024;

  protected readonly mine = computed(() =>
    scopedDossiers(this.store.state().dossiers, this.store.state().session),
  );

  protected readonly canCreate = computed(() => this.store.can("dossier.create"));

  constructor() {
    // « Nouveau producteur » (page Producteurs) arrive ici avec `?nouveau` : le formulaire s'ouvre tout de suite.
    if (this.route.snapshot.queryParamMap.has("nouveau")) {
      queueMicrotask(() => {
        if (this.canCreate()) this.openNew();
        void this.router.navigate([], { queryParams: { nouveau: null }, queryParamsHandling: "merge", replaceUrl: true });
      });
    }
  }

  protected readonly createScoops = computed(() => {
    const session = this.store.state().session;
    return this.store
      .state()
      .scoops.filter((s) => inScope([{ scoopId: s.id }], session).length === 1);
  });

  protected readonly scoopOptions = computed<SelectOption[]>(() =>
    this.createScoops().map((s) => ({ value: s.id, label: s.name })),
  );

  protected readonly filterButtons = computed(() => {
    const t = this.t();
    const mine = this.mine();
    const n = (f: (d: ProducerDossier) => boolean) => mine.filter(f).length;
    const buttons: { id: View; label: string; count: number }[] = [
      { id: "tous", label: t("dossiers.filter.all"), count: mine.length },
      {
        id: "a-traiter",
        label: t("dossiers.filter.toProcess"),
        count: n((d) => TO_PROCESS.includes(d.status)),
      },
    ];
    for (const s of FILTERS)
      buttons.push({ id: s, label: t(FILTER_LABEL[s]), count: n((d) => d.status === s) });
    return buttons;
  });

  protected readonly stats = computed<StatCard[]>(() => {
    const t = this.t();
    const mine = this.mine();
    const n = (st: DossierStatus[]) => mine.filter((d) => st.includes(d.status)).length;
    return [
      {
        label: t("dossiers.stat.total"),
        value: nf.format(mine.length),
        sub: t("dossiers.stat.totalSub", { count: n(["brouillon"]) }),
        icon: "folder_shared",
        bg: "",
        fg: "",
      },
      {
        label: t("dossiers.stat.toProcess"),
        value: nf.format(n(TO_PROCESS)),
        sub: t("dossiers.stat.toProcessSub"),
        icon: "fact_check",
        ...TONE.attente,
      },
      {
        label: t("dossiers.stat.complement"),
        value: nf.format(n(["complément demandé"])),
        sub: t("dossiers.stat.complementSub"),
        icon: "mark_email_unread",
        ...TONE.culture,
      },
      {
        label: t("dossiers.stat.approved"),
        value: nf.format(n(["approuvé"])),
        sub: t("dossiers.stat.approvedSub", { count: n(["refusé"]) }),
        icon: "task_alt",
        ...TONE.succes,
      },
    ];
  });

  protected readonly shown = computed(() => {
    const needle = this.q().trim().toLowerCase();
    const view = this.view();
    return this.mine()
      .filter((d) => {
        const inView =
          view === "tous" ||
          (view === "a-traiter" ? TO_PROCESS.includes(d.status) : d.status === view);
        const okQ =
          !needle ||
          `${d.draft.firstName} ${d.draft.lastName} ${d.createdBy}`.toLowerCase().includes(needle);
        return inView && okQ;
      })
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  });

  /** Pagination : mêmes règles que l'API (?page=&limit=). */
  protected readonly pager = createPager(() => this.shown());

  protected name(d: ProducerDossier): string {
    const full = `${d.draft.firstName} ${d.draft.lastName}`.trim();
    return full || `${this.t()("dossiers.row.noFirstName")} ${this.t()("dossiers.row.noLastName")}`;
  }

  /** Ancienneté : depuis la soumission, sinon depuis la création. */
  protected ageDays(d: ProducerDossier): number {
    return Math.max(
      0,
      Math.floor((Date.now() - new Date(d.submittedAt ?? d.createdAt).getTime()) / DAY),
    );
  }

  protected isOpen(d: ProducerDossier): boolean {
    return d.status !== "approuvé" && d.status !== "refusé";
  }

  protected scoopName(id: string): string {
    return this.store.state().scoops.find((s) => s.id === id)?.name ?? id;
  }

  protected statusKey(s: DossierStatus): MessageKey {
    return `dossiers.status.${s}` as MessageKey;
  }

  protected readonly detail = computed<DetailView | null>(() => {
    const id = this.detailId();
    const d = id ? this.mine().find((x) => x.id === id) : null;
    if (!d) return null;
    const t = this.t();
    const s = this.store.state();
    const org = s.orgs.find((o) => o.id === d.draft.orgId);
    const history = [...d.history].sort((a, b) => b.at.localeCompare(a.at));
    const decision = d.decision
      ? `${t(d.decision.approved ? "dossiers.status.approuvé" : "dossiers.status.refusé")} · ${fmtDate(d.decision.at)} · ${d.decision.by}`
      : null;
    return {
      title: this.name(d),
      subtitle: [d.draft.village, this.scoopName(d.scoopId)].filter(Boolean).join(" · "),
      icon: "folder_shared",
      badges: [
        { label: t(this.statusKey(d.status)), ...STATUS[d.status] },
        ...(d.possibleDuplicateOf
          ? [
              {
                label: t("dossiers.row.duplicate"),
                bg: "var(--v2-bloquant-bg)",
                fg: "var(--v2-bloquant-fg)",
              },
            ]
          : []),
      ],
      kpis: [
        detailKpi(t("dossiers.quick.documents"), d.documentIds.length, "description", TONE.info),
        detailKpi(
          t("dossiers.quick.waiting"),
          this.ageDays(d),
          "calendar_today",
          this.ageDays(d) > 14 && this.isOpen(d) ? TONE.erreur : TONE.attente,
        ),
        detailKpi(t("dossiers.quick.events"), d.history.length, "event_note", TONE.culture),
      ],
      facts: [
        detailFact(
          t("dossiers.new.sex"),
          t(d.draft.sex === "F" ? "dossiers.new.female" : "dossiers.new.male"),
          "person",
        ),
        detailFact(
          t("producteurs.col.age"),
          d.draft.age === null
            ? null
            : t("cooperatives.fiche.detail.ageValue", { count: d.draft.age }),
          "calendar_today",
        ),
        detailFact(t("producteurs.col.phone"), this.store.phone(d.draft.phone) || null, "call"),
        detailFact(t("producteurs.col.village"), d.draft.village, "location_on"),
        detailFact(t("producteurs.col.organisation"), org?.name, "hub"),
        detailFact(
          t("dossiers.quick.member"),
          t(d.draft.createMember ? "dossiers.quick.yes" : "dossiers.quick.no"),
          "group",
        ),
        detailFact(t("dossiers.quick.createdBy"), d.createdBy, "badge"),
        detailFact(t("dossiers.quick.createdAt"), fmtDate(d.createdAt), "event_note"),
        detailFact(
          t("dossiers.quick.submittedAt"),
          d.submittedAt ? fmtDate(d.submittedAt) : null,
          "upload_file",
        ),
        detailFact(t("dossiers.quick.decision"), decision, "gavel", { wide: true }),
      ],
      sections: [
        {
          title: t("dossiers.quick.history"),
          icon: "event_note",
          count: history.length || null,
          empty: t("dossiers.quick.historyEmpty"),
          items: history.slice(0, 8).map((h) => ({
            label: t(`dossiers.event.${h.action}` as MessageKey),
            sub: `${fmtDate(h.at)} · ${h.by}${h.comment ? ` · ${h.comment}` : ""}`,
          })),
          more: Math.max(0, history.length - 8),
        },
      ],
      link: ["/dashboard/dossiers", d.id],
    };
  });

  protected readonly orgOptions = computed<SelectOption[]>(() =>
    this.store
      .state()
      .orgs.filter((o) => o.scoopId === this.form().scoopId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((o) => ({ value: o.id, label: o.name, ...(o.village ? { hint: o.village } : {}) })),
  );

  protected kindKey(k: DossierDocumentKind): MessageKey {
    return `dossiers.kind.${k}` as MessageKey;
  }

  protected err(field: DraftIssue["field"]): string {
    return this.issues().find((i) => i.field === field)?.message ?? "";
  }

  protected setField<K extends keyof NewForm>(key: K, value: NewForm[K]): void {
    this.form.update((f) => ({ ...f, [key]: value }));
    // Le champ corrigé perd son erreur ; les autres restent jusqu'au prochain essai.
    this.issues.update((list) => list.filter((i) => i.field !== key));
  }

  protected setScoop(scoopId: string): void {
    this.form.update((f) => ({ ...f, scoopId, orgId: "" }));
  }

  /** Choisir l'organisation propose son village quand il n'est pas encore saisi. */
  protected setOrg(orgId: string): void {
    const org = this.store.state().orgs.find((o) => o.id === orgId);
    this.form.update((f) => ({
      ...f,
      orgId,
      village: f.village.trim() ? f.village : (org?.village ?? ""),
    }));
    this.issues.update((list) =>
      list.filter((i) => i.field !== "orgId" && (i.field !== "village" || !org?.village)),
    );
  }

  /** Photo du producteur : gardée dans le brouillon, reportée sur sa fiche à l'approbation du dossier. */
  protected readonly photo = signal<string | null>(null);

  // ───── Assistant en trois étapes : identité, profil et exploitation, pièces ─────
  protected readonly step = signal(1);
  protected readonly profile = signal<ProfileForm>(emptyProfile());
  protected readonly profileIssues = signal<Record<string, string>>({});

  protected readonly stepList = computed(() => [
    { n: 1, label: this.t()("dossiers.new.step.identity") },
    { n: 2, label: this.t()("dossiers.new.step.profile") },
    { n: 3, label: this.t()("dossiers.new.step.pieces") },
  ]);

  protected readonly opStatusOptions = computed<SelectOption[]>(() => [
    { value: "", label: this.t()("dossiers.new.notFilled") },
    ...OP_STATUS.map(([value, key]) => ({
      value,
      label: this.t()(`dossiers.new.opStatus.${key}` as MessageKey),
    })),
  ]);
  protected readonly educationOptions = computed<SelectOption[]>(() => [
    { value: "", label: this.t()("dossiers.new.notFilled") },
    ...EDUCATION.map(([value, key]) => ({
      value,
      label: this.t()(`dossiers.new.education.${key}` as MessageKey),
    })),
  ]);
  protected readonly situationFlags = computed(() =>
    (["womanHead", "handicap", "rotatingFund", "consent"] as ProfileFlag[]).map((key) => ({
      key,
      label: this.t()(`dossiers.new.profile.flag.${key}` as MessageKey),
      hint: this.t()(`dossiers.new.profile.flag.${key}Hint` as MessageKey),
    })),
  );

  protected setProfile<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]): void {
    this.profile.update((p) => ({ ...p, [key]: value }));
    this.profileIssues.update(({ [key]: _gone, ...rest }) => rest);
  }

  /** Re-cliquer la réponse choisie la retire : « non renseigné » reste possible. */
  protected toggleSmartphone(value: boolean): void {
    this.setProfile("smartphone", this.profile().smartphone === value ? null : value);
  }

  protected profileError(field: string): string {
    return this.profileIssues()[field] ?? "";
  }

  /** Contrôle l'étape 2 (nombres et surfaces) : retourne les erreurs par champ. */
  private checkProfile(): Record<string, string> {
    const t = this.t();
    const p = this.profile();
    const found: Record<string, string> = {};
    for (const [field, text] of [
      ["seniority", p.seniority],
      ["plotCount", p.plotCount],
    ] as const) {
      const value = parseNumber(text);
      if (value !== null && (!Number.isInteger(value) || value < 0))
        found[field] = t("dossiers.new.profile.err.integer");
    }
    const total = parseNumber(p.totalArea);
    const cultivated = parseNumber(p.cultivatedArea);
    if (total !== null && (!Number.isFinite(total) || total < 0))
      found["totalArea"] = t("dossiers.new.profile.err.area");
    if (cultivated !== null && (!Number.isFinite(cultivated) || cultivated < 0))
      found["cultivatedArea"] = t("dossiers.new.profile.err.area");
    if (
      !found["totalArea"] &&
      !found["cultivatedArea"] &&
      total !== null &&
      cultivated !== null &&
      cultivated > total
    )
      found["cultivatedArea"] = t("dossiers.new.profile.err.cultivated");
    return found;
  }

  /** Profil envoyé avec le dossier : seulement ce qui a été renseigné (une case cochée vaut « oui »). */
  private buildProfile(): DossierProfile | undefined {
    const p = this.profile();
    const seniority = parseNumber(p.seniority);
    const plotCount = parseNumber(p.plotCount);
    const totalArea = parseNumber(p.totalArea);
    const cultivatedArea = parseNumber(p.cultivatedArea);
    const profile: DossierProfile = {
      ...(p.opStatus && { opStatus: p.opStatus }),
      ...(p.education && { education: p.education }),
      ...(seniority !== null && Number.isFinite(seniority) && { seniorityYears: seniority }),
      ...(p.smartphone !== null && { smartphone: p.smartphone }),
      ...(p.womanHead && { womanHead: true }),
      ...(p.handicap && { handicap: true }),
      ...(p.rotatingFund && { rotatingFund: true }),
      ...(p.consent && { consent: true }),
      ...(plotCount !== null && Number.isFinite(plotCount) && { plotCount }),
      ...(totalArea !== null && Number.isFinite(totalArea) && { totalAreaHa: totalArea }),
      ...(cultivatedArea !== null &&
        Number.isFinite(cultivatedArea) && { cultivatedAreaHa: cultivatedArea }),
    };
    return Object.keys(profile).length ? profile : undefined;
  }

  /** Revenir en arrière est toujours possible ; avancer passe par « Suivant » (contrôles de l'étape). */
  protected goStep(n: number): void {
    if (n < this.step()) this.step.set(n);
  }

  protected next(): void {
    if (this.step() === 1) {
      const found = validateDraft(this.draft(), 1).filter((i) =>
        STEP_ONE_FIELDS.includes(i.field),
      );
      this.issues.set(found);
      if (found.length) {
        this.snackbar.error(this.t()("dossiers.detail.edit.fixFields"));
        return;
      }
    } else if (this.step() === 2) {
      const found = this.checkProfile();
      this.profileIssues.set(found);
      if (Object.keys(found).length) {
        this.snackbar.error(this.t()("dossiers.detail.edit.fixFields"));
        return;
      }
    }
    this.step.update((n) => Math.min(3, n + 1));
  }

  protected readonly recapName = computed(() => {
    const f = this.form();
    return `${f.firstName.trim()} ${f.lastName.trim()}`.trim() || "—";
  });

  protected readonly recapRows = computed(() => {
    const t = this.t();
    const f = this.form();
    const org = this.store.state().orgs.find((o) => o.id === f.orgId);
    const answers = Object.keys(this.buildProfile() ?? {}).length;
    return [
      {
        label: t("dossiers.new.recap.who"),
        value: [t(f.sex === "F" ? "dossiers.new.female" : "dossiers.new.male"), f.age.trim()]
          .filter(Boolean)
          .join(" · "),
      },
      { label: t("dossiers.new.recap.contact"), value: f.phone.trim() || "—" },
      { label: t("dossiers.new.recap.org"), value: org?.name ?? "—" },
      { label: t("dossiers.new.recap.village"), value: f.village.trim() || "—" },
      {
        label: t("dossiers.new.recap.profile"),
        value: answers
          ? t("dossiers.new.recap.profileCount", { count: answers })
          : t("dossiers.new.recap.profileNone"),
      },
      { label: t("dossiers.new.recap.pieces"), value: String(this.files().length) },
    ];
  });

  protected openNew(): void {
    this.step.set(1);
    this.profile.set(emptyProfile());
    this.profileIssues.set({});
    this.photo.set(null);
    this.form.set(emptyForm(this.createScoops()[0]?.id ?? ""));
    this.issues.set([]);
    this.files.set([]);
    this.newOpen.set(true);
  }

  /** Une case de dépôt par type de pièce (CNI, photo, justificatif, autre). */
  protected readonly fileSlots = computed<FileSlot[]>(() => {
    const t = this.t();
    const icon: Record<DossierDocumentKind, IconName> = {
      cni: "badge",
      photo: "account_circle",
      terrain: "photo_library",
      justificatif: "description",
      autre: "folder_open",
    };
    return DOCUMENT_KINDS.map((k) => ({
      id: k,
      label: t(this.kindKey(k)),
      hint: t(`dossiers.new.kindHint.${k}` as MessageKey),
      icon: icon[k],
      sensitive: k === "cni",
    }));
  });

  protected readonly slotFiles = computed<SlotFile[]>(() =>
    this.files().map((f) => ({ key: f.key, name: f.name, sizeKb: f.sizeKb, slot: f.kind })),
  );

  protected addFiles(kind: string, list: File[]): void {
    for (const file of list) {
      const sizeKb = Math.ceil(file.size / 1024);
      if (sizeKb > MAX_FILE_KB) {
        this.snackbar.error(this.t()("dossiers.new.tooBig", { name: file.name, mb: this.maxMb }));
        continue;
      }
      this.files.update((f) => [
        ...f,
        {
          key: `${Date.now()}-${f.length}-${file.name}`,
          name: file.name,
          sizeKb,
          mime: file.type || "application/octet-stream",
          kind: kind as DossierDocumentKind,
        },
      ]);
    }
    this.issues.update((issues) => issues.filter((i) => i.field !== "pièces"));
  }

  protected removeFile(key: string): void {
    this.files.update((f) => f.filter((x) => x.key !== key));
  }

  /** Un brouillon demande au moins le prénom, le nom et la SCOOP. */
  protected canDraft(): boolean {
    const f = this.form();
    return !!(f.firstName.trim() && f.lastName.trim() && f.scoopId);
  }

  private draft(): DossierDraft {
    const f = this.form();
    const age = f.age.trim() === "" ? null : Number(f.age);
    return {
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim(),
      sex: f.sex,
      age: Number.isFinite(age) ? age : null,
      birthDate: f.birthDate || null,
      phone: f.phone.trim(),
      cni: f.cni.replace(/\s/g, ""),
      village: f.village.trim(),
      orgId: f.orgId,
      createMember: f.createMember,
      ...(this.buildProfile() && { profile: this.buildProfile()! }),
      ...(this.photo() && { photoUrl: this.photo()! }),
    };
  }

  /**
   * Crée le dossier, joint les pièces, puis le soumet si demandé.
   * Soumettre applique d'abord les contrôles du store (`validateDraft`) : erreurs affichées champ par champ.
   */
  protected async submitNew(submit: boolean): Promise<void> {
    const draft = this.draft();
    if (submit) {
      const found = validateDraft(draft, this.files().length);
      if (found.length) {
        this.issues.set(found);
        this.snackbar.error(this.t()("dossiers.detail.edit.fixFields"));
        return;
      }
    } else if (!this.canDraft()) {
      this.issues.set(
        validateDraft(draft, 1).filter((i) => i.field === "firstName" || i.field === "lastName"),
      );
      return;
    }
    const badFormat = draftFormatIssues(draft);
    if (badFormat.length) {
      this.issues.set(badFormat);
      this.snackbar.error(this.t()("dossiers.detail.edit.fixFields"));
      return;
    }
    const res = await this.flow.createDossier(this.form().scoopId, draft);
    if (!res.ok) {
      this.snackbar.error(this.locale.tNow(res.error as MessageKey));
      return;
    }
    for (const f of this.files()) {
      const added = await this.flow.addDocument(res.id, {
        kind: f.kind,
        name: f.name,
        sizeKb: f.sizeKb,
        mime: f.mime,
      });
      if (!added.ok) this.snackbar.error(this.locale.tNow(added.error as MessageKey));
    }
    let message = this.t()("dossiers.new.done");
    if (submit) {
      const sent = await this.flow.submitDossier(res.id);
      message = sent.ok
        ? sent.possibleDuplicateOf
          ? `${this.t()("dossiers.detail.edit.submitted")} · ${this.t()("dossiers.detail.edit.duplicateFlagged")}`
          : this.t()("dossiers.detail.edit.submitted")
        : this.locale.tNow(sent.error as MessageKey);
    }
    this.newOpen.set(false);
    this.snackbar.success(message);
    void this.router.navigate(["/dashboard/dossiers", res.id]);
  }
}
