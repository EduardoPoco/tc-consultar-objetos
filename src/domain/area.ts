import { formatNumberPt, normalizeSearch } from "./format";
import { objectTitle } from "./properties";
import type { InquiredObject, Property, RawObject } from "./types";

export type WidthSource = "auto" | "WIDTH" | "HEIGHT";
export type LengthSource = "LENGTH_NET" | "LENGTH_GROSS";
export type WeightSource = "WEIGHT" | "WEIGHT_NET";

export interface AreaOptions {
  widthSource: WidthSource;
  lengthSource: LengthSource;
  weightSource: WeightSource;
}

export const DEFAULT_AREA_OPTIONS: AreaOptions = {
  widthSource: "auto",
  lengthSource: "LENGTH_NET",
  weightSource: "WEIGHT",
};

export const AREA_COLUMNS = ["Assembly_POS", "Qt", "Width", "Length", "Área", "Área total", "Peso", "Peso total"] as const;
export const AREA_CSV_COLUMNS = ["Assembly_POS", "Quantidade", "Width", "Length", "Área", "Área total", "Peso", "Peso total"] as const;

export interface AreaRow {
  assemblyPos: string;
  quantity: number;
  widthMm: number | null;
  lengthMm: number | null;
  areaM2: number | null;
  totalAreaM2: number | null;
  weightKg: number | null;
  totalWeightKg: number | null;
  widthText: string;
  lengthText: string;
  areaText: string;
  totalAreaText: string;
  weightText: string;
  totalWeightText: string;
  quantityText: string;
  cells: [string, string, string, string, string, string, string, string];
  sortKeys: Array<number | string | null>;
}

export interface AreaTable {
  rows: AreaRow[];
  pieceCount: number;
  groupCount: number;
  totalAreaM2: number | null;
  totalWeightKg: number | null;
  totalLabel: string;
  totalAreaText: string;
  totalWeightText: string;
  totalCells: [string, string, string, string, string, string, string, string];
}

interface Measured {
  value: number;
  unit: string;
}

const LENGTH_TO_MM: Record<string, number> = { mm: 1, cm: 10, m: 1000, km: 1_000_000 };
const MASS_TO_KG: Record<string, number> = { mg: 1e-6, g: 0.001, kg: 1, t: 1000 };

/**
 * pt-PT / Trimble Connect numbers: spaces or NBSP as thousands, comma or dot as decimal.
 * A single comma is always the decimal separator (`1,902` → 1.902, never 1902).
 */
export function parseAreaNumber(text: string): number | null {
  const compact = text.replace(/[\s\u00a0\u202f]/g, "");
  if (!/^[-+]?\d/.test(compact)) return null;
  if (/^[-+]?\d{1,3}(\.\d{3}){2,}$/.test(compact)) return Number(compact.replace(/\./g, ""));
  if (/^[-+]?\d{1,3}(,\d{3}){2,}$/.test(compact)) return Number(compact.replace(/,/g, ""));
  const lastComma = compact.lastIndexOf(",");
  const lastDot = compact.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    return lastComma > lastDot
      ? Number(compact.replace(/\./g, "").replace(",", "."))
      : Number(compact.replace(/,/g, ""));
  }
  if (lastComma >= 0) {
    if ((compact.match(/,/g) ?? []).length > 1) return Number(compact.replace(/,/g, ""));
    return Number(compact.replace(",", "."));
  }
  if (lastDot >= 0 && /^[-+]?\d{1,3}(\.\d{3})+$/.test(compact) && !/\.\d{1,2}$/.test(compact) && compact.split(".").length > 2) {
    return Number(compact.replace(/\./g, ""));
  }
  const value = Number(compact);
  return Number.isFinite(value) ? value : null;
}

export function parseMeasured(input: string): Measured | null {
  const cleaned = input.replace(/\u00a0/g, " ").replace(/\u202f/g, " ").trim();
  if (!cleaned || cleaned === "—") return null;
  const match = cleaned.match(/^(.*?)(?:\s*(mm|cm|km|m|mg|kg|g|t))?\s*$/i);
  if (!match) return null;
  const value = parseAreaNumber(match[1].trim());
  if (value == null || !Number.isFinite(value)) return null;
  return { value, unit: (match[2] ?? "").toLowerCase() };
}

export function findNamedProperty(raw: RawObject, names: readonly string[]): Property | undefined {
  const wanted = names.map((name) => name.toLowerCase());
  for (const name of wanted) {
    for (const set of raw.properties ?? []) {
      for (const property of set.properties ?? []) {
        if (property.name.toLowerCase() !== name) continue;
        if (property.value === null || property.value === undefined || property.value === "") continue;
        return property;
      }
    }
  }
  return undefined;
}

export function readLengthMm(property: Property | undefined): number | null {
  if (!property) return null;
  if (typeof property.value === "number") {
    if (!Number.isFinite(property.value)) return null;
    return property.value;
  }
  if (typeof property.value === "boolean") return null;
  const parsed = parseMeasured(String(property.value));
  if (!parsed) return null;
  if (!parsed.unit) return parsed.value;
  const factor = LENGTH_TO_MM[parsed.unit];
  return factor == null ? null : parsed.value * factor;
}

export function readMassKg(property: Property | undefined): number | null {
  if (!property) return null;
  if (typeof property.value === "number") {
    if (!Number.isFinite(property.value)) return null;
    return property.value;
  }
  if (typeof property.value === "boolean") return null;
  const parsed = parseMeasured(String(property.value));
  if (!parsed) return null;
  if (!parsed.unit) return parsed.value;
  const factor = MASS_TO_KG[parsed.unit];
  return factor == null ? null : parsed.value * factor;
}

export function usefulWidthMm(
  widthMm: number | null,
  heightMm: number | null,
  source: WidthSource,
): number | null {
  if (source === "WIDTH") return widthMm ?? heightMm;
  if (source === "HEIGHT") return heightMm ?? widthMm;
  if (widthMm == null) return heightMm;
  if (heightMm == null) return widthMm;
  return Math.max(widthMm, heightMm);
}

export function planAreaM2(widthMm: number | null, lengthMm: number | null): number | null {
  if (widthMm == null || lengthMm == null) return null;
  if (!Number.isFinite(widthMm) || !Number.isFinite(lengthMm)) return null;
  return (widthMm * lengthMm) / 1_000_000;
}

export function formatLengthMm(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${formatNumberPt(value)} mm`;
}

export function formatAreaM2(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${formatNumberPt(value)} m²`;
}

export function formatWeightKg(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 1000) return `${formatNumberPt(value / 1000)} t`;
  return `${formatNumberPt(value)} kg`;
}

function textValue(property: Property | undefined): string {
  if (!property || property.value == null || property.value === "") return "";
  return String(property.value).trim();
}

function lengthWithFallback(raw: RawObject, primary: LengthSource): number | null {
  const secondary: LengthSource = primary === "LENGTH_NET" ? "LENGTH_GROSS" : "LENGTH_NET";
  return readLengthMm(findNamedProperty(raw, [primary]))
    ?? readLengthMm(findNamedProperty(raw, [secondary]));
}

function weightWithFallback(raw: RawObject, primary: WeightSource): number | null {
  const secondary: WeightSource = primary === "WEIGHT" ? "WEIGHT_NET" : "WEIGHT";
  return readMassKg(findNamedProperty(raw, [primary]))
    ?? readMassKg(findNamedProperty(raw, [secondary]));
}

export function assemblyPos(object: InquiredObject): string {
  return textValue(findNamedProperty(object.raw, ["ASSEMBLY_POS"]))
    || textValue(findNamedProperty(object.raw, ["PART_POS"]))
    || object.title.trim()
    || objectTitle(object.raw);
}

function groupingMm(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "";
  return value.toFixed(3);
}

export function areaGroupKey(row: Pick<AreaRow, "assemblyPos" | "widthMm" | "lengthMm">): string {
  return `${row.assemblyPos.trim()}\0${groupingMm(row.widthMm)}\0${groupingMm(row.lengthMm)}`;
}

function areaCells(row: Omit<AreaRow, "cells" | "sortKeys">): AreaRow["cells"] {
  return [
    row.assemblyPos,
    row.quantityText,
    row.widthText,
    row.lengthText,
    row.areaText,
    row.totalAreaText,
    row.weightText,
    row.totalWeightText,
  ];
}

function areaSortKeys(row: Omit<AreaRow, "cells" | "sortKeys">): AreaRow["sortKeys"] {
  return [row.assemblyPos, row.quantity, row.widthMm, row.lengthMm, row.areaM2, row.totalAreaM2, row.weightKg, row.totalWeightKg];
}

function withDisplay(row: Omit<AreaRow, "cells" | "sortKeys">): AreaRow {
  return { ...row, cells: areaCells(row), sortKeys: areaSortKeys(row) };
}

export function measureAreaRow(object: InquiredObject, options: AreaOptions = DEFAULT_AREA_OPTIONS): AreaRow {
  const widthMm = usefulWidthMm(
    readLengthMm(findNamedProperty(object.raw, ["WIDTH"])),
    readLengthMm(findNamedProperty(object.raw, ["HEIGHT"])),
    options.widthSource,
  );
  const lengthMm = lengthWithFallback(object.raw, options.lengthSource);
  const areaM2 = planAreaM2(widthMm, lengthMm);
  const weightKg = weightWithFallback(object.raw, options.weightSource);
  const assembly = assemblyPos(object);
  return withDisplay({
    assemblyPos: assembly,
    quantity: 1,
    widthMm,
    lengthMm,
    areaM2,
    totalAreaM2: areaM2,
    weightKg,
    totalWeightKg: weightKg,
    widthText: formatLengthMm(widthMm),
    lengthText: formatLengthMm(lengthMm),
    areaText: formatAreaM2(areaM2),
    totalAreaText: formatAreaM2(areaM2),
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

function mergeAreaGroup(members: AreaRow[]): AreaRow {
  const first = members[0];
  const quantity = members.reduce((sum, row) => sum + row.quantity, 0);
  const totalAreaM2 = sumPresent(members.map((row) => row.totalAreaM2 ?? row.areaM2));
  const totalWeightKg = sumPresent(members.map((row) => row.totalWeightKg ?? row.weightKg));
  const unitAreas = members.map((row) => row.areaText);
  const unitWeights = members.map((row) => row.weightText);
  const areaText = sameFormatted(unitAreas) ? first.areaText : "—";
  const weightText = sameFormatted(unitWeights) ? first.weightText : "—";
  const areaM2 = areaText === "—" ? null : first.areaM2;
  const weightKg = weightText === "—" ? null : first.weightKg;
  return withDisplay({
    assemblyPos: first.assemblyPos.trim() || first.assemblyPos,
    quantity,
    widthMm: first.widthMm,
    lengthMm: first.lengthMm,
    areaM2,
    totalAreaM2,
    weightKg,
    totalWeightKg,
    widthText: first.widthText,
    lengthText: first.lengthText,
    areaText,
    totalAreaText: formatAreaM2(totalAreaM2),
    weightText,
    totalWeightText: formatWeightKg(totalWeightKg),
    quantityText: String(quantity),
  });
}

export function groupAreaRows(rows: AreaRow[]): AreaRow[] {
  const groups = new Map<string, AreaRow[]>();
  const order: string[] = [];
  for (const row of rows) {
    const key = areaGroupKey(row);
    const existing = groups.get(key);
    if (existing) existing.push(row);
    else {
      groups.set(key, [row]);
      order.push(key);
    }
  }
  return order.map((key) => mergeAreaGroup(groups.get(key)!));
}

export function buildAreaTable(objects: InquiredObject[], options: AreaOptions = DEFAULT_AREA_OPTIONS): AreaTable {
  const rows = groupAreaRows(objects.map((object) => measureAreaRow(object, options)));
  return summarizeAreaRows(rows);
}

export function summarizeAreaRows(rows: AreaRow[]): AreaTable {
  const pieceCount = rows.reduce((sum, row) => sum + row.quantity, 0);
  const totalAreaM2 = sumPresent(rows.map((row) => row.totalAreaM2 ?? row.areaM2));
  const totalWeightKg = sumPresent(rows.map((row) => row.totalWeightKg ?? row.weightKg));
  const totalLabel = `${pieceCount} ${pieceCount === 1 ? "peça" : "peças"}`;
  const totalAreaText = formatAreaM2(totalAreaM2);
  const totalWeightText = formatWeightKg(totalWeightKg);
  return {
    rows,
    pieceCount,
    groupCount: rows.length,
    totalAreaM2,
    totalWeightKg,
    totalLabel,
    totalAreaText,
    totalWeightText,
    totalCells: [
      `Total · ${totalLabel}`,
      String(pieceCount),
      "",
      "",
      "",
      totalAreaText === "—" ? "" : totalAreaText,
      "",
      totalWeightText === "—" ? "" : totalWeightText,
    ],
  };
}

export function sortAreaTable(table: AreaTable, column: number, direction: "asc" | "desc"): AreaTable {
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
  return summarizeAreaRows(rows);
}

export function filterAreaTable(table: AreaTable, query: string): AreaTable {
  const needle = normalizeSearch(query);
  if (!needle) return table;
  const rows = table.rows.filter((row) => row.cells.some((cell) => normalizeSearch(cell).includes(needle)));
  return summarizeAreaRows(rows);
}

export function areaTableToCsv(table: AreaTable): string {
  const lines = [AREA_CSV_COLUMNS.map((cell) => csvCell(cell)).join(";")];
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
