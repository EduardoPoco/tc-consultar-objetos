import {
  DEFAULT_LENGTH_OPTIONS,
  LENGTH_COLUMNS,
  buildLengthTable,
  filterLengthTable,
  lengthTableToCsv,
  selectionBoxSummary,
  sortLengthTable,
  type LengthOptions,
  type LengthTable,
  type LinearLengthSource,
  type WeightSource,
} from "../domain/length";
import type { InquiredObject } from "../domain/types";
import { escapeHtml, plural } from "./html";

export interface LengthViewState {
  options: LengthOptions;
  filter: string;
  sort: { index: number; direction: "asc" | "desc" } | null;
}

const LENGTH_SOURCES: LinearLengthSource[] = [
  "auto",
  "bbox-plan",
  "bbox-plan-diag",
  "bbox-3d",
  "bbox-x",
  "bbox-y",
  "bbox-z",
  "LENGTH_NET",
  "LENGTH_GROSS",
];

export function presentedLengthTable(objects: InquiredObject[], state: LengthViewState): LengthTable {
  const built = filterLengthTable(buildLengthTable(objects, state.options), state.filter);
  if (!state.sort) return built;
  return sortLengthTable(built, state.sort.index, state.sort.direction);
}

export function lengthPanelHtml(): string {
  return `<div id="panel-comprimentos" role="tabpanel" aria-labelledby="tab-comprimentos" hidden>
        <p class="hint">Metros lineares das peças e conjuntos selecionados. Sem LENGTH_NET nem LENGTH_GROSS, o modo automático usa a maior dimensão em planta da caixa delimitadora (máx. ΔX, ΔY), para medir guarda-corpos como um conjunto. Peças com o mesmo Assembly_POS e o mesmo comprimento ficam numa linha, com a quantidade e o comprimento total do grupo.</p>
        <div class="area-controls">
          <label class="field">Origem do comprimento
            <select id="length-source" data-testid="comprimento-origem">
              <option value="auto">Automático: LENGTH se existir, senão Bounding box máx. ΔX, ΔY</option>
              <option value="bbox-plan">Bounding box — maior dimensão em planta (máx. ΔX, ΔY)</option>
              <option value="bbox-plan-diag">Bounding box — diagonal em planta √(ΔX² + ΔY²)</option>
              <option value="bbox-3d">Bounding box — maior dimensão 3D (máx. ΔX, ΔY, ΔZ)</option>
              <option value="bbox-x">Bounding box — ΔX</option>
              <option value="bbox-y">Bounding box — ΔY</option>
              <option value="bbox-z">Bounding box — ΔZ</option>
              <option value="LENGTH_NET">Propriedade — LENGTH_NET (se faltar, LENGTH_GROSS / Bounding box)</option>
              <option value="LENGTH_GROSS">Propriedade — LENGTH_GROSS (se faltar, LENGTH_NET / Bounding box)</option>
            </select>
          </label>
          <label class="field">Peso
            <select id="length-weight-source" data-testid="comprimento-peso">
              <option value="WEIGHT">WEIGHT (se faltar, WEIGHT_NET)</option>
              <option value="WEIGHT_NET">WEIGHT_NET (se faltar, WEIGHT)</option>
            </select>
          </label>
        </div>
        <p id="length-box" class="hint" data-testid="comprimento-caixa"></p>
        <div class="area-summary" data-testid="comprimento-resumo">
          <article class="area-card"><span>Peças</span><strong id="length-count">0</strong><small id="length-groups"></small></article>
          <article class="area-card"><span>Comprimento total</span><strong id="length-total">—</strong></article>
          <article class="area-card"><span>Peso total</span><strong id="length-weight">—</strong></article>
        </div>
        <div class="table-tools">
          <label class="search">Pesquisar
            <input id="length-search" data-testid="comprimento-pesquisa" type="search" placeholder="Assembly_POS, quantidade, medida ou peso" />
          </label>
          <button type="button" class="primary" data-action="export-lengths" data-testid="exportar-comprimentos">Exportar CSV</button>
        </div>
        <div id="length-table-scroll" class="table-scroll">
          <table data-testid="tabela-comprimentos">
            <thead id="length-table-head"></thead>
            <tbody id="length-table-body"></tbody>
          </table>
        </div>
        <p id="length-empty" class="muted"></p>
      </div>`;
}

export function paintLengthControls(root: HTMLElement, state: LengthViewState): void {
  const source = root.querySelector<HTMLSelectElement>("#length-source");
  const weight = root.querySelector<HTMLSelectElement>("#length-weight-source");
  if (source && document.activeElement !== source) source.value = state.options.lengthSource;
  if (weight && document.activeElement !== weight) weight.value = state.options.weightSource;
}

export function paintLengths(root: HTMLElement, objects: InquiredObject[], state: LengthViewState): void {
  paintLengthControls(root, state);
  const summary = buildLengthTable(objects, state.options);
  const count = root.querySelector("#length-count");
  const groups = root.querySelector("#length-groups");
  const total = root.querySelector("#length-total");
  const weight = root.querySelector("#length-weight");
  const box = root.querySelector("#length-box");
  if (count) count.textContent = String(summary.pieceCount);
  if (groups) {
    groups.textContent = summary.pieceCount === 0
      ? ""
      : summary.groupCount === summary.pieceCount
        ? ""
        : plural(summary.groupCount, "referência", "referências");
  }
  if (total) total.textContent = summary.pieceCount === 0 ? "—" : summary.totalLengthText;
  if (weight) weight.textContent = summary.pieceCount === 0 ? "—" : summary.totalWeightText;
  if (box) box.textContent = objects.length === 0 ? "" : selectionBoxSummary(objects);

  const head = root.querySelector("#length-table-head");
  const body = root.querySelector("#length-table-body");
  const empty = root.querySelector("#length-empty");
  const table = root.querySelector<HTMLElement>("#length-table-scroll");
  if (!head || !body || !empty || !table) return;

  if (objects.length === 0) {
    head.innerHTML = "";
    body.innerHTML = "";
    table.hidden = true;
    empty.textContent = "Selecione uma ou mais peças no modelo para calcular os metros lineares.";
    return;
  }

  const presented = presentedLengthTable(objects, state);
  if (presented.rows.length === 0) {
    head.innerHTML = "";
    body.innerHTML = "";
    table.hidden = true;
    empty.textContent = "Nenhuma peça corresponde à pesquisa.";
    return;
  }

  const arrow = (index: number) => state.sort?.index === index ? (state.sort.direction === "asc" ? " ↑" : " ↓") : "";
  table.hidden = false;
  empty.textContent = state.filter.trim()
    ? `${plural(presented.rows.length, "linha visível", "linhas visíveis")}. O resumo acima soma a seleção completa.`
    : "";
  head.innerHTML = `<tr>${LENGTH_COLUMNS.map((column, index) =>
    `<th scope="col"><button type="button" data-action="sort-lengths" data-col="${index}">${escapeHtml(column)}${arrow(index)}</button></th>`
  ).join("")}</tr>`;
  body.innerHTML = `${presented.rows.map((row) => `<tr data-testid="linha-comprimento">
      ${row.cells.map((cell, index) => index === 0
        ? `<th scope="row">${escapeHtml(cell)}</th>`
        : `<td>${escapeHtml(cell)}</td>`).join("")}
    </tr>`).join("")}
    <tr data-testid="linha-comprimento-total" class="total-row">
      ${presented.totalCells.map((cell, index) => index === 0
        ? `<th scope="row">${escapeHtml(cell)}</th>`
        : `<td>${escapeHtml(cell)}</td>`).join("")}
    </tr>`;
}

export function readLengthOptions(root: HTMLElement, current: LengthOptions = DEFAULT_LENGTH_OPTIONS): LengthOptions {
  const source = root.querySelector<HTMLSelectElement>("#length-source")?.value;
  const weight = root.querySelector<HTMLSelectElement>("#length-weight-source")?.value;
  return {
    lengthSource: LENGTH_SOURCES.includes(source as LinearLengthSource) ? source as LinearLengthSource : current.lengthSource,
    weightSource: weight === "WEIGHT_NET" || weight === "WEIGHT" ? weight as WeightSource : current.weightSource,
  };
}

export { lengthTableToCsv };
