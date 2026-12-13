import { NgTemplateOutlet } from "@angular/common";
import { Component, computed, effect, inject, signal } from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";

import { listCampaigns, uniqueByName, type CampaignDto } from "@/lib/api/agronomy";
import { isApiMode } from "@/lib/api/config";
import { saveBlobAsFile } from "@/lib/api/reports";
import { listOrganisations, type ApiOrganisation } from "@/lib/api/organisations";
import { fetchAllPages } from "@/lib/api/pagination";
import {
  downloadSigExport,
  getSigPlot,
  getSigStats,
  listSigCooperatives,
  loadSigViewport,
  type SigCooperativeDto,
  type SigFeature,
  type SigPlotDetailDto,
  type SigStatsDto,
} from "@/lib/api/sig";
import { nf } from "@/lib/format";
import { AppShellComponent } from "@shared/app-shell.component";
import { LocaleService } from "@shared/locale.service";
import { StoreService } from "@shared/store.service";
import { cropEmoji, SigMapComponent, type SigBasemap } from "@shared/sig-map.component";
import {
  IconComponent,
  ProducerSelectComponent,
  SelectComponent,
  SnackbarService,
  StatCardsComponent,
  TONE,
  UiEmptyComponent,
  UiEmptyStateComponent,
  UiPageHeaderComponent,
  V2_PAGE_STYLES,
  type ProducerSelection,
  type SelectOption,
  type StatCard,
} from "@shared/ui";

@Component({
  selector: "app-carte-page",
  imports: [
    NgTemplateOutlet,
    ProducerSelectComponent,
    AppShellComponent,
    UiPageHeaderComponent,
    UiEmptyComponent,
    UiEmptyStateComponent,
    StatCardsComponent,
    SelectComponent,
    IconComponent,
    RouterLink,
    SigMapComponent,
  ],
  styles: [
    V2_PAGE_STYLES,
    `
      .filters {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
        gap: 8px;
      }
      .reset {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 14px;
        font-weight: 800;
        color: var(--v2-foret);
        cursor: pointer;
      }
      .reset:hover {
        text-decoration: underline;
      }
      .layout {
        display: grid;
        gap: 16px;
        grid-template-columns: minmax(0, 1fr);
      }
      @media (min-width: 1100px) {
        .layout {
          grid-template-columns: minmax(0, 1fr) 340px;
        }
      }
      .stage {
        position: relative;
        height: 74vh;
        min-height: 480px;
        overflow: hidden;
        padding: 0;
      }
      .stage:fullscreen {
        height: 100vh;
        min-height: 0;
        width: 100vw;
        border-radius: 0;
        border: 0;
      }
      .fs-overlay {
        display: none;
      }
      .stage:fullscreen .fs-overlay {
        position: absolute;
        inset: 14px;
        z-index: 6;
        pointer-events: none;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        gap: 12px;
      }
      .stage:fullscreen .fs-top {
        position: relative;
        flex: 1;
        min-height: 0;
      }
      .stage:fullscreen .fs-bottom {
        pointer-events: auto;
        flex-shrink: 0;
        display: flex;
        align-items: stretch;
        gap: 12px;
      }
      .stage:fullscreen .fs-legend {
        flex: 0 0 220px;
        position: relative;
        min-height: 0;
        overflow: hidden;
        border-radius: 22px;
        border: 1px solid var(--v2-bord-carte);
        background: color-mix(in oklab, var(--v2-blanc) 94%, transparent);
        backdrop-filter: blur(10px);
        box-shadow: var(--v2-ombre-flottant);
      }
      .stage:fullscreen .fs-legend-inner {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        padding: 10px 14px;
      }
      .stage:fullscreen .fs-legend-title {
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--v2-ardoise);
        flex-shrink: 0;
      }
      .stage:fullscreen .fs-legend-scroll {
        margin-top: 6px;
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: grid;
        gap: 4px;
        align-content: start;
        padding-right: 4px;
      }
      .stage:fullscreen .fs-legend-item {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12.5px;
        font-weight: 600;
        color: var(--v2-encre);
      }
      .stage:fullscreen .fs-legend-item em {
        font-style: normal;
        font-size: 14px;
        width: 18px;
        text-align: center;
      }
      .stage:fullscreen .fs-legend-item small {
        margin-left: auto;
        color: var(--v2-gris-texte);
        font-weight: 700;
      }
      .stage:fullscreen .fs-dock {
        flex: 1;
        min-width: 0;
        border-radius: 22px;
        border: 1px solid var(--v2-bord-carte);
        background: color-mix(in oklab, var(--v2-blanc) 94%, transparent);
        backdrop-filter: blur(10px);
        padding: 8px;
        box-shadow: var(--v2-ombre-flottant);
      }
      @media (max-width: 900px) {
        .stage:fullscreen .fs-bottom {
          flex-direction: column;
        }
        .stage:fullscreen .fs-legend {
          flex: none;
          height: 110px;
        }
      }
      .stage:fullscreen .fiche {
        max-height: calc(100% - 148px);
      }
      .stage:fullscreen .fs-coops {
        position: absolute;
        top: 140px;
        right: 0;
        pointer-events: auto;
        width: 265px;
        max-height: calc(100% - 140px);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        padding: 0;
        border-radius: 20px;
        background: color-mix(in oklab, var(--v2-blanc) 95%, transparent);
        backdrop-filter: blur(10px);
        box-shadow: var(--v2-ombre-flottant);
      }
      @media (max-height: 520px) {
        .stage:fullscreen .fs-coops {
          display: none;
        }
      }
      .stage:fullscreen .fs-coops .side-head {
        padding: 12px 14px 10px;
      }
      .stage:fullscreen .fs-coops .side-head p {
        display: none;
      }
      .stage:fullscreen .fs-coops .item {
        grid-template-columns: 34px minmax(0, 1fr);
        gap: 10px;
        padding: 7px 10px;
      }
      .stage:fullscreen .fs-coops .bubble {
        width: 34px;
        height: 34px;
        font-size: 11px;
      }
      @media (max-width: 900px) {
        .stage:fullscreen .fs-coops {
          display: none;
        }
      }
      .side {
        display: flex;
        flex-direction: column;
        max-height: 74vh;
        min-height: 320px;
        padding: 0;
        overflow: hidden;
      }
      .side-head {
        padding: 16px 18px 12px;
        border-bottom: 1px solid var(--v2-separateur);
      }
      .side-head h2 {
        font-size: 15px;
        font-weight: 800;
        margin: 0;
      }
      .side-head p {
        margin: 2px 0 0;
        font-size: 13px;
        color: var(--v2-gris-texte);
      }
      .list {
        overflow-y: auto;
        padding: 8px;
        display: grid;
        gap: 6px;
        align-content: start;
      }
      .item {
        display: grid;
        grid-template-columns: 44px minmax(0, 1fr);
        gap: 12px;
        align-items: center;
        width: 100%;
        text-align: left;
        padding: 10px 12px;
        border: 1.5px solid transparent;
        border-radius: 16px;
        background: transparent;
        cursor: pointer;
        color: inherit;
        transition: background 0.15s ease, border-color 0.15s ease;
      }
      .item:hover {
        background: var(--v2-sauge);
      }
      .item:focus-visible {
        outline: 2px solid var(--v2-foret);
        outline-offset: 2px;
      }
      .item.on {
        background: var(--v2-sauge);
        border-color: var(--v2-foret);
      }
      .bubble {
        display: grid;
        width: 44px;
        height: 44px;
        place-items: center;
        border-radius: 999px;
        background: var(--v2-foret);
        color: #fff;
        font-size: 12px;
        font-weight: 800;
        box-shadow: 0 0 0 3px var(--v2-citron);
      }
      .name {
        font-weight: 800;
        font-size: 14px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .meta {
        font-size: 12.5px;
        color: var(--v2-gris-texte);
        font-weight: 600;
      }
      .fiche {
        position: absolute;
        z-index: 5;
        top: 14px;
        left: 14px;
        width: min(340px, calc(100% - 28px));
        max-height: calc(100% - 28px);
        overflow-y: auto;
        border-radius: 22px;
        background: color-mix(in oklab, var(--v2-blanc) 96%, transparent);
        backdrop-filter: blur(8px);
        box-shadow: 0 14px 44px color-mix(in oklab, var(--v2-encre) 30%, transparent);
      }
      .fiche-tete {
        display: grid;
        grid-template-columns: 68px minmax(0, 1fr) auto;
        gap: 14px;
        align-items: center;
        padding: 16px 16px 12px;
      }
      .portrait {
        width: 68px;
        height: 68px;
        border-radius: 999px;
        object-fit: cover;
        background: var(--v2-sauge);
        box-shadow: 0 0 0 3px var(--v2-citron);
      }
      .initiales {
        display: grid;
        width: 68px;
        height: 68px;
        place-items: center;
        border-radius: 999px;
        background: var(--v2-foret);
        color: var(--v2-citron);
        font-size: 22px;
        font-weight: 800;
        box-shadow: 0 0 0 3px var(--v2-citron);
      }
      .fiche h3 {
        margin: 0;
        font-size: 17px;
        font-weight: 800;
        line-height: 1.2;
      }
      .fiche .code {
        font-size: 12px;
        font-weight: 700;
        color: var(--v2-gris-texte);
      }
      .fermer {
        align-self: start;
        border: none;
        background: var(--v2-sauge);
        border-radius: 999px;
        width: 30px;
        height: 30px;
        display: grid;
        place-items: center;
        cursor: pointer;
        color: var(--v2-foret);
      }
      .faits {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        padding: 0 16px 12px;
      }
      .fait {
        background: var(--v2-sauge);
        border-radius: 14px;
        padding: 8px 10px;
        min-width: 0;
      }
      .fait small {
        display: block;
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--v2-ardoise);
      }
      .fait strong {
        display: block;
        font-size: 13.5px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .galerie {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding: 0 16px 14px;
        scroll-snap-type: x mandatory;
      }
      .galerie img {
        flex: none;
        width: 190px;
        height: 130px;
        object-fit: cover;
        border-radius: 14px;
        scroll-snap-align: start;
        background: var(--v2-sauge);
      }
      .sans-photo {
        margin: 0 16px 14px;
        padding: 14px;
        border-radius: 14px;
        border: 1.5px dashed var(--v2-gris-trait);
        font-size: 13px;
        font-weight: 600;
        color: var(--v2-gris-texte);
        text-align: center;
      }
      .fiche-pied {
        padding: 0 16px 16px;
      }
      .back {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-top: 8px;
        font-size: 13px;
        font-weight: 700;
        color: var(--v2-foret);
        background: none;
        border: none;
        padding: 0;
        cursor: pointer;
      }
    `,
  ],
  template: `
    <app-shell [perm]="perms" [area]="t()('nav.item.carte')">
      <ui-page-header [title]="t()('nav.item.carte')" [description]="t()('sig.carte.description')">
        <div actions class="flex flex-wrap gap-2">
          @if (apiMode && store.can("map.export")) {
            <button type="button" class="btn btn-ghost" [disabled]="!!exporting()" [title]="t()('sig.export.hint')" (click)="exportMap('geojson')">
              <ui-icon name="download" [size]="18" />{{ t()("sig.export.geojson") }}
            </button>
            <button type="button" class="btn btn-primary" [disabled]="!!exporting()" [title]="t()('sig.export.hint')" (click)="exportMap('pdf')">
              <span>{{ t()("sig.export.pdf") }}</span>
              <span class="btn-chip" aria-hidden="true"><ui-icon name="download" [size]="16" /></span>
            </button>
          }
        </div>
      </ui-page-header>
      @if (apiMode) {
        <ui-stat-cards class="rise mt-6" [stats]="cards()" />
        <!-- Recherche · précision · filtres : même présentation que la liste des producteurs. -->
        <div class="card mt-6 p-2">
          <ng-container [ngTemplateOutlet]="filtersBar" [ngTemplateOutletContext]="{ dropDir: 'down' }" />
        </div>

        <ng-template #filtersBar let-dropDir="dropDir">
          <div class="toolbar p-0">
            <label class="search">
              <ui-icon name="search" [size]="20" />
              <input
                type="search"
                placeholder="Code parcelle, village, culture…"
                aria-label="Rechercher une parcelle sur la carte"
                [value]="query()"
                (input)="query.set($any($event.target).value)"
              />
            </label>
            <div class="seg" role="radiogroup" aria-label="Précision spatiale">
              @for (btn of precisionButtons(); track btn.id) {
                <button
                  type="button"
                  role="radio"
                  [class.on]="selectedPrecision() === btn.id"
                  [attr.aria-checked]="selectedPrecision() === btn.id"
                  (click)="selectedPrecision.set(btn.id)"
                >
                  {{ btn.label }}<span class="n" [class.zero]="!btn.count">{{ nf.format(btn.count) }}</span>
                </button>
              }
            </div>
          </div>
          <div class="filters mt-2">
            <ui-select
              variant="compact"
              [drop]="dropDir"
              [label]="t()('agro.prod.campaign')"
              leadingIcon="calendar_month"
              [options]="campaignOptions()"
              [value]="selectedCampaign()"
              [highlight]="!!selectedCampaign()"
              (valueChange)="selectedCampaign.set($any($event))"
            />
            <ui-select
              variant="compact"
              [drop]="dropDir"
              [label]="t()('sig.carte.filter.org')"
              leadingIcon="apartment"
              [options]="orgOptions()"
              [value]="selectedOrgId()"
              [highlight]="!!selectedOrgId()"
              (valueChange)="selectedOrgId.set($any($event))"
            />
            <ui-select
              variant="compact"
              [drop]="dropDir"
              label="Culture"
              leadingIcon="grass"
              [options]="cropOptions()"
              [value]="selectedCrop()"
              [highlight]="!!selectedCrop()"
              (valueChange)="selectedCrop.set($any($event))"
            />
            <ui-select
              variant="compact"
              [drop]="dropDir"
              label="Superficie"
              leadingIcon="square_foot"
              [options]="areaOptions"
              [value]="selectedArea()"
              [highlight]="!!selectedArea()"
              (valueChange)="selectedArea.set($any($event))"
            />
            <ui-select
              variant="compact"
              [drop]="dropDir"
              label="Village"
              leadingIcon="location_on"
              [options]="villageOptions()"
              [value]="selectedVillage()"
              [highlight]="!!selectedVillage()"
              (valueChange)="selectedVillage.set($any($event))"
            />
            <ui-select
              variant="compact"
              [drop]="dropDir"
              label="Statut"
              leadingIcon="check_circle"
              [options]="statusOptions()"
              [value]="selectedStatus()"
              [highlight]="!!selectedStatus()"
              (valueChange)="selectedStatus.set($any($event))"
            />
            <ui-select
              variant="compact"
              [drop]="dropDir"
              label="Fond de carte"
              leadingIcon="landscape"
              [options]="baseOptions"
              [value]="basemap()"
              [highlight]="false"
              (valueChange)="basemap.set($any($event))"
            />
            <ui-select
              variant="compact"
              [drop]="dropDir"
              label="Vue"
              leadingIcon="visibility"
              [options]="viewOptions"
              [value]="view3d() ? '3d' : '2d'"
              [highlight]="!view3d()"
              (valueChange)="view3d.set($event === '3d')"
            />
            @if (dropDir === "up" && hasActiveFilters()) {
              <button type="button" class="reset" (click)="resetFilters()">
                <ui-icon name="close" [size]="16" />Réinitialiser
              </button>
            }
          </div>
        </ng-template>

        <div class="card mt-3 grid items-end gap-4 p-4 md:grid-cols-[minmax(0,1fr)_auto]">
          <ui-producer-select [label]="t()('sig.filter.producer')" [scoopId]="selectedScoopId() ?? undefined" [selected]="selectedProducer()" (selectedChange)="chooseProducer($event)" />
          <div class="flex flex-wrap items-center gap-4 pb-3" role="group" [attr.aria-label]="t()('sig.layers')">
            <span class="lbl">{{ t()("sig.layers") }}</span>
            <label class="flex items-center gap-2 text-sm font-bold"><input type="checkbox" [checked]="showZones()" (change)="showZones.set($any($event.target).checked)" />{{ t()("sig.layers.zones") }}</label>
            <label class="flex items-center gap-2 text-sm font-bold"><input type="checkbox" [checked]="showPlots()" (change)="showPlots.set($any($event.target).checked)" />{{ t()("sig.layers.plots") }}</label>
          </div>
        </div>

        <div class="mt-4 flex min-h-6 flex-wrap items-center justify-between gap-3">
          <p class="sub" aria-live="polite">
            @if (!selectedScoopId()) {
              {{ nf.format(cooperatives().length) }} coopérative(s) · cliquez sur une bulle pour s'en approcher
            } @else if (loading()) {
              Chargement des parcelles…
            } @else {
              {{ nf.format(filteredFeatures().length) }} sur {{ nf.format(viewTotal()) }} parcelle(s)
            }
          </p>
          @if (hasActiveFilters()) {
            <button type="button" class="reset" (click)="resetFilters()">
              <ui-icon name="close" [size]="16" />Réinitialiser
            </button>
          }
        </div>

        <div class="layout mt-4">
          <section #stage class="card stage">
            <app-sig-map
              [cooperatives]="mapCooperatives()"
              [features]="mapFeatures()"
              [selectedScoopId]="selectedScoopId()"
              [basemap]="basemap()"
              [view3d]="view3d()"
              [fullscreenContainer]="stage"
              (viewChanged)="bbox.set($event)"
              [selectedPlotId]="selectedPlotId()"
              (cooperativeClicked)="open($event)"
              (plotClicked)="openPlot($event)"
            />
            @if (plot(); as detail) {
              <article class="fiche" aria-label="Fiche de la parcelle">
                <div class="fiche-tete">
                  @if (detail.producer.portraitUrl) {
                    <img class="portrait" [src]="detail.producer.portraitUrl" [alt]="'Portrait de ' + detail.producer.name" loading="lazy" />
                  } @else {
                    <span class="initiales" aria-hidden="true">{{ initials(detail.producer.name) }}</span>
                  }
                  <div style="min-width: 0">
                    <h3>{{ detail.producer.name }}</h3>
                    <span class="code">{{ detail.code }}</span>
                    <span class="code" style="display: block">{{ detail.scoopName }}</span>
                  </div>
                  <button type="button" class="fermer" aria-label="Fermer la fiche" (click)="closePlot()"><ui-icon name="close" [size]="16" /></button>
                </div>
                <div class="faits">
                  <div class="fait"><small>Culture</small><strong>{{ emoji(detail.crop) }} {{ detail.crop || "—" }}</strong></div>
                  <div class="fait"><small>Surface</small><strong>{{ detail.areaHa != null ? nf.format(detail.areaHa) + " ha" : "—" }}</strong></div>
                  <div class="fait"><small>Village</small><strong>{{ detail.village || "—" }}</strong></div>
                </div>
                @if (detail.photos.length) {
                  <div class="galerie">
                    @for (photo of detail.photos; track photo.id) {
                      <img [src]="photo.url" [alt]="'Photo de la parcelle ' + detail.code" loading="lazy" />
                    }
                  </div>
                } @else {
                  <p class="sans-photo">Pas de photo pour cette parcelle.</p>
                }
                @if (detail.history?.length) {
                  <div class="px-4 pb-3">
                    <p class="lbl mb-2">{{ t()("sig.plot.history") }}</p>
                    @for (item of detail.history; track $index) {
                      <div class="flex items-center justify-between gap-3 border-t py-2 text-[13px]" style="border-color: var(--v2-separateur)">
                        <span class="min-w-0"><span class="block font-extrabold">{{ item.crop }}</span><span class="meta block">{{ item.campaign }} · {{ nf.format(item.areaHa) }} ha</span></span>
                        <span class="meta text-right">{{ item.harvestedKg !== null ? nf.format(item.harvestedKg) + " kg " + t()("sig.plot.harvested") : item.expectedKg !== null ? nf.format(item.expectedKg) + " kg " + t()("sig.plot.expected") : "" }}</span>
                      </div>
                    }
                  </div>
                }
                @if (detail.charges) {
                  <div class="mx-4 mb-3 flex items-center justify-between rounded-xl p-3 text-[13px]" style="background: var(--v2-sauge)">
                    <span class="font-bold">{{ t()("sig.plot.charges") }} ({{ detail.charges.count }})</span>
                    <span class="font-extrabold">{{ nf.format(detail.charges.totalFcfa) }} FCFA</span>
                  </div>
                }
                @if (store.can("exploitation.read")) {
                  <div class="px-4 pb-3">
                    <a class="back" routerLink="/dashboard/exploitation">{{ t()("sig.plot.accounts") }}<ui-icon name="arrow_forward" [size]="16" /></a>
                  </div>
                }
                <div class="fiche-pied">
                  <a class="btn btn-primary" [routerLink]="['/dashboard/producteurs', detail.producer.id]">
                    <span>Voir la fiche du producteur</span>
                    <span class="btn-chip" aria-hidden="true"><ui-icon name="arrow_forward" [size]="16" /></span>
                  </a>
                </div>
              </article>
            } @else if (plotLoading()) {
              <article class="fiche" aria-busy="true"><p class="sans-photo" style="margin: 16px">Chargement de la parcelle…</p></article>
            }
            <div class="fs-overlay">
              <div class="fs-top">
                <aside class="card fs-coops" aria-label="Coopératives">
                  <ng-container [ngTemplateOutlet]="coopsList" />
                </aside>
              </div>
              <div class="fs-bottom">
                <div class="fs-legend" aria-label="Légende des cultures">
                  <div class="fs-legend-inner">
                    <strong class="fs-legend-title">Cultures</strong>
                    @if (selectedScoopId() && fsLegend().length) {
                      <div class="fs-legend-scroll">
                        @for (item of fsLegend(); track item.label) {
                          <span class="fs-legend-item">
                            <em>{{ item.emoji }}</em>
                            <span class="truncate">{{ item.label }}</span>
                            <small>{{ nf.format(item.count) }}</small>
                          </span>
                        }
                      </div>
                    } @else {
                      <p class="grid flex-1 place-items-center text-center text-[12.5px] font-semibold" style="color: var(--v2-gris-texte)">
                        {{ selectedScoopId() ? "Aucune parcelle affichée" : "Sélectionner une coopérative" }}
                      </p>
                    }
                  </div>
                </div>
                <div class="fs-dock" aria-label="Filtres de la carte">
                  <ng-container [ngTemplateOutlet]="filtersBar" [ngTemplateOutletContext]="{ dropDir: 'up' }" />
                </div>
              </div>
            </div>
          </section>

          <aside class="card side" aria-label="Coopératives">
            <ng-container [ngTemplateOutlet]="coopsList" />
          </aside>

          <ng-template #coopsList>
            <div class="side-head">
              <h2>Coopératives</h2>
              <p>Producteurs, membres et parcelles de chaque coopérative.</p>
              @if (selectedScoopId()) {
                <button type="button" class="back" (click)="select(null)">
                  <ui-icon name="arrow_back" [size]="16" />Toutes les coopératives
                </button>
              }
            </div>
            <div class="list">
              @for (item of cooperatives(); track item.scoopId) {
                <button type="button" class="item" [class.on]="item.scoopId === selectedScoopId()" [disabled]="!item.center" (click)="select(item.scoopId)">
                  <span class="bubble" aria-hidden="true">{{ short(item.producers) }}</span>
                  <span style="min-width: 0">
                    <span class="name" style="display: block">{{ item.name }}</span>
                    <span class="meta" style="display: block">
                      {{ nf.format(item.producers) }} producteurs · {{ nf.format(item.organisations) }} GIE / organisations
                    </span>
                    <span class="meta" style="display: block">
                      {{ nf.format(item.located) }} parcelle(s) placée(s) · {{ nf.format(item.areaHa) }} ha
                    </span>
                  </span>
                </button>
              } @empty {
                @if (!loadingList()) {
                  <ui-empty-state [compact]="true" icon="landscape" title="Aucune coopérative placée" description="Aucune parcelle de votre périmètre n'a de position pour le moment." />
                }
              }
            </div>
          </ng-template>
        </div>
      } @else {
        <div class="surface"><ui-empty>{{ t()("commercial.empty") }}</ui-empty></div>
      }
    </app-shell>
  `,
})
export default class CartePage {
  protected readonly t = inject(LocaleService).t;
  protected readonly store = inject(StoreService);
  private readonly snackbar = inject(SnackbarService);
  private readonly route = inject(ActivatedRoute);
  protected readonly selectedCampaign = signal("");
  protected readonly selectedProducer = signal<ProducerSelection | null>(null);
  private readonly campaigns = signal<CampaignDto[]>([]);
  protected readonly campaignOptions = computed<SelectOption[]>(() => [
    { value: "", label: this.t()("sig.filter.noCampaign") },
    ...uniqueByName(this.campaigns()).map((campaign) => ({ value: campaign.name, label: campaign.name })),
  ]);
  protected readonly showZones = signal(true);
  protected readonly showPlots = signal(true);
  protected readonly exporting = signal("");
  protected readonly mapCooperatives = computed(() => (this.showZones() ? this.cooperatives() : this.cooperatives().map((item) => ({ ...item, hull: null }))));
  protected readonly mapFeatures = computed(() => (this.showPlots() ? this.filteredFeatures() : []));

  protected chooseProducer(producer: ProducerSelection | null) {
    this.closePlot();
    this.selectedProducer.set(producer);
    if (producer) this.selectedScoopId.set(producer.scoopId);
  }

  protected async exportMap(format: "geojson" | "pdf") {
    if (this.exporting()) return;
    this.exporting.set(format);
    try {
      const file = await downloadSigExport(format, {
        scoopId: this.selectedScoopId() ?? undefined,
        organisationId: this.selectedOrgId() || undefined,
        producerId: this.selectedProducer()?.id,
        crop: this.selectedCrop() || undefined,
        campaign: this.selectedCampaign() || undefined,
      });
      saveBlobAsFile(file, format === "pdf" ? "carte-parcelles.pdf" : "parcelles.geojson");
    } catch {
      this.snackbar.error(this.t()("sig.export.error"));
    } finally {
      this.exporting.set("");
    }
  }
  protected readonly apiMode = isApiMode();
  protected readonly perms = ["map.read"] as const;
  protected readonly nf = nf;

  protected readonly stats = signal<SigStatsDto | null>(null);
  protected readonly cooperatives = signal<SigCooperativeDto[]>([]);
  protected readonly loadingList = signal(true);
  protected readonly features = signal<SigFeature[]>([]);
  protected readonly viewTotal = signal(0);
  protected readonly loading = signal(false);
  protected readonly bbox = signal("");
  protected readonly selectedScoopId = signal<string | null>(null);
  protected readonly organisations = signal<ApiOrganisation[]>([]);
  protected readonly selectedOrgId = signal<string>("");
  protected readonly selectedCrop = signal<string>("");
  protected readonly selectedPrecision = signal<string>("");
  protected readonly selectedArea = signal<string>("");
  protected readonly selectedVillage = signal<string>("");
  protected readonly selectedStatus = signal<string>("");
  protected readonly query = signal<string>("");
  protected readonly basemap = signal<SigBasemap>("standard");
  protected readonly selectedPlotId = signal<string | null>(null);
  protected readonly plot = signal<SigPlotDetailDto | null>(null);
  protected readonly plotLoading = signal(false);
  protected readonly view3d = signal(true);
  // Standard 3D et 3D inclinée par défaut ; les autres fonds et la vue à plat restent au choix.
  protected readonly baseOptions: SelectOption[] = [
    { value: "standard", label: "Standard 3D" },
    { value: "chemins", label: "Routes et chemins" },
    { value: "sat", label: "Satellite" },
    { value: "clair", label: "Clair" },
  ];
  protected readonly viewOptions: SelectOption[] = [
    { value: "3d", label: "3D inclinée" },
    { value: "2d", label: "2D à plat" },
  ];
  private generation = 0;

  protected readonly precisionButtons = computed(() => {
    const all = this.features();
    return [
      { id: "", label: "Toutes", count: all.length },
      { id: "contour", label: "Contours", count: all.filter((f) => f.properties.precision === "contour").length },
      { id: "point", label: "Points GPS", count: all.filter((f) => f.properties.precision === "point").length },
    ];
  });
  protected readonly areaOptions: SelectOption[] = [
    { value: "", label: "Toutes superficies" },
    { value: "small", label: "Moins de 1 ha" },
    { value: "medium", label: "1 à 5 ha" },
    { value: "large", label: "Plus de 5 ha" },
  ];

  protected readonly orgOptions = computed<SelectOption[]>(() => {
    const scoopId = this.selectedScoopId();
    const list = scoopId
      ? this.organisations().filter((o) => o.scoopId === scoopId)
      : this.organisations();
    return [
      { value: "", label: "Tous les groupements" },
      ...list.map((o) => ({ value: o.id, label: o.name })),
    ];
  });

  protected readonly cropOptions = computed<SelectOption[]>(() => {
    const baseCrops = ["Arachide", "Mil", "Niébé", "Maïs", "Sésame", "Sorgho", "Riz", "Manioc", "Bissap"];
    const set = new Set<string>(baseCrops);
    for (const f of this.features()) {
      if (f.properties.crop?.trim()) set.add(f.properties.crop.trim());
    }
    if (this.selectedCrop()) set.add(this.selectedCrop());
    return [
      { value: "", label: "Toutes les cultures" },
      ...[...set].sort((a, b) => a.localeCompare(b, "fr")).map((c) => ({ value: c, label: `${cropEmoji(c)} ${c}` })),
    ];
  });

  protected readonly villageOptions = computed<SelectOption[]>(() => {
    const set = new Set<string>();
    for (const f of this.features()) {
      if (f.properties.village?.trim()) set.add(f.properties.village.trim());
    }
    if (this.selectedVillage()) set.add(this.selectedVillage());
    return [
      { value: "", label: "Tous les villages" },
      ...[...set].sort((a, b) => a.localeCompare(b, "fr")).map((v) => ({ value: v, label: v })),
    ];
  });

  protected readonly statusOptions = computed<SelectOption[]>(() => {
    const labels: Record<string, string> = {
      validee: "Validée",
      validée: "Validée",
      en_attente: "En attente",
      a_corriger: "À corriger",
      rejetee: "Rejetée",
    };
    const set = new Set<string>();
    for (const f of this.features()) {
      if (f.properties.status?.trim()) set.add(f.properties.status.trim());
    }
    return [
      { value: "", label: "Tous les statuts" },
      ...[...set].sort().map((s) => ({ value: s, label: labels[s.toLowerCase()] ?? s })),
    ];
  });

  protected readonly filteredFeatures = computed<SigFeature[]>(() => {
    const q = this.query().trim().toLowerCase();
    const precision = this.selectedPrecision();
    const area = this.selectedArea();
    const village = this.selectedVillage();
    const status = this.selectedStatus();
    return this.features().filter((f) => {
      if (q) {
        const hay = `${f.properties.code} ${f.properties.village ?? ""} ${f.properties.crop ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (precision && f.properties.precision !== precision) return false;
      if (village && (f.properties.village?.trim() ?? "") !== village) return false;
      if (status && (f.properties.status?.trim() ?? "") !== status) return false;
      if (area) {
        const ha = f.properties.areaHa;
        if (ha === null || ha === undefined) return false;
        if (area === "small" && ha >= 1) return false;
        if (area === "medium" && (ha < 1 || ha > 5)) return false;
        if (area === "large" && ha <= 5) return false;
      }
      return true;
    });
  });

  protected readonly fsLegend = computed(() => {
    const counts = new Map<string, number>();
    for (const feature of this.filteredFeatures()) {
      const crop = (feature.properties.crop ?? "Autre culture").trim() || "Autre culture";
      counts.set(crop, (counts.get(crop) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({ label, count, emoji: cropEmoji(label) }));
  });

  protected readonly hasActiveFilters = computed(
    () =>
      Boolean(
        this.query().trim() ||
          this.selectedOrgId() ||
          this.selectedCrop() ||
          this.selectedPrecision() ||
          this.selectedArea() ||
          this.selectedVillage() ||
          this.selectedStatus() ||
          this.selectedCampaign() ||
          this.selectedProducer(),
      ),
  );

  protected readonly cards = computed<StatCard[]>(() => {
    const s = this.stats();
    return [
      { label: "Parcelles", value: nf.format(s?.plots ?? 0), sub: "", icon: "landscape", bg: "", fg: "" },
      { label: "Avec contour", value: nf.format(s?.withContour ?? 0), sub: "", icon: "check_circle", ...TONE.succes },
      { label: "Point seul", value: nf.format(s?.pointOnly ?? 0), sub: "", icon: "location_on", ...TONE.info },
      { label: "Sans position", value: nf.format(s?.unlocated ?? 0), sub: "", icon: "warning", ...TONE.attente },
      { label: "Surface cartographiée (ha)", value: nf.format(s?.mappedAreaHa ?? 0), sub: "", icon: "square_foot", ...TONE.info },
    ];
  });

  constructor() {
    if (this.apiMode) {
      void listCampaigns({ limit: 100 })
        .then((response) => this.campaigns.set(response.items))
        .catch(() => this.campaigns.set([]));
      void getSigStats().then((value) => this.stats.set(value));
      void listSigCooperatives()
        .then((res) => this.cooperatives.set(res.items))
        .finally(() => this.loadingList.set(false));
      void fetchAllPages((query) => listOrganisations(query))
        .then((items) => this.organisations.set(items))
        .catch(() => {
          /* Liste des groupements facultative si le droit org.read manque. */
        });
    }
    // Lien venu d'une autre page (fiche producteur, analyse) : la parcelle s'ouvre dans sa coopérative.
    const requested = this.route.snapshot.queryParamMap.get("parcelle");
    if (this.apiMode && requested) {
      void this.openPlot(requested).then(() => {
        const detail = this.plot();
        if (detail) this.selectedScoopId.set(detail.scoopId);
      });
    }
    effect(() => {
      const bbox = this.bbox();
      const scoopId = this.selectedScoopId();
      const organisationId = this.selectedOrgId() || undefined;
      const crop = this.selectedCrop() || undefined;
      const campaign = this.selectedCampaign() || undefined;
      const producerId = this.selectedProducer()?.id;
      if (!this.apiMode) return;
      if (!scoopId || !bbox) {
        this.generation++;
        this.features.set([]);
        this.viewTotal.set(0);
        return;
      }
      void this.load(bbox, scoopId, { organisationId, crop, campaign, producerId });
    });
  }

  protected resetFilters() {
    this.query.set("");
    this.selectedOrgId.set("");
    this.selectedCrop.set("");
    this.selectedPrecision.set("");
    this.selectedArea.set("");
    this.selectedVillage.set("");
    this.selectedStatus.set("");
    this.selectedCampaign.set("");
    this.selectedProducer.set(null);
  }

  protected select(scoopId: string | null) {
    this.closePlot();
    const next = scoopId && scoopId === this.selectedScoopId() ? null : scoopId;
    if (next !== this.selectedScoopId()) {
      this.selectedOrgId.set("");
    }
    this.selectedScoopId.set(next);
  }

  /** Clic sur la carte : ouvre toujours la coopérative (ne la referme jamais, contrairement à la liste). */
  protected open(scoopId: string) {
    if (scoopId === this.selectedScoopId()) return;
    this.closePlot();
    this.selectedOrgId.set("");
    this.selectedScoopId.set(scoopId);
  }

  protected async openPlot(plotId: string) {
    this.selectedPlotId.set(plotId);
    this.plot.set(null);
    this.plotLoading.set(true);
    try {
      const detail = await getSigPlot(plotId);
      if (this.selectedPlotId() === plotId) this.plot.set(detail);
    } catch {
      if (this.selectedPlotId() === plotId) this.closePlot();
    } finally {
      this.plotLoading.set(false);
    }
  }

  protected readonly emoji = cropEmoji;

  protected closePlot() {
    this.selectedPlotId.set(null);
    this.plot.set(null);
  }

  protected initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
  }

  /** Pastille de la liste : « 2,7 k » pour les grands nombres. */
  protected short(value: number): string {
    return value >= 1000 ? `${(value / 1000).toFixed(1).replace(".", ",")} k` : String(value);
  }

  private async load(bbox: string, scoopId: string, filters: { organisationId?: string; crop?: string; campaign?: string; producerId?: string }) {
    const generation = ++this.generation;
    this.loading.set(true);
    try {
      const res = await loadSigViewport({ bbox, scoopId, ...filters }, 30, () => generation !== this.generation);
      if (generation !== this.generation) return;
      this.features.set(res.features);
      this.viewTotal.set(res.total);
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
}
