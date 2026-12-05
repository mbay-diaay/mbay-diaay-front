import { describe, expect, it } from "vitest";

import { campaignPeriodError } from "./campaign-period";

describe("campaignPeriodError", () => {
  it("accepte une campagne ordinaire et une saisie incomplète", () => {
    expect(campaignPeriodError("2026-10-01", "2027-09-30")).toBeNull();
    expect(campaignPeriodError("2026-10-01", "")).toBeNull();
  });
  it("refuse une année mal saisie, une fin avant le début et une durée de plus de deux ans", () => {
    expect(campaignPeriodError("0022-11-09", "")).toBe("year");
    expect(campaignPeriodError("2026-10-01", "0202-12-09")).toBe("year");
    expect(campaignPeriodError("2026-10-01", "2026-09-01")).toBe("order");
    expect(campaignPeriodError("2026-01-01", "2029-01-01")).toBe("length");
  });
});
