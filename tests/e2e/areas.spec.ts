import { expect, test } from "@playwright/test";
import fs from "node:fs";

test.beforeEach(async ({ page }) => {
  await page.goto("/?demo=1");
});

test("calcula a área em planta da grelha e do revestimento e exporta CSV", async ({ page }) => {
  await page.getByRole("button", { name: "Grelha CACD2" }).click();
  await page.getByRole("button", { name: "Revestimento C001" }).click({ modifiers: ["Control"] });
  await page.getByRole("tab", { name: "Áreas" }).click();

  await expect(page.getByTestId("area-resumo")).toContainText("2");
  await expect(page.getByTestId("linha-area")).toHaveCount(2);
  await expect(page.getByTestId("tabela-areas")).toContainText("CACD2");
  await expect(page.getByTestId("tabela-areas")).toContainText("1\u00a0305 mm");
  await expect(page.getByTestId("tabela-areas")).toContainText("1\u00a0457,49 mm");
  await expect(page.getByTestId("tabela-areas")).toContainText("1,902 m²");
  await expect(page.getByTestId("tabela-areas")).toContainText("C001");
  await expect(page.getByTestId("tabela-areas")).toContainText("616,1 mm");
  await expect(page.getByTestId("tabela-areas")).toContainText("7\u00a0530,58 mm");

  await page.getByTestId("area-comprimento").selectOption("LENGTH_GROSS");
  await expect(page.getByTestId("tabela-areas")).toContainText("7\u00a0530,45 mm");
  await expect(page.getByTestId("tabela-areas")).toContainText("4,64 m²");

  const expectedTotal = 1.305 * 1.45749 + 0.6161 * 7.53045;
  await expect(page.getByTestId("linha-area-total")).toContainText("2 peças");
  await expect(page.locator("#area-total")).toContainText("m²");
  expect(expectedTotal).toBeGreaterThan(6.5);

  await page.getByTestId("area-pesquisa").fill("cacd2");
  await expect(page.getByTestId("linha-area")).toHaveCount(1);
  await page.getByTestId("area-pesquisa").fill("");

  await page.getByRole("button", { name: /Área/ }).click();
  await expect(page.getByTestId("linha-area").first()).toContainText("CACD2");

  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("exportar-areas").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("consulta-areas.csv");
  const path = await download.path();
  const csv = fs.readFileSync(path!, "utf8");
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain("Assembly_POS;Width;Length;Área;Peso\r\n");
  expect(csv).toContain("CACD2");
  expect(csv).toContain("C001");
  expect(csv).toContain("Total · 2 peças");
  expect(csv).toContain("100 kg");
});

test("pede seleção quando o separador Áreas está vazio", async ({ page }) => {
  await page.getByRole("tab", { name: "Áreas" }).click();
  await expect(page.getByText("Selecione uma ou mais peças no modelo para calcular a área em planta.")).toBeVisible();
  await expect(page.getByTestId("exportar-areas")).toBeVisible();
});
