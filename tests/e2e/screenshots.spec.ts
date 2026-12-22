import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const directories = [path.resolve("docs/imagens"), "/opt/cursor/artifacts"];

async function shot(page: Page, name: string): Promise<void> {
  for (const directory of directories) {
    fs.mkdirSync(directory, { recursive: true });
    await page.screenshot({ path: path.join(directory, name) });
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto("/?demo=1");
  await expect(page.getByRole("heading", { name: "POÇO" })).toBeVisible();
});

test("01 painel sem seleção", async ({ page }) => {
  await shot(page, "01-painel-vazio.png");
});

test("02b pesquisa de peças", async ({ page }) => {
  await page.getByRole("button", { name: "Viga V1" }).click();
  await page.getByTestId("pesquisa-propriedade").selectOption({ label: "Perfil / Nome" });
  await page.getByTestId("pesquisa-valor").fill("HEA200");
  await page.getByTestId("pesquisar-pecas").click();
  await expect(page.getByTestId("resultado-pesquisa")).toHaveText("2 peças encontradas.");
  await shot(page, "16-pesquisa-pecas.png");
});

test("02 seleção com propriedades", async ({ page }) => {
  await page.getByRole("button", { name: "Viga V1" }).click();
  await expect(page.locator(".check", { has: page.getByRole("checkbox", { name: "Perfil / Nome" }) })).toContainText("HEA200");
  await shot(page, "02-selecao-com-propriedades.png");
});

test("03 escolher propriedades", async ({ page }) => {
  await page.getByRole("button", { name: "Viga V1" }).click();
  await page.getByRole("checkbox", { name: "Perfil / Nome" }).check();
  await page.getByRole("checkbox", { name: "Material / Grau" }).check();
  await page.getByRole("checkbox", { name: "Quantidades / Peso" }).check();
  await expect(page.getByTestId("contagem")).toContainText("3 propriedades marcadas");
  await shot(page, "03-escolher-propriedades.png");
});

test("04 etiquetas no modelo", async ({ page }) => {
  await page.getByRole("button", { name: "Viga V1" }).click();
  await page.getByRole("button", { name: "Laje L1" }).click({ modifiers: ["Control"] });
  await page.getByRole("checkbox", { name: "Material / Grau" }).check();
  await page.getByRole("checkbox", { name: "Quantidades / Peso" }).check();
  await page.getByTestId("mostrar-etiquetas").click();
  await expect(page.getByTestId("etiqueta")).toHaveCount(2);
  await page.getByRole("tab", { name: "Definições" }).click();
  await page.getByTestId("disposicao-horizontal").check();
  await expect(page.getByTestId("mostrar-propriedade")).not.toBeChecked();
  await expect(page.getByTestId("mostrar-nome")).not.toBeChecked();
  await expect(page.getByTestId("etiqueta").first()).toHaveText("S275JR | 253,8 kg");
  await shot(page, "04-etiquetas-no-modelo.png");
});

test("05 tabela com pesquisa e CSV", async ({ page }) => {
  await page.getByRole("button", { name: "Viga V1" }).click();
  await page.getByRole("button", { name: "Pilar P1" }).click({ modifiers: ["Control"] });
  await page.getByRole("tab", { name: "Tabela" }).click();
  await page.getByTestId("pesquisa").fill("peso");
  await expect(page.getByRole("cell", { name: /253,8 kg/ })).toBeVisible();
  await expect(page.getByTestId("linha-total")).toContainText("417,6 kg");
  await shot(page, "05-tabela-pesquisa-csv.png");
});

test("06 isolar e colorir", async ({ page }) => {
  await page.getByTestId("selecionar-amostra").click();
  await page.getByTestId("isolar").click();
  await expect(page.locator(".piece.is-colored")).toHaveCount(3);
  await shot(page, "06-isolar-e-colorir.png");
});

test("17 comprimentos do guarda-corpo BOCE13", async ({ page }) => {
  await page.getByRole("button", { name: "Guarda-corpo BOCE13" }).click();
  await page.getByRole("tab", { name: "Comprimentos" }).click();
  await expect(page.locator("#length-total")).toHaveText("3,5 m");
  await shot(page, "17-comprimentos-boce13.png");
});

test("18 comprimentos em painel estreito", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/?demo=1");
  await page.evaluate(() => {
    document.querySelector(".shell")?.setAttribute("data-mode", "trimble");
  });
  await expect(page.getByRole("heading", { name: "POÇO" })).toBeVisible();
  await page.evaluate(() => {
    window.__consultar?.emitSelection([11, 12, 13, 14]);
  });
  await expect(page.getByTestId("contagem")).toContainText("4");
  await page.getByRole("tab", { name: "Comprimentos" }).click();
  await expect(page.locator("#length-total")).toHaveText("11,762 m");
  await expect(page.getByTestId("exportar-comprimentos")).toBeVisible();
  await page.getByTestId("tabela-comprimentos").scrollIntoViewIfNeeded();
  await shot(page, "18-comprimentos-painel-estreito.png");
});

test("10 cores com legenda", async ({ page }) => {
  await page.getByRole("tab", { name: "Cores" }).click();
  await expect(page.getByTestId("propriedade-cor").locator("option", { hasText: "Material / Grau" })).toBeAttached();
  await page.getByTestId("propriedade-cor").selectOption({ label: "Material / Grau" });
  await page.getByTestId("aplicar-cores").click();
  await expect(page.getByTestId("legenda")).toContainText("S275JR");
  await expect(page.getByTestId("legenda")).toContainText("S355");
  await expect(page.locator(".piece.is-colored")).toHaveCount(13);
  await shot(page, "10-cores-legenda.png");
});
