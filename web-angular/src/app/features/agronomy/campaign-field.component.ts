import { Component, computed, effect, inject, input, output, signal, untracked } from "@angular/core";

import { listCampaigns, uniqueByName, type CampaignDto } from "@/lib/api/agronomy";
import { isApiMode } from "@/lib/api/config";
import { LocaleService } from "@shared/locale.service";
import { SelectComponent, TextFieldComponent, V2_PAGE_STYLES, type SelectOption } from "@shared/ui";

/**
 * Campagne d'une saisie (charge, vente) : choisie parmi les campagnes agricoles pour que les modules se
 * rejoignent. Sans campagne lisible (droit absent ou aucune campagne), la saisie reste libre.
 */
@Component({
  selector: "app-campaign-field",
  imports: [SelectComponent, TextFieldComponent],
  host: { class: "block" },
  styles: [V2_PAGE_STYLES],
  template: `
    @if (campaigns().length) {
      <p class="lbl mb-2">{{ t()("agro.prod.campaign") }}</p>
      <ui-select [label]="t()('agro.prod.campaign')" [options]="options()" [value]="value()" (valueChange)="valueChange.emit($event)" />
    } @else {
      <ui-text-field [label]="t()('agro.prod.campaign')" [placeholder]="t()('agro.campaign.example')" [value]="value()" (valueChange)="valueChange.emit($event)" />
    }
  `,
})
export class CampaignFieldComponent {
  protected readonly t = inject(LocaleService).t;
  readonly value = input("");
  /** Coopérative de la saisie : ses campagnes et celles de la zone. */
  readonly scoopId = input("");
  readonly valueChange = output<string>();
  protected readonly campaigns = signal<CampaignDto[]>([]);
  protected readonly options = computed<SelectOption[]>(() => [
    { value: "", label: this.t()("agro.campaign.none") },
    ...uniqueByName(this.campaigns()).map((campaign) => ({ value: campaign.name, label: `${campaign.name} (${campaign.status})` })),
  ]);

  constructor() {
    if (!isApiMode()) return;
    effect(() => {
      const scoopId = this.scoopId();
      untracked(() => void this.load(scoopId));
    });
  }

  private async load(scoopId: string) {
    try {
      const { items } = await listCampaigns({ limit: 100, scoopId: scoopId || undefined });
      if (scoopId !== this.scoopId()) return;
      const hadList = this.campaigns().length > 0;
      this.campaigns.set(items);
      // La campagne de la coopérative passe avant celle de la zone.
      const running = items.filter((campaign) => campaign.status === "en cours");
      const preferred = running.find((campaign) => campaign.scoopId === scoopId) ?? running[0];
      const unknown = hadList && !items.some((campaign) => campaign.name === this.value());
      if ((!this.value() || unknown) && preferred) this.valueChange.emit(preferred.name);
      else if (unknown) this.valueChange.emit("");
    } catch {
      this.campaigns.set([]);
    }
  }
}
