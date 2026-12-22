import { describe, expect, it } from "vitest";
import {
  boxExtentsMm,
  buildLengthTable,
  filterLengthTable,
  formatExtentMm,
  formatLengthM,
  lengthTableToCsv,
  measureLengthRow,
  measureLinearLength,
  planDiagonalMm,
  planMaxMm,
  sortLengthTable,
} from "../../src/domain/length";
import { toInquiredObject } from "../../src/domain/properties";
import { PropertyType, type Box3, type InquiredObject, type Property, type RawObject } from "../../src/domain/types";

function text(name: string, value: string): Property {
  return { name, type: PropertyType.StringValue, value };
}
function length(name: string, value: number | string): Property {
  return typeof value === "number"
    ? { name, type: PropertyType.LengthMeasure, value }
    : { name, type: PropertyType.StringValue, value };
}
function mass(name: string, value: number | string): Property {
  return typeof value === "number"
    ? { name, type: PropertyType.MassMeasure, value }
    : { name, type: PropertyType.StringValue, value };
}

function piece(
  id: number,
  properties: Property[],
  box: Box3 | null,
  title?: string,
  boxFromViewer = Boolean(box),
): InquiredObject {
  const raw: RawObject = {
    id,
    class: properties.some((property) => property.name === "LENGTH_NET") ? "IfcMember" : "IfcElementAssembly",
    product: title ? { name: title } : undefined,
    properties: [{ name: "IFCREAM", properties }],
  };
  return toInquiredObject("m", raw, box, boxFromViewer);
}

const assemblyBox: Box3 = { min: { x: 8, y: 0, z: 3.2 }, max: { x: 11.5, y: 0.12, z: 4.3 } };
const millimetreBox: Box3 = { min: { x: 8000, y: 0, z: 3200 }, max: { x: 11500, y: 120, z: 4300 } };
const diagonalBox: Box3 = {
  min: { x: 0, y: 0, z: 0 },
  max: { x: 4 / Math.SQRT2, y: 4 / Math.SQRT2, z: 1.1 },
};

const boce13 = piece(11, [
  text("ASSEMBLY_POS", "BOCE13"),
  mass("WEIGHT", 40.992),
], assemblyBox, "BOCE13");

const corrimao = piece(12, [
  text("ASSEMBLY_POS", "BOCE13"),
  text("PART_POS", "BOCE13/1"),
  length("WIDTH", 42.4),
  length("LENGTH_NET", 3461.913),
  length("LENGTH_GROSS", 3461.913),
  mass("WEIGHT", 8.42),
], { min: { x: 8, y: 0.04, z: 4.22 }, max: { x: 11.461913, y: 0.0824, z: 4.2624 } });

describe("unidades da caixa delimitadora", () => {
  it("converte a caixa em metros da API para milímetros", () => {
    const extents = boxExtentsMm(assemblyBox);
    expect(extents?.dx).toBeCloseTo(3500, 6);
    expect(extents?.dy).toBeCloseTo(120, 6);
    expect(extents?.dz).toBeCloseTo(1100, 6);
    expect(planMaxMm(extents)).toBeCloseTo(3500, 6);
  });

  it("não volta a escalar uma caixa que já está em milímetros", () => {
    const extents = boxExtentsMm(millimetreBox);
    expect(extents?.dx).toBeCloseTo(3500, 6);
    expect(extents?.dy).toBeCloseTo(120, 6);
    expect(extents?.dz).toBeCloseTo(1100, 6);
  });

  it("mede a diagonal em planta de um guarda-corpo oblíquo", () => {
    const extents = boxExtentsMm(diagonalBox);
    expect(planMaxMm(extents)).toBeCloseTo(4 / Math.SQRT2 * 1000, 6);
    expect(planDiagonalMm(extents)).toBeCloseTo(4000, 6);
  });

  it("formata metros lineares e dimensões da caixa em pt-PT", () => {
    expect(formatLengthM(3461.913)).toBe("3,462 m");
    expect(formatLengthM(3500)).toBe("3,5 m");
    expect(formatExtentMm(120)).toBe("120 mm");
    expect(formatExtentMm(3500)).toBe("3,5 m");
  });
});

describe("origem do comprimento", () => {
  it("no conjunto sem LENGTH usa a maior dimensão em planta", () => {
    const measured = measureLinearLength(boce13, "auto");
    expect(measured.lengthMm).toBeCloseTo(3500, 6);
    expect(measured.origin).toBe("Bounding box · planta");
    const row = measureLengthRow(boce13);
    expect(row.assemblyPos).toBe("BOCE13");
    expect(row.lengthText).toBe("3,5 m");
    expect(row.dxText).toBe("3,5 m");
    expect(row.dyText).toBe("120 mm");
    expect(row.dzText).toBe("1,1 m");
    expect(row.weightText).toBe("40,992 kg");
  });

  it("na peça com LENGTH_NET usa a propriedade no modo automático", () => {
    const measured = measureLinearLength(corrimao, "auto");
    expect(measured.lengthMm).toBeCloseTo(3461.913, 6);
    expect(measured.origin).toBe("LENGTH_NET");
    expect(measureLengthRow(corrimao).lengthText).toBe("3,462 m");
  });

  it("ignora a caixa sintética da posição e cai para LENGTH quando existe", () => {
    const padded = piece(99, [
      text("ASSEMBLY_POS", "P99"),
      length("LENGTH_GROSS", 2000),
    ], { min: { x: 0, y: 0, z: 0 }, max: { x: 0.3, y: 0.3, z: 0.3 } }, "P99", false);
    const measured = measureLinearLength(padded, "auto");
    expect(measured.lengthMm).toBe(2000);
    expect(measured.origin).toBe("LENGTH_GROSS");
    expect(measured.extents).toBeNull();
  });

  it("usa a diagonal, ΔZ e o fallback LENGTH_GROSS quando pedido", () => {
    const oblique = piece(15, [text("ASSEMBLY_POS", "BOCE15"), mass("WEIGHT", 28.5)], diagonalBox);
    expect(measureLinearLength(oblique, "bbox-plan").lengthMm).toBeCloseTo(4 / Math.SQRT2 * 1000, 6);
    expect(measureLinearLength(oblique, "bbox-plan-diag").lengthMm).toBeCloseTo(4000, 6);
    expect(measureLinearLength(oblique, "bbox-z").lengthMm).toBeCloseTo(1100, 6);
    expect(measureLinearLength(oblique, "bbox-3d").lengthMm).toBeCloseTo(4 / Math.SQRT2 * 1000, 6);

    const onlyGross = piece(5, [
      text("ASSEMBLY_POS", "P5"),
      length("LENGTH_GROSS", "2 000 mm"),
    ], assemblyBox);
    expect(measureLinearLength(onlyGross, "LENGTH_NET").origin).toBe("LENGTH_GROSS");
    expect(measureLinearLength(onlyGross, "LENGTH_NET").lengthMm).toBe(2000);
    expect(measureLinearLength(boce13, "LENGTH_NET").origin).toBe("Bounding box · planta");
  });
});

describe("listagem, agrupamento e CSV", () => {
  const boce14a = piece(13, [text("ASSEMBLY_POS", "BOCE14"), mass("WEIGHT", 31.2)], {
    min: { x: 8, y: 11.2, z: 3.2 },
    max: { x: 10.4, y: 11.32, z: 4.3 },
  });
  const boce14b = piece(14, [text("ASSEMBLY_POS", "BOCE14"), mass("WEIGHT", 31.2)], {
    min: { x: 10.6, y: 11.2, z: 3.2 },
    max: { x: 13, y: 11.32, z: 4.3 },
  });

  it("agrupa dois BOCE14 iguais e soma os metros lineares", () => {
    const table = buildLengthTable([boce13, corrimao, boce14a, boce14b]);
    expect(table.pieceCount).toBe(4);
    expect(table.groupCount).toBe(3);
    expect(table.rows.map((row) => [row.assemblyPos, row.quantity, row.lengthText, row.totalLengthText])).toEqual([
      ["BOCE13", 1, "3,5 m", "3,5 m"],
      ["BOCE13", 1, "3,462 m", "3,462 m"],
      ["BOCE14", 2, "2,4 m", "4,8 m"],
    ]);
    expect(table.totalLengthMm).toBeCloseTo(3500 + 3461.913 + 4800, 6);
    expect(table.totalLengthText).toBe("11,762 m");
    expect(table.totalWeightKg).toBeCloseTo(40.992 + 8.42 + 62.4, 6);
    expect(table.totalCells[1]).toBe("4");
    expect(table.totalCells[7]).toBe("11,762 m");
  });

  it("exporta CSV, ordena e filtra sem perder o total da seleção filtrada", () => {
    const table = buildLengthTable([boce13, corrimao, boce14a, boce14b]);
    const csv = lengthTableToCsv(table);
    expect(csv.startsWith("\uFEFFAssembly_POS;Quantidade;ΔX;ΔY;ΔZ;Origem;Comprimento (m);Comp. total (m);Peso;Peso total\r\n")).toBe(true);
    expect(csv).toContain("BOCE13;1;3,5 m;120 mm;1,1 m;Bounding box · planta;3,5 m;3,5 m;40,992 kg;40,992 kg\r\n");
    expect(csv).toContain("BOCE14;2;");
    expect(csv).toContain("Total · 4 peças;4;;;;;;11,762 m;;");

    const sorted = sortLengthTable(table, 6, "desc");
    expect(sorted.rows[0].assemblyPos).toBe("BOCE13");
    expect(sorted.rows[0].lengthMm).toBeCloseTo(3500, 6);

    const filtered = filterLengthTable(table, "boce14");
    expect(filtered.rows).toHaveLength(1);
    expect(filtered.pieceCount).toBe(2);
    expect(filtered.totalLengthText).toBe("4,8 m");
  });
});
