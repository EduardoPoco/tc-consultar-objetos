import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { DEMO_AREA_GROUP_IDS, DEMO_AREA_SPLIT_IDS } from "../../src/demo/fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/?demo=1");
});

async function selectIds(page: import("@playwright/test").Page, ids: number[]): Promise<void> {
  await expect(page.getByRole("heading", { name: "POÇO" })).toBeVisible();
  await page.evaluate((runtimeIds) => {
    window.__consultar?.emitSelection(runtimeIds);
  }, ids);
  await expect(page.getByTestId("contagem")).toContainText(String(ids.length));
}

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
  await expect(page.getByTestId("tabela-areas").locator("thead")).toContainText("Qt");
  await expect(page.getByTestId("tabela-areas").locator("thead")).toContainText("Área total");
  await expect(page.getByTestId("tabela-areas").locator("thead")).toContainText("Peso total");

  await page.getByTestId("area-comprimento").selectOption("LENGTH_GROSS");
  await expect(page.getByTestId("tabela-areas")).toContainText("7\u00a0530,45 mm");
  await expect(page.getByTestId("tabela-areas")).toContainText("4,64 m²");

  const expectedTotal = 1.305 * 1.45749 + 0.6161 * 7.53045;
  await expect(page.getByTestId("linha-area-total")).toContainText("2 peças");
  await expect(page.getByTestId("linha-area-total")).toContainText("2");
  await expect(page.locator("#area-total")).toContainText("m²");
  expect(expectedTotal).toBeGreaterThan(6.5);

  await page.getByTestId("area-pesquisa").fill("cacd2");
  await expect(page.getByTestId("linha-area")).toHaveCount(1);
  await page.getByTestId("area-pesquisa").fill("");

  await page.getByRole("button", { name: "Área", exact: true }).click();
  await expect(page.getByTestId("linha-area").first()).toContainText("CACD2");

  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("exportar-areas").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("consulta-areas.csv");
  const path = await download.path();
  const csv = fs.readFileSync(path!, "utf8");
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain("Assembly_POS;Quantidade;Width;Length;Área;Área total;Peso;Peso total\r\n");
  expect(csv).toContain("CACD2");
  expect(csv).toContain("C001");
  expect(csv).toContain("Total · 2 peças;2");
  expect(csv).toContain("100 kg");
});

test("agrupa 1× CACD2 e 12× CACD1 com quantidade e totais", async ({ page }) => {
  await selectIds(page, DEMO_AREA_GROUP_IDS);
  await page.getByRole("tab", { name: "Áreas" }).click();

  await expect(page.locator("#area-count")).toHaveText("13");
  await expect(page.locator("#area-groups")).toHaveText("2 referências");
  await expect(page.locator("#area-total")).toHaveText("4,542 m²");
  await expect(page.locator("#area-weight")).toHaveText("124,202 kg");
  await expect(page.getByTestId("linha-area")).toHaveCount(2);

  const cacd2 = page.getByTestId("linha-area").filter({ hasText: "CACD2" });
  await expect(cacd2).toContainText("1");
  await expect(cacd2).toContainText("1\u00a0305,004 mm");
  await expect(cacd2).toContainText("1\u00a0457,494 mm");
  await expect(cacd2).toContainText("1,902 m²");
  await expect(cacd2).toContainText("50,606 kg");

  const cacd1 = page.getByTestId("linha-area").filter({ hasText: "CACD1" });
  await expect(cacd1).toContainText("12");
  await expect(cacd1).toContainText("800,005 mm");
  await expect(cacd1).toContainText("275 mm");
  await expect(cacd1).toContainText("0,22 m²");
  await expect(cacd1).toContainText("2,64 m²");
  await expect(cacd1).toContainText("6,133 kg");
  await expect(cacd1).toContainText("73,596 kg");

  await expect(page.getByTestId("linha-area-total")).toContainText("13");
  await expect(page.getByTestId("linha-area-total")).toContainText("4,542 m²");
  await expect(page.getByTestId("linha-area-total")).toContainText("124,202 kg");

  await page.locator('[data-action="sort-areas"][data-col="1"]').click();
  await expect(page.getByTestId("linha-area").first()).toContainText("CACD2");
  await page.locator('[data-action="sort-areas"][data-col="1"]').click();
  await expect(page.getByTestId("linha-area").first()).toContainText("CACD1");

  await page.getByTestId("area-pesquisa").fill("cacd1");
  await expect(page.getByTestId("linha-area")).toHaveCount(1);
  await expect(page.getByTestId("linha-area")).toContainText("CACD1");
  await expect(page.locator("#area-count")).toHaveText("13");
  await page.getByTestId("area-pesquisa").fill("");

  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("exportar-areas").click();
  const download = await downloadPromise;
  const csv = fs.readFileSync((await download.path())!, "utf8");
  expect(csv).toContain("Assembly_POS;Quantidade;Width;Length;Área;Área total;Peso;Peso total\r\n");
  expect(csv).toContain("CACD2;1;");
  expect(csv).toContain("CACD1;12;800,005 mm;275 mm;0,22 m²;2,64 m²;6,133 kg;73,596 kg");
  expect(csv).toContain("Total · 13 peças;13;;;;4,542 m²;;124,202 kg");
});

test("mantém o mesmo Assembly_POS em linhas separadas quando Width ou Length diferem", async ({ page }) => {
  await selectIds(page, DEMO_AREA_SPLIT_IDS);
  await page.getByRole("tab", { name: "Áreas" }).click();
  await expect(page.getByTestId("linha-area")).toHaveCount(2);
  await expect(page.locator("#area-count")).toHaveText("3");
  await expect(page.getByTestId("linha-area").nth(0)).toContainText("2");
  await expect(page.getByTestId("linha-area").nth(0)).toContainText("275 mm");
  await expect(page.getByTestId("linha-area").nth(1)).toContainText("1");
  await expect(page.getByTestId("linha-area").nth(1)).toContainText("300 mm");
});

test("volta a agrupar quando muda a origem da largura", async ({ page }) => {
  await selectIds(page, DEMO_AREA_GROUP_IDS);
  await page.getByRole("tab", { name: "Áreas" }).click();
  await expect(page.getByTestId("linha-area")).toHaveCount(2);
  await page.getByTestId("area-largura").selectOption("WIDTH");
  await expect(page.getByTestId("linha-area")).toHaveCount(2);
  await expect(page.getByTestId("tabela-areas")).toContainText("30 mm");
  await expect(page.getByTestId("linha-area").filter({ hasText: "CACD1" })).toContainText("12");
});

test("pede seleção quando o separador Áreas está vazio", async ({ page }) => {
  await page.getByRole("tab", { name: "Áreas" }).click();
  await expect(page.getByText("Selecione uma ou mais peças no modelo para calcular a área em planta.")).toBeVisible();
  await expect(page.getByTestId("exportar-areas")).toBeVisible();
});

test("não corta o texto nem o botão Exportar CSV num painel estreito", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/?demo=1");
  await page.evaluate(() => {
    document.querySelector(".shell")?.setAttribute("data-mode", "trimble");
  });
  await selectIds(page, DEMO_AREA_GROUP_IDS);
  await page.getByRole("tab", { name: "Áreas" }).click();

  const panel = page.getByTestId("painel");
  const exportButton = page.getByTestId("exportar-areas");
  await expect(exportButton).toBeVisible();
  await expect(exportButton).toHaveText("Exportar CSV");

  const overflow = await page.evaluate(() => {
    const panelEl = document.querySelector<HTMLElement>("[data-testid='painel']");
    const hint = document.querySelector<HTMLElement>("#panel-areas .hint");
    const tools = document.querySelector<HTMLElement>("#panel-areas .table-tools");
    const button = document.querySelector<HTMLElement>("[data-testid='exportar-areas']");
    const search = document.querySelector<HTMLElement>("#area-search");
    if (!panelEl || !hint || !tools || !button || !search) return { missing: true };
    const panelBox = panelEl.getBoundingClientRect();
    const buttonBox = button.getBoundingClientRect();
    const searchBox = search.getBoundingClientRect();
    return {
      missing: false,
      panelRight: panelBox.right,
      buttonRight: buttonBox.right,
      searchRight: searchBox.right,
      hintScroll: hint.scrollWidth - hint.clientWidth,
      toolsScroll: tools.scrollWidth - tools.clientWidth,
      buttonText: button.textContent,
    };
  });
  expect(overflow.missing).toBe(false);
  expect(overflow.buttonText).toBe("Exportar CSV");
  expect(overflow.buttonRight!).toBeLessThanOrEqual(overflow.panelRight! + 1);
  expect(overflow.searchRight!).toBeLessThanOrEqual(overflow.panelRight! + 1);
  expect(overflow.hintScroll!).toBeLessThanOrEqual(1);
  expect(overflow.toolsScroll!).toBeLessThanOrEqual(1);
  await expect(panel).toBeVisible();
});
