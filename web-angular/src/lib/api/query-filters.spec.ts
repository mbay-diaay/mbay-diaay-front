import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { environment } from "../../environments/environment";
import { getSalesSummary, listSales } from "./commercial";
import { listExpenses, listProductionNorms } from "./exploitation";
import { listPriceHistory } from "./market";

const API = "https://api.mbaydiaay.com/v1";
const fetchStub = vi.fn((_input: unknown, _init?: unknown) =>
  Promise.resolve(new Response("{}", { status: 200, headers: { "content-type": "application/json" } })),
);

let previousApiUrl: string | null = null;
beforeAll(() => {
  previousApiUrl = environment.apiUrl;
  environment.apiUrl = API;
  vi.stubGlobal("fetch", fetchStub);
});
afterAll(() => {
  environment.apiUrl = previousApiUrl;
  vi.unstubAllGlobals();
});

const calledPath = () => String(fetchStub.mock.calls[0]?.[0]).replace(API, "");

describe("adresses des listes filtrées", () => {
  beforeEach(() => fetchStub.mockClear());

  it("ventes : une seule chaîne de requête, chaque filtre une fois", async () => {
    await listSales({ q: "oignon", page: 1, limit: 20 });
    expect(calledPath()).toBe("/commercial/sales?q=oignon&page=1&limit=20");
  });

  it("récapitulatif des ventes : ajoute le regroupement aux filtres", async () => {
    await getSalesSummary("crop" as never, { crop: "Chou" });
    expect(calledPath()).toBe("/commercial/sales/summary?crop=Chou&groupBy=crop");
  });

  it("charges : recherche et catégorie avec la pagination", async () => {
    await listExpenses({ q: " engrais ", category: "intrants" as never, page: 2, limit: 10 });
    expect(calledPath()).toBe("/exploitation/expenses?category=intrants&q=engrais&page=2&limit=10");
  });

  it("prix : filtres et pagination", async () => {
    await listPriceHistory({ product: "Oignon", page: 1, limit: 20 });
    expect(calledPath()).toBe("/commercial/prices?product=Oignon&page=1&limit=20");
  });

  it("sans filtre : la pagination seule", async () => {
    await listExpenses({ page: 1, limit: 20 });
    expect(calledPath()).toBe("/exploitation/expenses?page=1&limit=20");
  });

  it("références : la zone est demandée explicitement", async () => {
    await listProductionNorms("");
    expect(calledPath()).toBe("/exploitation/norms?scoopId=");
  });
});
