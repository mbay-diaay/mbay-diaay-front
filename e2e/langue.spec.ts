import { expect, test } from "@playwright/test";
import { hydrated } from "./helpers";

test.describe("choix de la langue", () => {
  test("la connexion bascule en wolof puis revient en français", async ({
    page,
  }) => {
    await page.goto("/login");
    await hydrated(page);
    await expect(page.getByRole("heading", { name: "Connexion", level: 1 })).toBeVisible();

    await page.getByRole("radio", { name: "Wolof" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "wo");
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(/^\s*Connexion\s*$/);

    await page.getByRole("radio", { name: "Français" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByRole("heading", { name: "Connexion", level: 1 })).toBeVisible();
  });
});
