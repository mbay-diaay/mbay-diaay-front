import { computed, inject } from "@angular/core";

import type { Permission } from "@/lib/permissions";
import { inScope, isConsolidated } from "@/lib/scope";
import { LocaleService } from "@shared/locale.service";
import { StoreService } from "@shared/store.service";
import type { SelectOption } from "@shared/ui";

/**
 * À qui appartient une campagne ou un calendrier : la zone (réseau CRADESC) ou une coopérative. Même règle que le
 * serveur, qui reste seul juge.
 */
export function injectOwners() {
  const store = inject(StoreService);
  const t = inject(LocaleService).t;
  const network = computed(() => isConsolidated(store.state().session));
  const own = computed<SelectOption[]>(() =>
    inScope(
      store.state().scoops.filter((scoop) => !scoop.archived).map((scoop) => ({ scoopId: scoop.id, name: scoop.name })),
      store.state().session,
    ).map((scoop) => ({ value: scoop.scoopId, label: scoop.name })),
  );
  const names = computed(() => new Map(store.state().scoops.map((scoop) => [scoop.id, scoop.name])));
  return {
    network,
    label: (scoopId: string) => (scoopId ? (names().get(scoopId) ?? scoopId) : t()("agro.owner.zone")),
    createOptions: computed<SelectOption[]>(() => (network() ? [{ value: "", label: t()("agro.owner.zone") }, ...own()] : own())),
    defaultOwner: computed(() => (network() ? "" : (own()[0]?.value ?? ""))),
    filterOptions: computed<SelectOption[]>(() => [{ value: "", label: t()("agro.prod.allScoops") }, ...own()]),
    canFilter: computed(() => own().length > 1),
    canManage: (permission: Permission, scoopId: string) => store.can(permission) && (!!scoopId || network()),
  };
}
