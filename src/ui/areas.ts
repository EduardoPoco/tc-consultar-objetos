import {
  AREA_COLUMNS,
  areaTableToCsv,
  buildAreaTable,
  filterAreaTable,
  sortAreaTable,
  type AreaOptions,
  type AreaTable,
} from "../domain/area";
import type { InquiredObject } from "../domain/types";
import { escapeHtml, plural } from "./html";

export interface AreaViewState {
  options: AreaOptions;
  filter: string;
  sort: { index: number; direction: "asc" | "desc" } | null;
}

export function presentedAreaTable(objects: InquiredObject[], state: AreaViewState): AreaTable {
  const built = filterAreaTable(buildAreaTable(objects, state.options), state.filter);
  if (!state.sort) return built;
  return sortAreaTable(built, state.sort.index, state.sort.direction);
}

export function areaPanelHtml(): string {
  return `<div id="panel-areas" role="tabpanel" aria-labelledby="tab-areas" hidden>
        <p class="hint">Área em planta de cada peça selecionada: largura útil × comprimento. Entre WIDTH e HEIGHT, o modo automático usa o maior valor, para servir grelhas, chapas e revestimentos. Peças com o mesmo Assembly_POS, a mesma largura e o mesmo comprimento ficam numa linha, com a quantidade e os totais do grupo.</p>
        <div class="area-controls">
          <label class="field">Largura
            <select id="area-width-source" data-testid="area-largura">
              <option value="auto">Automático (maior entre Width e Height)</option>
              <option value="WIDTH">WIDTH</option>
              <option value="HEIGHT">HEIGHT</option>
            </select>
          </label>
          <label class="field">Comprimento
            <select id="area-length-source" data-testid="area-comprimento">
              <option value="LENGTH_NET">LENGTH_NET (se faltar, LENGTH_GROSS)</option>
              <option value="LENGTH_GROSS">LENGTH_GROSS (se faltar, LENGTH_NET)</option>
            </select>
          </label>
          <label class="field">Peso
            <select id="area-weight-source" data-testid="area-peso">
              <option value="WEIGHT">WEIGHT (se faltar, WEIGHT_NET)</option>
              <option value="WEIGHT_NET">WEIGHT_NET (se faltar, WEIGHT)</option>
            </select>
          </label>
        </div>
        <div class="area-summary" data-testid="area-resumo">
          <article class="area-card"><span>Peças</span><strong id="area-count">0</strong><small id="area-groups"></small></article>
          <article class="area-card"><span>Área total</span><strong id="area-total">—</strong></article>
          <article class="area-card"><span>Peso total</span><strong id="area-weight">—</strong></article>
        </div>
        <div class="table-tools">
          <label class="search">Pesquisar
            <input id="area-search" data-testid="area-pesquisa" type="search" placeholder="Assembly_POS, quantidade, medida ou peso" />
          </label>
          <button type="button" class="primary" data-action="export-areas" data-testid="exportar-areas">Exportar CSV</button>
        </div>
        <div id="area-table-scroll" class="table-scroll">
          <table data-testid="tabela-areas">
            <thead id="area-table-head"></thead>
            <tbody id="area-table-body"></tbody>
          </table>
        </div>
        <p id="area-empty" class="muted"></p>
      </div>`;
}

export function paintAreaControls(root: HTMLElement, state: AreaViewState): void {
  const width = root.querySelector<HTMLSelectElement>("#area-width-source");
  const length = root.querySelector<HTMLSelectElement>("#area-length-source");
  const weight = root.querySelector<HTMLSelectElement>("#area-weight-source");
  if (width && document.activeElement !== width) width.value = state.options.widthSource;
  if (length && document.activeElement !== length) length.value = state.options.lengthSource;
  if (weight && document.activeElement !== weight) weight.value = state.options.weightSource;
}

export function paintAreas(root: HTMLElement, objects: InquiredObject[], state: AreaViewState): void {
  paintAreaControls(root, state);
  const summary = buildAreaTable(objects, state.options);
  const count = root.querySelector("#area-count");
  const groups = root.querySelector("#area-groups");
  const total = root.querySelector("#area-total");
  const weight = root.querySelector("#area-weight");
  if (count) count.textContent = String(summary.pieceCount);
  if (groups) {
    groups.textContent = summary.pieceCount === 0
      ? ""
      : summary.groupCount === summary.pieceCount
        ? ""
        : plural(summary.groupCount, "referência", "referências");
  }
  if (total) total.textContent = summary.pieceCount === 0 ? "—" : summary.totalAreaText;
  if (weight) weight.textContent = summary.pieceCount === 0 ? "—" : summary.totalWeightText;

  const head = root.querySelector("#area-table-head");
  const body = root.querySelector("#area-table-body");
  const empty = root.querySelector("#area-empty");
  const table = root.querySelector<HTMLElement>("#area-table-scroll");
  if (!head || !body || !empty || !table) return;

  if (objects.length === 0) {
    head.innerHTML = "";
    body.innerHTML = "";
    table.hidden = true;
    empty.textContent = "Selecione uma ou mais peças no modelo para calcular a área em planta.";
    return;
  }

  const presented = presentedAreaTable(objects, state);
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
  head.innerHTML = `<tr>${AREA_COLUMNS.map((column, index) =>
    `<th scope="col"><button type="button" data-action="sort-areas" data-col="${index}">${escapeHtml(column)}${arrow(index)}</button></th>`
  ).join("")}</tr>`;
  body.innerHTML = `${presented.rows.map((row) => `<tr data-testid="linha-area">
      ${row.cells.map((cell, index) => index === 0
        ? `<th scope="row">${escapeHtml(cell)}</th>`
        : `<td>${escapeHtml(cell)}</td>`).join("")}
    </tr>`).join("")}
    <tr data-testid="linha-area-total" class="total-row">
      ${presented.totalCells.map((cell, index) => index === 0
        ? `<th scope="row">${escapeHtml(cell)}</th>`
        : `<td>${escapeHtml(cell)}</td>`).join("")}
    </tr>`;
}

export function readAreaOptions(root: HTMLElement, current: AreaOptions): AreaOptions {
  const width = root.querySelector<HTMLSelectElement>("#area-width-source")?.value;
  const length = root.querySelector<HTMLSelectElement>("#area-length-source")?.value;
  const weight = root.querySelector<HTMLSelectElement>("#area-weight-source")?.value;
  return {
    widthSource: width === "WIDTH" || width === "HEIGHT" || width === "auto" ? width : current.widthSource,
    lengthSource: length === "LENGTH_GROSS" || length === "LENGTH_NET" ? length : current.lengthSource,
    weightSource: weight === "WEIGHT_NET" || weight === "WEIGHT" ? weight : current.weightSource,
  };
}

export { areaTableToCsv };
