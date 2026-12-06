import { expect, test } from "@playwright/test";

import { goto, signIn } from "./helpers";

// Les champs filtrent la saisie : téléphone sénégalais mis en forme, CNI et âge en chiffres seulement.
test("le nouveau dossier filtre téléphone, CNI et âge à la frappe", async ({ page }) => {
  await signIn(page, "gestionnaire");
  await goto(page, "/dashboard/dossiers");
  await page.getByRole("button", { name: /Nouveau dossier/ }).first().click();
  const dialog = page.getByRole("dialog");

  const phone = dialog.getByPlaceholder("Ex. 77 123 45 67");
  await phone.pressSequentially("77abc1234567");
  await expect(phone).toHaveValue("77 123 45 67");
  await phone.fill("");
  await phone.pressSequentially("+221771234567");
  await expect(phone).toHaveValue("77 123 45 67");

  const cni = dialog.getByPlaceholder("Ex. 1234567890123");
  await cni.pressSequentially("21A23 456-789012345");
  await expect(cni).toHaveValue("2123456789012");

  const age = dialog.getByPlaceholder("Ex. 34");
  await age.pressSequentially("3e5-x");
  await expect(age).toHaveValue("35");
});

test("un numéro d'un autre pays est refusé avant l'étape suivante", async ({ page }) => {
  await signIn(page, "gestionnaire");
  await goto(page, "/dashboard/dossiers");
  await page.getByRole("button", { name: /Nouveau dossier/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Ex. Awa").fill("Awa");
  await dialog.getByPlaceholder("Ex. Diop").fill("Ndiaye");
  await dialog.getByPlaceholder("Ex. 34").fill("30");
  await dialog.getByPlaceholder("Ex. 77 123 45 67").fill("65 000 00 00");
  await dialog.getByPlaceholder("Ex. 1234567890123").fill("2123456789012");
  await dialog.getByRole("button", { name: "Suivant" }).click();
  await expect(dialog.getByText(/Numéro sénégalais attendu/)).toBeVisible();
});
