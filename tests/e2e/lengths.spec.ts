import { expect, test } from "@playwright/test";
import fs from "node:fs";
import {
  DEMO_LENGTH_ASSEMBLY_ID,
  DEMO_LENGTH_DIAGONAL_ID,
  DEMO_LENGTH_GROUP_IDS,
  DEMO_LENGTH_PART_ID,
  DEMO_LENGTH_SELECTION_IDS,
} from "../../src/demo/fixtures";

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

test("mede o conjunto BOCE13 pela caixa e o corrimão por LENGTH_NET", async ({ page }) => {
  await page.getByRole("button", { name: "Guarda-corpo BOCE13" }).click();
  await page.getByRole("tab", { name: "Comprimentos" }).click();

  await expect(page.getByTestId("comprimento-origem")).toHaveValue("auto");
  await expect(page.getByTestId("comprimento-caixa")).toContainText("ΔX 3,5 m");
  await expect(page.getByTestId("comprimento-caixa")).toContainText("ΔY 120 mm");
  await expect(page.getByTestId("comprimento-caixa")).toContainText("ΔZ 1,1 m");
  await expect(page.locator("#length-count")).toHaveText("1");
  await expect(page.locator("#length-total")).toHaveText("3,5 m");
  await expect(page.locator("#length-weight")).toHaveText("40,992 kg");
  await expect(page.getByTestId("linha-comprimento")).toHaveCount(1);
  await expect(page.getByTestId("tabela-comprimentos")).toContainText("BOCE13");
  await expect(page.getByTestId("tabela-comprimentos")).toContainText("Bounding box · planta");
  await expect(page.getByTestId("tabela-comprimentos")).toContainText("3,5 m");

  await page.getByRole("button", { name: "Corrimão BOCE13" }).click();
  await expect(page.getByTestId("comprimento-caixa")).toContainText("ΔX 3,462 m");
  await expect(page.locator("#length-total")).toHaveText("3,462 m");
  await expect(page.getByTestId("tabela-comprimentos")).toContainText("LENGTH_NET");
  await expect(page.getByTestId("tabela-comprimentos")).toContainText("3,462 m");

  await page.getByTestId("comprimento-origem").selectOption("bbox-plan");
  await expect(page.getByTestId("tabela-comprimentos")).toContainText("Bounding box · planta");
  await expect(page.locator("#length-total")).toHaveText("3,462 m");
});

test("soma várias peças, agrupa BOCE14 e exporta CSV", async ({ page }) => {
  await selectIds(page, DEMO_LENGTH_SELECTION_IDS);
  await page.getByRole("tab", { name: "Comprimentos" }).click();

  await expect(page.locator("#length-count")).toHaveText("4");
  await expect(page.locator("#length-groups")).toHaveText("3 referências");
  await expect(page.locator("#length-total")).toHaveText("11,762 m");
  await expect(page.getByTestId("linha-comprimento")).toHaveCount(3);

  const group = page.getByTestId("linha-comprimento").filter({ hasText: "BOCE14" });
  await expect(group).toContainText("2");
  await expect(group).toContainText("2,4 m");
  await expect(group).toContainText("4,8 m");
  await expect(page.getByTestId("linha-comprimento-total")).toContainText("4 peças");
  await expect(page.getByTestId("linha-comprimento-total")).toContainText("11,762 m");

  await page.getByTestId("comprimento-pesquisa").fill("boce14");
  await expect(page.getByTestId("linha-comprimento")).toHaveCount(1);
  await expect(page.locator("#length-count")).toHaveText("4");
  await page.getByTestId("comprimento-pesquisa").fill("");

  await page.locator('[data-action="sort-lengths"][data-col="6"]').click();
  await expect(page.getByTestId("linha-comprimento").first()).toContainText("2,4 m");

  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("exportar-comprimentos").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("consulta-comprimentos.csv");
  const csv = fs.readFileSync((await download.path())!, "utf8");
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain("Assembly_POS;Quantidade;ΔX;ΔY;ΔZ;Origem;Comprimento (m);Comp. total (m);Peso;Peso total\r\n");
  expect(csv).toContain("BOCE13");
  expect(csv).toContain("BOCE14;2;");
  expect(csv).toContain("Total · 4 peças;4");
  expect(csv).toContain("11,762 m");
});

test("usa a diagonal em planta no guarda-corpo oblíquo", async ({ page }) => {
  await selectIds(page, [DEMO_LENGTH_DIAGONAL_ID]);
  await page.getByRole("tab", { name: "Comprimentos" }).click();
  await expect(page.locator("#length-total")).toHaveText("2,828 m");
  await page.getByTestId("comprimento-origem").selectOption("bbox-plan-diag");
  await expect(page.locator("#length-total")).toHaveText("4 m");
  await expect(page.getByTestId("tabela-comprimentos")).toContainText("Bounding box · diagonal");
});

test("pede seleção quando o separador Comprimentos está vazio", async ({ page }) => {
  await page.getByRole("tab", { name: "Comprimentos" }).click();
  await expect(page.getByText("Selecione uma ou mais peças no modelo para calcular os metros lineares.")).toBeVisible();
  await expect(page.getByTestId("exportar-comprimentos")).toBeVisible();
});

test("não corta o texto nem o botão Exportar CSV num painel estreito", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/?demo=1");
  await page.evaluate(() => {
    document.querySelector(".shell")?.setAttribute("data-mode", "trimble");
  });
  await selectIds(page, [DEMO_LENGTH_ASSEMBLY_ID, DEMO_LENGTH_PART_ID, ...DEMO_LENGTH_GROUP_IDS]);
  await page.getByRole("tab", { name: "Comprimentos" }).click();

  const exportButton = page.getByTestId("exportar-comprimentos");
  await expect(exportButton).toBeVisible();
  await expect(exportButton).toHaveText("Exportar CSV");

  const overflow = await page.evaluate(() => {
    const panelEl = document.querySelector<HTMLElement>("[data-testid='painel']");
    const hint = document.querySelector<HTMLElement>("#panel-comprimentos .hint");
    const tools = document.querySelector<HTMLElement>("#panel-comprimentos .table-tools");
    const button = document.querySelector<HTMLElement>("[data-testid='exportar-comprimentos']");
    const search = document.querySelector<HTMLElement>("#length-search");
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
});
