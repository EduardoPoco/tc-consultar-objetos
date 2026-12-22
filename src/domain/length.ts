import {
  assemblyPos,
  findNamedProperty,
  formatWeightKg,
  readLengthMm,
  readMassKg,
} from "./area";
import { formatNumberPt, normalizeSearch } from "./format";
import { markupScale } from "./labels";
import type { Box3, InquiredObject } from "./types";

export type LinearLengthSource =
  | "auto"
  | "bbox-plan"
  | "bbox-plan-diag"
  | "bbox-3d"
  | "bbox-x"
  | "bbox-y"
  | "bbox-z"
  | "LENGTH_NET"
  | "LENGTH_GROSS";

export type WeightSource = "WEIGHT" | "WEIGHT_NET";

export interface LengthOptions {
  lengthSource: LinearLengthSource;
  weightSource: WeightSource;
}

export const DEFAULT_LENGTH_OPTIONS: LengthOptions = {
  lengthSource: "auto",
  weightSource: "WEIGHT",
};

export const LENGTH_COLUMNS = [
  "Assembly_POS",
  "Qt",
  "ΔX",
  "ΔY",
  "ΔZ",
  "Origem",
  "Comprimento (m)",
  "Comp. total (m)",
  "Peso",
  "Peso total",
] as const;

export const LENGTH_CSV_COLUMNS = [
  "Assembly_POS",
  "Quantidade",
  "ΔX",
  "ΔY",
  "ΔZ",
  "Origem",
  "Comprimento (m)",
  "Comp. total (m)",
  "Peso",
  "Peso total",
] as const;

export interface BoxExtentsMm {
  dx: number;
  dy: number;
  dz: number;
}

export interface LengthRow {
  assemblyPos: string;
  quantity: number;
  dxMm: number | null;
  dyMm: number | null;
  dzMm: number | null;
  lengthMm: number | null;
  totalLengthMm: number | null;
  weightKg: number | null;
  totalWeightKg: number | null;
  origin: string;
  dxText: string;
  dyText: string;
  dzText: string;
  originText: string;
  lengthText: string;
  totalLengthText: string;
  weightText: string;
  totalWeightText: string;
  quantityText: string;
  cells: [string, string, string, string, string, string, string, string, string, string];
  sortKeys: Array<number | string | null>;
}

export interface LengthTable {
  rows: LengthRow[];
  pieceCount: number;
  groupCount: number;
  totalLengthMm: number | null;
  totalWeightKg: number | null;
  totalLabel: string;
  totalLengthText: string;
  totalWeightText: string;
  totalCells: [string, string, string, string, string, string, string, string, string, string];
}

const SOURCE_LABEL: Record<LinearLengthSource, string> = {
  auto: "Automático",
  "bbox-plan": "Bounding box · planta",
  "bbox-plan-diag": "Bounding box · diagonal",
  "bbox-3d": "Bounding box · 3D",
  "bbox-x": "Bounding box · ΔX",
  "bbox-y": "Bounding box · ΔY",
  "bbox-z": "Bounding box · ΔZ",
  LENGTH_NET: "LENGTH_NET",
  LENGTH_GROSS: "LENGTH_GROSS",
};

/**
 * `viewer.getObjectBoundingBoxes` devolve a caixa no mesmo mundo que a posição
 * do objeto. A API 0.3.40 documenta metros; a 0.3.38 instalada não o diz no
 * tipo, mas a posição do objeto está em metros. A heurística de `markupScale`
 * deixa em milímetros uma caixa que já venha nessa unidade.
 */
export function boxExtentsMm(box: Box3 | null | undefined): BoxExtentsMm | null {
  if (!box?.min || !box?.max) return null;
  const values = [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z];
  if (values.some((value) => !Number.isFinite(value))) return null;
  const scale = markupScale(box);
  return {
    dx: Math.abs(box.max.x - box.min.x) * scale,
    dy: Math.abs(box.max.y - box.min.y) * scale,
    dz: Math.abs(box.max.z - box.min.z) * scale,
  };
}

export function usableBox(object: InquiredObject): Box3 | null {
  if (object.boxFromViewer === false) return null;
  return object.box;
}

export function planMaxMm(extents: BoxExtentsMm | null): number | null {
  if (!extents) return null;
  return Math.max(extents.dx, extents.dy);
}

export function planDiagonalMm(extents: BoxExtentsMm | null): number | null {
  if (!extents) return null;
  return Math.hypot(extents.dx, extents.dy);
}

export function spaceMaxMm(extents: BoxExtentsMm | null): number | null {
  if (!extents) return null;
  return Math.max(extents.dx, extents.dy, extents.dz);
}

export function formatExtentMm(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 1000) return `${formatNumberPt(value / 1000)} m`;
  return `${formatNumberPt(value)} mm`;
}

export function formatLengthM(valueMm: number | null): string {
  if (valueMm == null || !Number.isFinite(valueMm)) return "—";
  return `${formatNumberPt(valueMm / 1000)} m`;
}

function lengthPropertyMm(raw: InquiredObject["raw"], primary: "LENGTH_NET" | "LENGTH_GROSS"): { value: number; origin: string } | null {
  const secondary = primary === "LENGTH_NET" ? "LENGTH_GROSS" : "LENGTH_NET";
  const first = readLengthMm(findNamedProperty(raw, [primary]));
  if (first != null) return { value: first, origin: primary };
  const second = readLengthMm(findNamedProperty(raw, [secondary]));
  if (second != null) return { value: second, origin: secondary };
  return null;
}

function bboxLength(extents: BoxExtentsMm | null, source: LinearLengthSource): { value: number; origin: string } | null {
  if (!extents) return null;
  if (source === "bbox-plan-diag") {
    const value = planDiagonalMm(extents);
    return value == null ? null : { value, origin: SOURCE_LABEL["bbox-plan-diag"] };
  }
  if (source === "bbox-3d") {
    const value = spaceMaxMm(extents);
    return value == null ? null : { value, origin: SOURCE_LABEL["bbox-3d"] };
  }
  if (source === "bbox-x") return { value: extents.dx, origin: SOURCE_LABEL["bbox-x"] };
  if (source === "bbox-y") return { value: extents.dy, origin: SOURCE_LABEL["bbox-y"] };
  if (source === "bbox-z") return { value: extents.dz, origin: SOURCE_LABEL["bbox-z"] };
  const value = planMaxMm(extents);
  return value == null ? null : { value, origin: SOURCE_LABEL["bbox-plan"] };
}

export function measureLinearLength(
  object: InquiredObject,
  source: LinearLengthSource = DEFAULT_LENGTH_OPTIONS.lengthSource,
): { lengthMm: number | null; origin: string; extents: BoxExtentsMm | null } {
  const extents = boxExtentsMm(usableBox(object));
  if (source === "auto") {
    const fromProperty = lengthPropertyMm(object.raw, "LENGTH_NET");
    if (fromProperty) return { lengthMm: fromProperty.value, origin: fromProperty.origin, extents };
    const fromBox = bboxLength(extents, "bbox-plan");
    return { lengthMm: fromBox?.value ?? null, origin: fromBox?.origin ?? "—", extents };
  }
  if (source === "LENGTH_NET" || source === "LENGTH_GROSS") {
    const fromProperty = lengthPropertyMm(object.raw, source);
    if (fromProperty) return { lengthMm: fromProperty.value, origin: fromProperty.origin, extents };
    const fromBox = bboxLength(extents, "bbox-plan");
    return { lengthMm: fromBox?.value ?? null, origin: fromBox?.origin ?? "—", extents };
  }
  const fromBox = bboxLength(extents, source);
  return { lengthMm: fromBox?.value ?? null, origin: fromBox?.origin ?? "—", extents };
}

function weightWithFallback(raw: InquiredObject["raw"], primary: WeightSource): number | null {
  const secondary: WeightSource = primary === "WEIGHT" ? "WEIGHT_NET" : "WEIGHT";
  return readMassKg(findNamedProperty(raw, [primary]))
    ?? readMassKg(findNamedProperty(raw, [secondary]));
}

function groupingMm(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "";
  return value.toFixed(3);
}

export function lengthGroupKey(row: Pick<LengthRow, "assemblyPos" | "lengthMm">): string {
  return `${row.assemblyPos.trim()}\0${groupingMm(row.lengthMm)}`;
}

function lengthCells(row: Omit<LengthRow, "cells" | "sortKeys">): LengthRow["cells"] {
  return [
    row.assemblyPos,
    row.quantityText,
    row.dxText,
    row.dyText,
    row.dzText,
    row.originText,
    row.lengthText,
    row.totalLengthText,
    row.weightText,
    row.totalWeightText,
  ];
}

function lengthSortKeys(row: Omit<LengthRow, "cells" | "sortKeys">): LengthRow["sortKeys"] {
  return [
    row.assemblyPos,
    row.quantity,
    row.dxMm,
    row.dyMm,
    row.dzMm,
    row.origin,
    row.lengthMm,
    row.totalLengthMm,
    row.weightKg,
    row.totalWeightKg,
  ];
}

function withDisplay(row: Omit<LengthRow, "cells" | "sortKeys">): LengthRow {
  return { ...row, cells: lengthCells(row), sortKeys: lengthSortKeys(row) };
}

export function measureLengthRow(object: InquiredObject, options: LengthOptions = DEFAULT_LENGTH_OPTIONS): LengthRow {
  const measured = measureLinearLength(object, options.lengthSource);
  const weightKg = weightWithFallback(object.raw, options.weightSource);
  const assembly = assemblyPos(object);
  const dxMm = measured.extents?.dx ?? null;
  const dyMm = measured.extents?.dy ?? null;
  const dzMm = measured.extents?.dz ?? null;
  return withDisplay({
    assemblyPos: assembly,
    quantity: 1,
    dxMm,
    dyMm,
    dzMm,
    lengthMm: measured.lengthMm,
    totalLengthMm: measured.lengthMm,
    weightKg,
    totalWeightKg: weightKg,
    origin: measured.origin,
    dxText: formatExtentMm(dxMm),
    dyText: formatExtentMm(dyMm),
    dzText: formatExtentMm(dzMm),
    originText: measured.origin,
    lengthText: formatLengthM(measured.lengthMm),
    totalLengthText: formatLengthM(measured.lengthMm),
    weightText: formatWeightKg(weightKg),
    totalWeightText: formatWeightKg(weightKg),
    quantityText: "1",
  });
}

function sumPresent(values: Array<number | null>): number | null {
  const present = values.filter((value): value is number => value != null && Number.isFinite(value));
  if (present.length === 0) return null;
  return present.reduce((sum, value) => sum + value, 0);
}

function sameFormatted(values: string[]): boolean {
  return values.every((value) => value === values[0]);
}

function mergeLengthGroup(members: LengthRow[]): LengthRow {
  const first = members[0];
  const quantity = members.reduce((sum, row) => sum + row.quantity, 0);
  const totalLengthMm = sumPresent(members.map((row) => row.totalLengthMm ?? row.lengthMm));
  const totalWeightKg = sumPresent(members.map((row) => row.totalWeightKg ?? row.weightKg));
  const unitWeights = members.map((row) => row.weightText);
  const origins = members.map((row) => row.originText);
  const dxTexts = members.map((row) => row.dxText);
  const dyTexts = members.map((row) => row.dyText);
  const dzTexts = members.map((row) => row.dzText);
  const weightText = sameFormatted(unitWeights) ? first.weightText : "—";
  const originText = sameFormatted(origins) ? first.originText : "—";
  const dxText = sameFormatted(dxTexts) ? first.dxText : "—";
  const dyText = sameFormatted(dyTexts) ? first.dyText : "—";
  const dzText = sameFormatted(dzTexts) ? first.dzText : "—";
  return withDisplay({
    assemblyPos: first.assemblyPos.trim() || first.assemblyPos,
    quantity,
    dxMm: dxText === "—" ? null : first.dxMm,
    dyMm: dyText === "—" ? null : first.dyMm,
    dzMm: dzText === "—" ? null : first.dzMm,
    lengthMm: first.lengthMm,
    totalLengthMm,
    weightKg: weightText === "—" ? null : first.weightKg,
    totalWeightKg,
    origin: originText === "—" ? first.origin : originText,
    dxText,
    dyText,
    dzText,
    originText,
    lengthText: first.lengthText,
    totalLengthText: formatLengthM(totalLengthMm),
    weightText,
    totalWeightText: formatWeightKg(totalWeightKg),
    quantityText: String(quantity),
  });
}

export function groupLengthRows(rows: LengthRow[]): LengthRow[] {
  const groups = new Map<string, LengthRow[]>();
  const order: string[] = [];
  for (const row of rows) {
    const key = lengthGroupKey(row);
    const existing = groups.get(key);
    if (existing) existing.push(row);
    else {
      groups.set(key, [row]);
      order.push(key);
    }
  }
  return order.map((key) => mergeLengthGroup(groups.get(key)!));
}

export function buildLengthTable(objects: InquiredObject[], options: LengthOptions = DEFAULT_LENGTH_OPTIONS): LengthTable {
  const rows = groupLengthRows(objects.map((object) => measureLengthRow(object, options)));
  return summarizeLengthRows(rows);
}

export function summarizeLengthRows(rows: LengthRow[]): LengthTable {
  const pieceCount = rows.reduce((sum, row) => sum + row.quantity, 0);
  const totalLengthMm = sumPresent(rows.map((row) => row.totalLengthMm ?? row.lengthMm));
  const totalWeightKg = sumPresent(rows.map((row) => row.totalWeightKg ?? row.weightKg));
  const totalLabel = `${pieceCount} ${pieceCount === 1 ? "peça" : "peças"}`;
  const totalLengthText = formatLengthM(totalLengthMm);
  const totalWeightText = formatWeightKg(totalWeightKg);
  return {
    rows,
    pieceCount,
    groupCount: rows.length,
    totalLengthMm,
    totalWeightKg,
    totalLabel,
    totalLengthText,
    totalWeightText,
    totalCells: [
      `Total · ${totalLabel}`,
      String(pieceCount),
      "",
      "",
      "",
      "",
      "",
      totalLengthText === "—" ? "" : totalLengthText,
      "",
      totalWeightText === "—" ? "" : totalWeightText,
    ],
  };
}

export function sortLengthTable(table: LengthTable, column: number, direction: "asc" | "desc"): LengthTable {
  const rows = [...table.rows].sort((left, right) => {
    const a = left.sortKeys[column] ?? null;
    const b = right.sortKeys[column] ?? null;
    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;
    const compared = typeof a === "number" && typeof b === "number"
      ? a - b
      : String(a).localeCompare(String(b), "pt-PT", { numeric: true, sensitivity: "base" });
    return direction === "asc" ? compared : -compared;
  });
  return summarizeLengthRows(rows);
}

export function filterLengthTable(table: LengthTable, query: string): LengthTable {
  const needle = normalizeSearch(query);
  if (!needle) return table;
  const rows = table.rows.filter((row) => row.cells.some((cell) => normalizeSearch(cell).includes(needle)));
  return summarizeLengthRows(rows);
}

export function lengthTableToCsv(table: LengthTable): string {
  const lines = [LENGTH_CSV_COLUMNS.map((cell) => csvCell(cell)).join(";")];
  for (const row of table.rows) {
    lines.push(row.cells.map((cell) => csvCell(cell === "—" ? "" : cell)).join(";"));
  }
  lines.push(table.totalCells.map((cell) => csvCell(cell)).join(";"));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function csvCell(value: string): string {
  let text = value;
  if (/^[=+\-@]/.test(text) && !/^-?\d/.test(text)) text = `'${text}`;
  if (/[";\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

export function selectionBoxSummary(objects: InquiredObject[]): string {
  if (objects.length === 0) return "";
  if (objects.length === 1) {
    const extents = boxExtentsMm(usableBox(objects[0]));
    if (!extents) return "Sem caixa delimitadora do visualizador nesta peça.";
    return `Caixa: ΔX ${formatExtentMm(extents.dx)} · ΔY ${formatExtentMm(extents.dy)} · ΔZ ${formatExtentMm(extents.dz)}`;
  }
  const withBox = objects.filter((object) => boxExtentsMm(usableBox(object))).length;
  if (withBox === 0) return "Nenhuma peça selecionada tem caixa delimitadora do visualizador.";
  return `${withBox} de ${objects.length} peças com caixa delimitadora. As dimensões de cada linha estão na tabela.`;
}
