import { TestBed, type ComponentFixture } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearTokens, setAccessToken } from "@/lib/api/tokens";

import { environment } from "../../../environments/environment";
import { FinanceImportDialogComponent } from "./finance-import-dialog.component";

const COOPERATIVES = [
  { value: "s1", label: "Coopérative A" },
  { value: "s2", label: "Coopérative B" },
];
const counts = { total: 3, new: 1, known: 1, cancelled: 0, skipped: 0, errors: 1, incomeFcfa: 75000, expenseFcfa: 0 };
const preview = {
  scoopId: "s1",
  cooperativeInFile: "Coopérative B",
  cooperativeMatches: false,
  year: 2025,
  counts,
  trackedCount: 0,
  similarCount: 0,
  cancelledCount: 0,
  items: [
    { row: 9, status: "error", errors: ["La date manque."], warnings: [] },
    { row: 7, status: "new", kind: "recette", label: "Cotisation", amountFcfa: 75000, entryDate: "2025-01-13", errors: [], warnings: [] },
    { row: 8, status: "known", kind: "recette", label: "Don", amountFcfa: 1000, entryDate: "2025-01-14", errors: [], warnings: [] },
  ],
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("Import du modèle financier rempli", () => {
  const fetchMock = vi.fn();
  const previousApiUrl = environment.apiUrl;
  let fixture: ComponentFixture<FinanceImportDialogComponent>;

  beforeEach(() => {
    environment.apiUrl = "http://api.test/v1";
    setAccessToken("jeton");
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    environment.apiUrl = previousApiUrl;
    clearTokens();
    vi.unstubAllGlobals();
  });

  const open = (scoops: { value: string; label: string }[]) => {
    fixture = TestBed.createComponent(FinanceImportDialogComponent);
    fixture.componentRef.setInput("scoops", scoops);
    fixture.detectChanges();
  };
  const page = () => fixture.nativeElement as HTMLElement;
  const primary = () => page().querySelector<HTMLButtonElement>(".btn-primary")!;
  const drop = async (name = "rempli.xlsx") => {
    const event = new Event("drop", { cancelable: true });
    Object.assign(event, { dataTransfer: { files: [new File(["x"], name)] } });
    page().querySelector(".drop")!.dispatchEvent(event);
    await settle();
  };
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    fixture.detectChanges();
  };

  it("montre l'aperçu, avertit si la coopérative diffère, puis enregistre", async () => {
    open([COOPERATIVES[0]]);
    expect(primary().disabled).toBe(true);
    fetchMock.mockResolvedValueOnce(json(preview));
    await drop();
    expect(fetchMock.mock.calls[0][0]).toBe("http://api.test/v1/finance/import/preview");
    expect((fetchMock.mock.calls[0][1].body as FormData).get("scoopId")).toBe("s1");
    expect(page().textContent).toContain("La date manque.");
    expect(page().textContent).toContain("Coopérative B");
    expect(primary().disabled).toBe(false);

    const imported = vi.fn();
    fixture.componentInstance.imported.subscribe(imported);
    fetchMock.mockResolvedValueOnce(json({ scoopId: "s1", counts }, 201));
    primary().click();
    await settle();
    expect(fetchMock.mock.calls[1][0]).toBe("http://api.test/v1/finance/import");
    expect(imported).toHaveBeenCalledTimes(1);
  });

  it("propose d'écarter une ligne qui ressemble et de reprendre une ligne annulée", async () => {
    open([COOPERATIVES[0]]);
    fetchMock.mockImplementation(() => Promise.resolve(json({ ...preview, similarCount: 1, cancelledCount: 1 })));
    await drop();
    const boxes = () => [...page().querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
    expect(boxes()).toHaveLength(2);
    const sent = (index: number, name: string) => (fetchMock.mock.calls[index][1].body as FormData).get(name);
    expect([sent(0, "skipSimilar"), sent(0, "includeCancelled")]).toEqual(["false", "false"]);
    boxes()[0].click();
    await settle();
    expect([sent(1, "skipSimilar"), sent(1, "includeCancelled")]).toEqual(["true", "false"]);
  });

  it("plusieurs coopératives : aucune n'est choisie d'office", async () => {
    open(COOPERATIVES);
    await drop();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(primary().disabled).toBe(true);
    expect(page().querySelector("[role=alert]")).not.toBeNull();
  });

  it("refuse un autre type de fichier et affiche le refus du serveur", async () => {
    open([COOPERATIVES[0]]);
    await drop("comptes.pdf");
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(json({ code: "FINANCE_IMPORT_INVALID", message: "La feuille « Mouvements » est vide." }, 422));
    await drop();
    expect(page().querySelector("[role=alert]")?.textContent).toContain("est vide");
    expect(primary().disabled).toBe(true);
  });
});
