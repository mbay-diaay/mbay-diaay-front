import { Component, computed, inject, input, signal, effect } from "@angular/core";

import { getStatsDetail, type StatsBlockDto, type StatsDetailDto } from "@/lib/api/agronomy";
import { nf } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { LocaleService } from "@shared/locale.service";
import { IconComponent, V2_PAGE_STYLES } from "@shared/ui";

/**
 * Statistiques détaillées des plans : les campagnes officielles (coopérative) et les campagnes personnelles des
 * producteurs sont lues côte à côte, jamais additionnées.
 */
@Component({
  selector: "app-plan-stats-detail",
  imports: [IconComponent],
  styles: [
    V2_PAGE_STYLES,
    `
      .cols { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); }
      .panel { overflow: hidden; padding: 0; }
      .top { padding: 18px 22px; display: flex; align-items: center; gap: 12px; }
      .top.official { background: var(--v2-foret); color: var(--v2-creme); }
      .top.personal { background: var(--v2-citron); color: var(--v2-foret); }
      .top h3 { margin: 0; font-size: 16px; font-weight: 800; letter-spacing: -0.01em; }
      .top p { margin: 2px 0 0; font-size: 12px; opacity: 0.8; }
      .dot { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; flex: none; background: rgba(255, 255, 255, 0.16); }
      .personal .dot { background: rgba(15, 61, 42, 0.12); }
      .body { padding: 20px 22px 22px; }
      .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
      .kpi { background: var(--v2-sauge); border-radius: 16px; padding: 14px 14px 12px; }
      .kpi b { display: block; font-size: 24px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.1; color: var(--v2-foret); }
      .kpi span { display: block; margin-top: 4px; color: var(--v2-gris-texte); font-size: 12px; }
      .crops-title { margin: 22px 0 10px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--v2-gris-texte); }
      .crop { padding: 10px 0; border-top: 1px solid var(--v2-separateur); }
      .crop-line { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
      .crop-name { font-weight: 700; color: var(--v2-encre); }
      .crop-fig { font-size: 13px; color: var(--v2-gris-texte); text-align: right; }
      .crop-fig b { color: var(--v2-encre); font-weight: 700; }
      .bar { height: 6px; border-radius: 99px; background: var(--v2-lin); margin-top: 8px; overflow: hidden; }
      .bar i { display: block; height: 100%; border-radius: 99px; background: var(--v2-foret-clair); }
      .personal-bar i { background: var(--v2-citron-presse); }
      .empty { margin: 18px 0 0; padding: 18px; border-radius: 16px; background: var(--v2-creme); color: var(--v2-gris-texte); font-size: 13px; text-align: center; }
    `,
  ],
  template: `
    @if (data(); as detail) {
      <div class="cols">
        @for (block of blocks(detail); track block.key) {
          <section class="card panel">
            <div class="top" [class.official]="block.key === 'cooperative'" [class.personal]="block.key === 'personnelle'">
              <span class="dot"><ui-icon [name]="block.key === 'cooperative' ? 'apartment' : 'person'" [size]="20" /></span>
              <div>
                <h3>{{ t()(block.title) }}</h3>
                <p>{{ t()(block.hint) }}</p>
              </div>
            </div>
            @if (block.data; as stats) {
              <div class="body">
                <div class="kpis">
                  <div class="kpi"><b>{{ nf.format(stats.areaHa) }}</b><span>{{ t()("plans.stats.area") }}</span></div>
                  <div class="kpi"><b>{{ nf.format(stats.expectedKg) }}</b><span>{{ t()("plans.stats.expected") }}</span></div>
                  <div class="kpi"><b>{{ stats.producers }}</b><span>{{ t()("plans.stats.producers") }}</span></div>
                </div>
                @if (stats.byCrop.length) {
                  <p class="crops-title">{{ t()("plans.stats.crop") }}</p>
                  @for (crop of stats.byCrop; track crop.crop) {
                    <div class="crop">
                      <div class="crop-line">
                        <span class="crop-name">{{ crop.crop }}</span>
                        <span class="crop-fig"><b>{{ nf.format(crop.areaHa) }} ha</b> · {{ nf.format(crop.expectedKg) }} kg · {{ crop.producers }} prod.</span>
                      </div>
                      <div class="bar" [class.personal-bar]="block.key === 'personnelle'"><i [style.width.%]="share(crop.areaHa, stats.areaHa)"></i></div>
                    </div>
                  }
                } @else {
                  <p class="empty">{{ t()("plans.stats.empty") }}</p>
                }
              </div>
            }
          </section>
        }
      </div>
    }
  `,
})
export class PlanStatsDetailComponent {
  private readonly locale = inject(LocaleService);
  protected readonly t = this.locale.t;
  protected readonly nf = nf;

  /** Coopérative et campagne choisies dans l'écran ; vides : tout ce que la personne a le droit de voir. */
  readonly scoopId = input("");
  readonly campaign = input("");
  readonly refresh = input(0);

  protected readonly data = signal<StatsDetailDto | null>(null);

  constructor() {
    effect(() => {
      const scoopId = this.scoopId();
      const campaign = this.campaign();
      this.refresh();
      void getStatsDetail({ scoopId, campaign })
        .then((detail) => this.data.set(detail))
        .catch(() => this.data.set(null));
    });
  }

  /** Part des hectares de la culture, pour la barre (au moins un filet visible). */
  protected share(areaHa: number, totalHa: number): number {
    return totalHa > 0 ? Math.max(3, Math.round((areaHa / totalHa) * 100)) : 0;
  }

  protected blocks(detail: StatsDetailDto): { key: string; title: MessageKey; hint: MessageKey; data: StatsBlockDto | null }[] {
    return [
      { key: "cooperative", title: "plans.stats.official", hint: "plans.stats.officialHint", data: detail.cooperative },
      { key: "personnelle", title: "plans.stats.personal", hint: "plans.stats.personalHint", data: detail.personnelle },
    ];
  }
}
