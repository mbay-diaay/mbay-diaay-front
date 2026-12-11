import "@shared/ui/charte-v2-fonts";

import { Component, computed, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";

import { MOBILE_API_BASE, MOBILE_API_BODIES, MOBILE_API_ROUTES, type MobileApiWho } from "@/lib/mobile-api";
import type { MessageKey } from "@/lib/i18n";
import { LocaleService } from "@shared/locale.service";
import { BrandLogoComponent, IconComponent, TONE, V2_PAGE_STYLES } from "@shared/ui";

type Filter = "all" | MobileApiWho;
const FILTERS: Filter[] = ["all", "both", "tech", "prod"];
const METHOD_TONE = { GET: TONE.info, POST: TONE.succes, PUT: TONE.attente, PATCH: TONE.attente, DELETE: TONE.erreur } as const;

/**
 * Référence de l'application mobile, page publique (`/application-mobile`, sans connexion ni menu) : ce que font le
 * technicien et le producteur, et la route de l'API derrière chaque action. Les données sont dans `lib/mobile-api.ts`, les textes dans les messages.
 */
@Component({
  selector: "app-application-mobile-page",
  imports: [BrandLogoComponent, IconComponent, RouterLink],
  host: { class: "charte-v2 block" },
  styles: [
    V2_PAGE_STYLES,
    `
      :host {
        display: block;
        min-height: 100vh;
        background: var(--v2-creme);
        color: var(--v2-encre);
        font-family: var(--v2-font);
      }
    `,
  ],
  template: `
    <div class="mx-auto max-w-[1100px] px-5 pb-12 pt-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <ui-brand-logo variant="color" [size]="44" />
        <a routerLink="/login" class="btn btn-ghost" style="height: 40px; padding: 0 16px; font-size: 14px">{{ t()("mobileApi.toLogin") }}</a>
      </div>
      <header class="rise mt-8">
        <p class="mono" style="color: var(--v2-gris-texte)">{{ t()("mobileApi.eyebrow") }}</p>
        <h1 class="mt-2 max-w-3xl text-[30px] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[38px]">{{ t()("mobileApi.title") }}</h1>
        <p class="mt-2 max-w-3xl text-[16px] font-medium" style="color: var(--v2-gris-texte)">{{ t()("mobileApi.description") }}</p>
        <p class="mt-4 inline-flex max-w-full flex-wrap items-center gap-2 rounded-[12px] px-3 py-2 text-[14px] font-semibold" style="background: var(--v2-sauge); color: var(--v2-foret)">
          <span>{{ t()("mobileApi.base") }}</span><code class="break-all">{{ base }}</code>
        </p>
      </header>

      @for (lane of lanes; track lane.id) {
        <section class="mt-10" [attr.aria-labelledby]="'lane-' + lane.id">
          <h2 [id]="'lane-' + lane.id" class="text-[24px] font-extrabold tracking-[-0.02em]">{{ t()(lane.title) }}</h2>
          <p class="sub mt-1 max-w-3xl">{{ t()(lane.lead) }}</p>
          <ol class="mt-4 grid gap-3 md:grid-cols-3">
            @for (step of lane.steps; track step; let index = $index) {
              <li class="card flex gap-3 p-4" [style.background]="index === 2 ? 'var(--v2-citron)' : ''">
                <span class="grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-extrabold" style="background: var(--v2-foret); color: var(--v2-creme)">{{ index + 1 }}</span>
                <span class="text-[15px] font-semibold" [style.color]="index === 2 ? 'var(--v2-foret)' : ''">{{ t()(step) }}</span>
              </li>
            }
          </ol>
          <div class="mt-4 grid gap-4 md:grid-cols-2">
            @for (card of lane.cards; track card.title) {
              <article class="card p-5">
                <h3 class="text-[17px] font-extrabold">{{ t()(card.title) }}</h3>
                <ul class="mt-2 grid gap-1.5 pl-5 text-[15px]" style="list-style: disc">
                  @for (line of card.lines; track line) { <li>{{ t()(line) }}</li> }
                </ul>
              </article>
            }
          </div>
          @if (lane.note) {
            <p class="mt-4 rounded-[14px] p-4 text-[15px] font-semibold" style="background: var(--v2-attente-bg); color: var(--v2-attente-fg)">{{ t()(lane.note) }}</p>
          }
        </section>
      }

      <section class="mt-12" aria-labelledby="routes-title">
        <h2 id="routes-title" class="text-[24px] font-extrabold tracking-[-0.02em]">{{ t()("mobileApi.routes.title") }}</h2>
        <p class="sub mt-1 max-w-3xl">{{ t()("mobileApi.routes.lead") }}</p>
        <div class="toolbar card mt-4">
          <label class="search">
            <ui-icon name="search" [size]="20" />
            <input type="search" [placeholder]="t()('mobileApi.routes.search')" [attr.aria-label]="t()('mobileApi.routes.search')" [value]="query()" (input)="query.set($any($event.target).value)" />
          </label>
          <div class="seg" role="radiogroup" [attr.aria-label]="t()('mobileApi.col.who')">
            @for (option of filters; track option) {
              <button type="button" role="radio" [attr.aria-checked]="filter() === option" [class.on]="filter() === option" (click)="filter.set(option)">{{ t()(filterLabel(option)) }}</button>
            }
          </div>
        </div>
        <div class="card mt-4 overflow-x-auto">
          <table class="tbl">
            <thead>
              <tr>
                <th>{{ t()("mobileApi.col.method") }}</th><th>{{ t()("mobileApi.col.route") }}</th><th>{{ t()("mobileApi.col.who") }}</th><th>{{ t()("mobileApi.col.use") }}</th><th>{{ t()("mobileApi.col.perm") }}</th>
              </tr>
            </thead>
            <tbody>
              @for (route of shown(); track route.method + route.path) {
                <tr>
                  <td><span class="badge" [style.background]="tone(route.method).bg" [style.color]="tone(route.method).fg">{{ route.method }}</span></td>
                  <td><code class="break-all text-[13px]">{{ route.path }}</code></td>
                  <td class="whitespace-nowrap">{{ t()(whoLabel(route.who)) }}</td>
                  <td>{{ t()(route.labelKey) }}</td>
                  <td class="text-[12px]" style="color: var(--v2-gris-texte)">{{ route.perm }}</td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="sub">{{ t()("mobileApi.routes.empty") }}</td></tr>
              }
            </tbody>
          </table>
        </div>
        <p class="sub mt-2">{{ t()("mobileApi.routes.count", { shown: shown().length, total: total }) }}</p>
      </section>

      <section class="mt-12" aria-labelledby="bodies-title">
        <h2 id="bodies-title" class="text-[24px] font-extrabold tracking-[-0.02em]">{{ t()("mobileApi.bodies.title") }}</h2>
        <p class="sub mt-1 max-w-3xl">{{ t()("mobileApi.bodies.lead") }}</p>
        <div class="mt-4 grid gap-4 md:grid-cols-2">
          @for (item of bodies; track item.title; let index = $index) {
            <article class="card p-5">
              <div class="flex items-start justify-between gap-3">
                <h3 class="break-words text-[15px] font-extrabold"><code>{{ item.title }}</code></h3>
                <button type="button" class="btn btn-ghost shrink-0" style="height: 36px; padding: 0 12px; font-size: 13px" (click)="copy(index)">
                  <ui-icon name="content_copy" [size]="16" />{{ copiedIndex() === index ? t()("mobileApi.copied") : t()("mobileApi.copy") }}
                </button>
              </div>
              <p class="sub mt-1">{{ t()(item.noteKey) }}</p>
              <pre class="mt-3 overflow-x-auto rounded-[12px] p-3 text-[13px]" style="background: var(--v2-foret); color: var(--v2-creme)">{{ item.body }}</pre>
            </article>
          }
        </div>
      </section>

      <section class="mt-12" aria-labelledby="rules-title">
        <h2 id="rules-title" class="text-[24px] font-extrabold tracking-[-0.02em]">{{ t()("mobileApi.rules.title") }}</h2>
        <div class="mt-4 grid gap-4 md:grid-cols-2">
          @for (rule of rules; track rule.title) {
            <article class="card p-5">
              <h3 class="text-[17px] font-extrabold">{{ t()(rule.title) }}</h3>
              <ul class="mt-2 grid gap-1.5 pl-5 text-[15px]" style="list-style: disc">
                @for (line of rule.lines; track line) { <li>{{ t()(line) }}</li> }
              </ul>
            </article>
          }
        </div>
      </section>

      <section class="mb-8 mt-12" aria-labelledby="todo-title">
        <h2 id="todo-title" class="text-[24px] font-extrabold tracking-[-0.02em]">{{ t()("mobileApi.todo.title") }}</h2>
        <div class="mt-4 grid gap-4 md:grid-cols-2">
          @for (item of todo; track item.title) {
            <article class="card p-5">
              <h3 class="text-[17px] font-extrabold">{{ t()(item.title) }}</h3>
              <p class="mt-2 text-[15px]">{{ t()(item.text) }}</p>
            </article>
          }
        </div>
      </section>
    </div>
  `,
})
export default class ApplicationMobilePage {
  protected readonly t = inject(LocaleService).t;
  protected readonly base = MOBILE_API_BASE;
  protected readonly bodies = MOBILE_API_BODIES;
  protected readonly total = MOBILE_API_ROUTES.length;
  protected readonly filters = FILTERS;

  protected readonly query = signal("");
  protected readonly filter = signal<Filter>("all");
  protected readonly copiedIndex = signal(-1);

  protected readonly lanes: {
    id: string;
    title: MessageKey;
    lead: MessageKey;
    steps: MessageKey[];
    cards: { title: MessageKey; lines: MessageKey[] }[];
    note?: MessageKey;
  }[] = [
    {
      id: "tech",
      title: "mobileApi.tech.title",
      lead: "mobileApi.tech.lead",
      steps: ["mobileApi.tech.s1", "mobileApi.tech.s2", "mobileApi.tech.s3"],
      cards: [
        { title: "mobileApi.tech.c1.t", lines: ["mobileApi.tech.c1.1", "mobileApi.tech.c1.2", "mobileApi.tech.c1.3", "mobileApi.tech.c1.4"] },
        { title: "mobileApi.tech.c2.t", lines: ["mobileApi.tech.c2.1", "mobileApi.tech.c2.2", "mobileApi.tech.c2.3"] },
        { title: "mobileApi.tech.c3.t", lines: ["mobileApi.tech.c3.1", "mobileApi.tech.c3.2", "mobileApi.tech.c3.3"] },
        { title: "mobileApi.tech.c4.t", lines: ["mobileApi.tech.c4.1", "mobileApi.tech.c4.2"] },
        { title: "mobileApi.tech.c5.t", lines: ["mobileApi.tech.c5.1", "mobileApi.tech.c5.2", "mobileApi.tech.c5.3", "mobileApi.tech.c5.4"] },
        { title: "mobileApi.tech.c6.t", lines: ["mobileApi.tech.c6.1"] },
      ],
    },
    {
      id: "prod",
      title: "mobileApi.prod.title",
      lead: "mobileApi.prod.lead",
      steps: ["mobileApi.prod.s1", "mobileApi.prod.s2", "mobileApi.prod.s3"],
      cards: [
        { title: "mobileApi.prod.c1.t", lines: ["mobileApi.prod.c1.1", "mobileApi.prod.c1.2"] },
        { title: "mobileApi.prod.c2.t", lines: ["mobileApi.prod.c2.1", "mobileApi.prod.c2.2", "mobileApi.prod.c2.3"] },
        { title: "mobileApi.prod.c3.t", lines: ["mobileApi.prod.c3.1", "mobileApi.prod.c3.2"] },
        { title: "mobileApi.prod.c4.t", lines: ["mobileApi.prod.c4.1", "mobileApi.prod.c4.2"] },
        { title: "mobileApi.prod.c5.t", lines: ["mobileApi.prod.c5.1", "mobileApi.prod.c5.2", "mobileApi.prod.c5.3", "mobileApi.prod.c5.4"] },
        { title: "mobileApi.prod.c6.t", lines: ["mobileApi.prod.c6.1"] },
        { title: "mobileApi.prod.c7.t", lines: ["mobileApi.prod.c7.1"] },
      ],
      note: "mobileApi.prod.note",
    },
  ];
  protected readonly rules: { title: MessageKey; lines: MessageKey[] }[] = [
    { title: "mobileApi.rules.1.t", lines: ["mobileApi.rules.1.1", "mobileApi.rules.1.2"] },
    { title: "mobileApi.rules.2.t", lines: ["mobileApi.rules.2.1", "mobileApi.rules.2.2"] },
    { title: "mobileApi.rules.3.t", lines: ["mobileApi.rules.3.1", "mobileApi.rules.3.2"] },
    { title: "mobileApi.rules.4.t", lines: ["mobileApi.rules.4.1", "mobileApi.rules.4.2"] },
    { title: "mobileApi.rules.5.t", lines: ["mobileApi.rules.5.1", "mobileApi.rules.5.2"] },
  ];
  protected readonly todo: { title: MessageKey; text: MessageKey }[] = [
    { title: "mobileApi.todo.1.t", text: "mobileApi.todo.1.1" },
    { title: "mobileApi.todo.2.t", text: "mobileApi.todo.2.1" },
  ];

  protected readonly shown = computed(() => {
    const text = this.query().trim().toLowerCase();
    const filter = this.filter();
    return MOBILE_API_ROUTES.filter((route) => {
      if (filter !== "all" && route.who !== filter) return false;
      if (!text) return true;
      return `${route.method} ${route.path} ${this.t()(route.labelKey)} ${route.perm}`.toLowerCase().includes(text);
    });
  });

  protected tone(method: keyof typeof METHOD_TONE) {
    return METHOD_TONE[method];
  }
  protected filterLabel(filter: Filter): MessageKey {
    return `mobileApi.filter.${filter}` as MessageKey;
  }
  protected whoLabel(who: MobileApiWho): MessageKey {
    return `mobileApi.who.${who}` as MessageKey;
  }

  protected async copy(index: number): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.bodies[index]!.body);
      this.copiedIndex.set(index);
      setTimeout(() => this.copiedIndex.set(-1), 1500);
    } catch {
      // Presse-papiers refusé par le navigateur : rien à faire.
    }
  }
}
