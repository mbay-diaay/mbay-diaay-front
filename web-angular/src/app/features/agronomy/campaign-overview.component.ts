import { Component, computed, effect, inject, input, signal, ElementRef, afterRenderEffect, viewChild } from "@angular/core";
import { RouterLink } from "@angular/router";

import { listCampaignOverview, type CampaignOverviewDto, type CampaignStatusDto } from "@/lib/api/agronomy";
import type { PageMeta } from "@/lib/api/pagination";
import { fmtDate, nf } from "@/lib/format";
import { LocaleService } from "@shared/locale.service";
import { createServerPager } from "@shared/pager";
import { IconComponent, PaginationComponent, TONE, UiEmptyStateComponent, V2_PAGE_STYLES } from "@shared/ui";

import { cropDrawing } from "./crop-drawing";
import { injectOwners } from "./owners";

/**
 * Où en est chaque coopérative : une carte par coopérative et campagne (la sienne ou celle de la zone qu'elle suit),
 * avec l'avancement, les cultures, les producteurs, les plans, les surfaces et les récoltes. Le CRADESC y voit tout le
 * réseau, une coopérative la sienne (périmètre appliqué par le serveur).
 */
@Component({
  selector: "app-campaign-overview",
  imports: [RouterLink, IconComponent, PaginationComponent, UiEmptyStateComponent],
  host: { class: "block" },
  styles: [
    V2_PAGE_STYLES,
    `
      .grid-cards {
        display: grid;
        gap: 16px;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr));
      }
      .slider {
        display: flex;
        gap: 16px;
        overflow-x: auto;
        padding: 4px 2px 8px;
        scroll-snap-type: x mandatory;
        scroll-padding-inline: 2px;
        scrollbar-width: none;
      }
      .slider::-webkit-scrollbar {
        display: none;
      }
      .slider .campaign {
        flex: 0 0 min(86%, 320px);
        scroll-snap-align: start;
      }
      .arrow {
        display: grid;
        place-items: center;
        width: 42px;
        height: 42px;
        border-radius: 999px;
        border: 1px solid var(--v2-bord-carte);
        background: var(--v2-blanc);
        color: var(--v2-foret);
      }
      .arrow:disabled {
        opacity: 0.4;
      }
      .campaign {
        display: flex;
        flex-direction: column;
        overflow: hidden;
        transition:
          transform 0.2s ease,
          box-shadow 0.2s ease;
      }
      .campaign:hover {
        transform: translateY(-2px);
        box-shadow: var(--v2-ombre-flottant);
      }
      .top {
        position: relative;
        overflow: hidden;
        padding: 20px;
        background: var(--v2-sauge);
        color: var(--v2-foret);
      }
      .top.own {
        background: var(--v2-foret);
        color: var(--v2-blanc);
      }
      .watermark {
        pointer-events: none;
        position: absolute;
        right: -14px;
        bottom: -22px;
        font-size: 92px;
        line-height: 1;
        opacity: 0.18;
        transform: rotate(-12deg);
      }
      .scope {
        display: inline-flex;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 12px;
        font-weight: 700;
        background: var(--v2-blanc);
        color: var(--v2-foret);
      }
      .own .scope {
        background: var(--v2-citron);
      }
      .track {
        height: 8px;
        overflow: hidden;
        border-radius: 999px;
        background: color-mix(in oklab, currentColor 16%, transparent);
      }
      .track span {
        display: block;
        height: 100%;
        border-radius: 999px;
        background: var(--v2-foret);
      }
      .own .track span {
        background: var(--v2-citron);
      }
      .figures {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
      }
      .figure {
        border-radius: 16px;
        background: var(--v2-creme);
        padding: 12px;
      }
      .figure strong {
        display: block;
        font-size: 22px;
        font-weight: 800;
        line-height: 1.1;
        color: var(--v2-encre);
        font-variant-numeric: tabular-nums;
      }
      .figure span {
        font-size: 12px;
        font-weight: 600;
        color: var(--v2-gris-texte);
      }
      .chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border-radius: 999px;
        border: 1px solid var(--v2-bord-carte);
        background: var(--v2-blanc);
        padding: 5px 11px;
        font-size: 13px;
        font-weight: 700;
        color: var(--v2-encre);
      }
      .harvest {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        margin-top: auto;
        border-top: 1px solid var(--v2-separateur);
        padding: 14px 20px;
        font-size: 13px;
        font-weight: 600;
        color: var(--v2-gris-texte);
      }
      .harvest b {
        color: var(--v2-encre);
      }
    `,
  ],
  template: `
    <section aria-labelledby="campaign-overview-title">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="campaign-overview-title" class="text-[22px] font-extrabold tracking-[-0.02em]">
            {{ t()(running() ? "agro.overview.running" : owners.network() ? "agro.overview.title" : "agro.overview.mine") }}
          </h2>
          <p class="sub">
            @if (running() && !loading()) {
              {{ t()("agro.overview.count", { campaigns: nf.format(total()), cooperatives: nf.format(activeScoops().length) }) }}
            } @else {
              {{ t()("agro.overview.hint") }}
            }
          </p>
        </div>
        @if (running()) {
          <div class="flex items-center gap-2">
            @if (canGoBack() || canGoForward()) {
              <button type="button" class="arrow" [disabled]="!canGoBack()" [attr.aria-label]="t()('agro.overview.previous')" (click)="slide(-1)">
                <ui-icon name="chevron_left" [size]="22" />
              </button>
              <button type="button" class="arrow" [disabled]="!canGoForward()" [attr.aria-label]="t()('agro.overview.next')" (click)="slide(1)">
                <ui-icon name="chevron_right" [size]="22" />
              </button>
            }
            <a class="btn btn-ghost" routerLink="/dashboard/campagnes">{{ t()("agro.overview.all") }} <ui-icon name="arrow_forward" [size]="18" /></a>
          </div>
        }
      </div>

      @if (rows().length) {
        <div #track class="mt-4" [class.slider]="running()" [class.grid-cards]="!running()" (scroll)="onScroll()">
          @for (row of rows(); track row.id) {
            <article class="card campaign">
              <div class="top" [class.own]="row.ownCampaign">
                <span class="watermark" aria-hidden="true">{{ drawing(row.crops[0] ?? "") }}</span>
                <div class="relative">
                  <div class="flex items-start justify-between gap-3">
                    <h3 class="text-[19px] font-extrabold leading-tight break-words">{{ owners.label(row.scoopId) }}</h3>
                    @if (!running()) {
                      <span class="badge shrink-0" [style]="tone(row.status)">{{ row.status }}</span>
                    }
                  </div>
                  <p class="mt-1 text-[15px] font-bold">{{ row.campaign }}</p>
                  <span class="scope mt-2">{{ t()(row.ownCampaign ? "agro.overview.own" : "agro.owner.zone") }}</span>
                  @if (!repeats(row)) {
                    <div class="track mt-4" role="progressbar" [attr.aria-valuenow]="elapsed(row)" aria-valuemin="0" aria-valuemax="100">
                      <span [style.width.%]="elapsed(row)"></span>
                    </div>
                    <div class="mt-2 flex justify-between gap-3 text-[12px] font-bold">
                      <span>{{ t()("agro.overview.elapsed", { pct: elapsed(row) }) }}</span>
                      <span>{{ fmtDate(row.startDate) }} → {{ fmtDate(row.endDate) }}</span>
                    </div>
                  }
                </div>
              </div>

              <div class="px-5 py-4">
                <div class="figures">
                  <div class="figure">
                    <strong>{{ nf.format(row.producers) }}</strong>
                    <span>{{ t()("agro.prod.producers") }}</span>
                  </div>
                  <div class="figure">
                    <strong>{{ nf.format(row.validatedPlans) }}/{{ nf.format(row.plans) }}</strong>
                    <span>{{ t()("agro.overview.validatedPlans") }}</span>
                  </div>
                  <div class="figure">
                    <strong>{{ nf.format(row.areaHa) }}</strong>
                    <span>{{ t()("agro.overview.hectares") }}</span>
                  </div>
                </div>
                <div class="mt-3 flex flex-wrap gap-2">
                  @for (crop of row.crops; track crop) {
                    <span class="chip"><span aria-hidden="true">{{ drawing(crop) }}</span>{{ crop }}</span>
                  } @empty {
                    <span class="sub">{{ t()("agro.overview.noCrop") }}</span>
                  }
                </div>
              </div>

              <div class="harvest">
                <span>{{ t()("agro.prod.expected") }} <b>{{ row.expectedKg ? nf.format(row.expectedKg) : "—" }}</b></span>
                <span>{{ t()("agro.prod.harvested") }} <b>{{ row.harvestedKg ? nf.format(row.harvestedKg) : "—" }}</b></span>
              </div>
            </article>
          }
        </div>
      } @else if (!loading()) {
        <div class="card mt-4">
          <ui-empty-state icon="calendar_month" [title]="t()('agro.overview.empty')" [description]="t()('agro.overview.emptyHint')" />
        </div>
      }

      @if (!running()) {
        <ui-pagination class="mt-3 block" [pager]="pager" />
      }
    </section>
  `,
})
export class CampaignOverviewComponent {
  protected readonly t = inject(LocaleService).t;
  protected readonly owners = injectOwners();
  protected readonly nf = nf;
  protected readonly fmtDate = fmtDate;

  /** Tableau de bord : seulement les campagnes en cours, avec les coopératives qui n'en ont pas. */
  readonly running = input(false);
  /** Campagne déjà présentée en grand au-dessus : ses cartes ne répètent ni ses dates ni son avancement. */
  readonly featured = input<{ name: string; scoopId: string } | null>(null);
  readonly scoopId = input("");
  /** Change pour demander une relecture après une écriture. */
  readonly reload = input(0);

  protected readonly rows = signal<CampaignOverviewDto[]>([]);
  protected readonly loading = signal(true);
  private readonly meta = signal<PageMeta>({ total: 0, page: 1, limit: 12, pages: 1 });
  private readonly page = signal(1);
  private readonly limit = signal(12);
  protected readonly pager = createServerPager({ items: this.rows, meta: this.meta, page: this.page, limit: this.limit });
  protected readonly activeScoops = signal<string[]>([]);
  protected readonly total = computed(() => this.meta().total);
  private readonly track = viewChild<ElementRef<HTMLElement>>("track");
  protected readonly canGoBack = signal(false);
  protected readonly canGoForward = signal(false);
  private loadingMore = false;
  private readonly query = computed(() => ({
    page: this.page(),
    limit: this.limit(),
    status: this.running() ? "en cours" : undefined,
    scoopId: this.scoopId() || undefined,
    reload: this.reload(),
  }));

  constructor() {
    effect(() => {
      const { reload: _reload, ...query } = this.query();
      void this.load(query);
    });
    // Les flèches suivent la largeur disponible (fenêtre redimensionnée, menu replié) et le nombre de cartes.
    afterRenderEffect((onCleanup) => {
      this.rows();
      const element = this.track()?.nativeElement;
      if (!element) return;
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
  }

  protected slide(direction: -1 | 1): void {
    const element = this.track()?.nativeElement;
    const card = element?.firstElementChild as HTMLElement | null;
    if (element && card) element.scrollBy({ left: direction * (card.offsetWidth + 16), behavior: "smooth" });
  }

  protected onScroll(): void {
    this.measure();
    const element = this.track()?.nativeElement;
    // Fin de rangée en vue : le lot suivant est demandé au serveur.
    if (this.running() && element && element.scrollWidth - element.scrollLeft - element.clientWidth < 400) void this.loadMore();
  }

  private measure(): void {
    const element = this.track()?.nativeElement;
    this.canGoBack.set(!!element && element.scrollLeft > 4);
    this.canGoForward.set(!!element && element.scrollWidth - element.scrollLeft - element.clientWidth > 4);
  }

  private async loadMore(): Promise<void> {
    const { page, pages } = this.meta();
    if (this.loadingMore || page >= pages) return;
    this.loadingMore = true;
    try {
      const { reload: _reload, ...query } = this.query();
      const response = await listCampaignOverview({ ...query, page: page + 1 });
      this.rows.update((rows) => [...rows, ...response.items]);
      this.meta.set({ total: response.total, page: response.page, limit: response.limit, pages: response.pages });
    } catch {
      // Les cartes déjà affichées restent ; le prochain glissement redemande le lot.
    } finally {
      this.loadingMore = false;
    }
  }

  protected repeats(row: CampaignOverviewDto): boolean {
    const featured = this.featured();
    return !!featured && row.campaign === featured.name && (row.ownCampaign ? row.scoopId : "") === featured.scoopId;
  }

  private async load(query: { page: number; limit: number; status?: string; scoopId?: string }) {
    this.loading.set(true);
    try {
      const response = await listCampaignOverview(query);
      this.meta.set({ total: response.total, page: response.page, limit: response.limit, pages: response.pages });
      this.rows.set(response.items);
      this.activeScoops.set(response.scoopIds);
    } catch {
      this.rows.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  protected elapsed(row: CampaignOverviewDto): number {
    const start = Date.parse(row.startDate);
    const length = Math.max(1, Date.parse(row.endDate) - start);
    return Math.round(Math.min(1, Math.max(0, (Date.now() - start) / length)) * 100);
  }

  protected readonly drawing = cropDrawing;

  protected tone(status: CampaignStatusDto): string {
    const tone = status === "en cours" ? TONE.succes : status === "planifiée" ? TONE.info : TONE.neutre;
    return `background:${tone.bg};color:${tone.fg}`;
  }
}
