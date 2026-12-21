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

export const AREA_COLUMNS = ["Assembly_POS", "Width", "Length", "Área", "Peso"] as const;

export interface AreaRow {
  assemblyPos: string;
  widthMm: number | null;
  lengthMm: number | null;
  areaM2: number | null;
  weightKg: number | null;
  widthText: string;
  lengthText: string;
  areaText: string;
  weightText: string;
  cells: [string, string, string, string, string];
  sortKeys: Array<number | string | null>;
}

export interface AreaTable {
  rows: AreaRow[];
  pieceCount: number;
  totalAreaM2: number | null;
  totalWeightKg: number | null;
  totalLabel: string;
  totalAreaText: string;
  totalWeightText: string;
  totalCells: [string, string, string, string, string];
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
    || object.title
    || objectTitle(object.raw);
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
  const widthText = formatLengthMm(widthMm);
  const lengthText = formatLengthMm(lengthMm);
  const areaText = formatAreaM2(areaM2);
  const weightText = formatWeightKg(weightKg);
  return {
    assemblyPos: assembly,
    widthMm,
    lengthMm,
    areaM2,
    weightKg,
    widthText,
    lengthText,
    areaText,
    weightText,
    cells: [assembly, widthText, lengthText, areaText, weightText],
    sortKeys: [assembly, widthMm, lengthMm, areaM2, weightKg],
  };
}

function sumPresent(values: Array<number | null>): number | null {
  const present = values.filter((value): value is number => value != null && Number.isFinite(value));
  if (present.length === 0) return null;
  return present.reduce((sum, value) => sum + value, 0);
}

export function buildAreaTable(objects: InquiredObject[], options: AreaOptions = DEFAULT_AREA_OPTIONS): AreaTable {
  const rows = objects.map((object) => measureAreaRow(object, options));
  return summarizeAreaRows(rows);
}

export function summarizeAreaRows(rows: AreaRow[]): AreaTable {
  const totalAreaM2 = sumPresent(rows.map((row) => row.areaM2));
  const totalWeightKg = sumPresent(rows.map((row) => row.weightKg));
  const totalLabel = `${rows.length} ${rows.length === 1 ? "peça" : "peças"}`;
  const totalAreaText = formatAreaM2(totalAreaM2);
  const totalWeightText = formatWeightKg(totalWeightKg);
  return {
    rows,
    pieceCount: rows.length,
    totalAreaM2,
    totalWeightKg,
    totalLabel,
    totalAreaText,
    totalWeightText,
    totalCells: [`Total · ${totalLabel}`, "", "", totalAreaText === "—" ? "" : totalAreaText, totalWeightText === "—" ? "" : totalWeightText],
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
  const lines = [AREA_COLUMNS.map((cell) => csvCell(cell)).join(";")];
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
