import { describe, expect, it } from "vitest";
import {
  areaTableToCsv,
  buildAreaTable,
  filterAreaTable,
  measureAreaRow,
  parseAreaNumber,
  parseMeasured,
  planAreaM2,
  sortAreaTable,
} from "../../src/domain/area";
import { toInquiredObject } from "../../src/domain/properties";
import { PropertyType, type InquiredObject, type Property, type RawObject } from "../../src/domain/types";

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

function piece(id: number, properties: Property[], title?: string): InquiredObject {
  const raw: RawObject = {
    id,
    class: "IfcPlate",
    product: title ? { name: title } : undefined,
    properties: [{ name: "IFCREAM", properties }],
  };
  return toInquiredObject("m", raw, null);
}

const grating = piece(1, [
  text("ASSEMBLY_POS", "CACD2"),
  text("PART_POS", "CACD/2"),
  text("PROFILE", "CHAPA30X1305"),
  text("MATERIAL", "GRATING 30X3"),
  length("HEIGHT", 1305),
  length("WIDTH", 30),
  length("LENGTH_NET", 1457.49),
  mass("WEIGHT", "0,05 t"),
  mass("WEIGHT_NET", "0,05 t"),
]);

const cladding = piece(2, [
  text("ASSEMBLY_POS", "C001"),
  text("LAYER", "REVESTIMENTOS"),
  text("PROFILE", "P0-272-30-0.6"),
  length("HEIGHT", "30,1 mm"),
  length("WIDTH", "616,1 mm"),
  length("LENGTH_GROSS", "7 530,45 mm"),
  length("LENGTH_NET", "7 530,58 mm"),
  mass("WEIGHT", "0,05 t"),
  mass("WEIGHT_NET", "0,02 t"),
]);

describe("leitura pt-PT e unidades", () => {
  it("lê milhares com espaço e vírgula decimal", () => {
    expect(parseAreaNumber("1 305")).toBe(1305);
    expect(parseAreaNumber("1\u00a0457,49")).toBe(1457.49);
    expect(parseAreaNumber("1,902")).toBe(1.902);
    expect(parseAreaNumber("4,6395")).toBe(4.6395);
    expect(parseAreaNumber("1.305")).toBe(1.305);
    expect(parseMeasured("616,1 mm")).toEqual({ value: 616.1, unit: "mm" });
    expect(parseMeasured("0,05 t")).toEqual({ value: 0.05, unit: "t" });
    expect(parseMeasured("50 kg")).toEqual({ value: 50, unit: "kg" });
  });

  it("converte mm, cm e m para a área em planta", () => {
    expect(planAreaM2(1305, 1457.49)).toBeCloseTo(1.90202445, 8);
    expect(planAreaM2(616.1, 7530.45)).toBeCloseTo(4.639510245, 8);
  });
});

describe("grelha e revestimento", () => {
  it("usa HEIGHT como largura útil da grelha e LENGTH_NET", () => {
    const row = measureAreaRow(grating);
    expect(row.assemblyPos).toBe("CACD2");
    expect(row.widthMm).toBe(1305);
    expect(row.lengthMm).toBe(1457.49);
    expect(row.areaM2).toBeCloseTo(1.902, 3);
    expect(row.weightKg).toBeCloseTo(50, 6);
    expect(row.widthText).toBe("1\u00a0305 mm");
    expect(row.lengthText).toBe("1\u00a0457,49 mm");
    expect(row.areaText).toBe("1,902 m²");
  });

  it("usa WIDTH como largura útil do revestimento e LENGTH_GROSS quando pedido", () => {
    const row = measureAreaRow(cladding, {
      widthSource: "auto",
      lengthSource: "LENGTH_GROSS",
      weightSource: "WEIGHT",
    });
    expect(row.assemblyPos).toBe("C001");
    expect(row.widthMm).toBe(616.1);
    expect(row.lengthMm).toBe(7530.45);
    expect(row.areaM2).toBeCloseTo(4.6395, 4);
    expect(row.weightKg).toBeCloseTo(50, 6);
    expect(row.widthText).toBe("616,1 mm");
    expect(row.lengthText).toBe("7\u00a0530,45 mm");
  });

  it("no modo automático escolhe o maior entre WIDTH e HEIGHT", () => {
    expect(measureAreaRow(grating).widthMm).toBe(1305);
    expect(measureAreaRow(cladding).widthMm).toBe(616.1);
    expect(measureAreaRow(grating, { widthSource: "WIDTH", lengthSource: "LENGTH_NET", weightSource: "WEIGHT" }).widthMm).toBe(30);
    expect(measureAreaRow(cladding, { widthSource: "HEIGHT", lengthSource: "LENGTH_GROSS", weightSource: "WEIGHT" }).widthMm).toBe(30.1);
  });
});

describe("totais, omissões e CSV", () => {
  it("soma áreas em m² e pesos com unidades misturadas", () => {
    const mixed = piece(3, [
      text("PART_POS", "CH3"),
      length("WIDTH", "1,2 m"),
      length("HEIGHT", "2 cm"),
      length("LENGTH_NET", "250 cm"),
      mass("WEIGHT", 25),
    ]);
    const missing = piece(4, [text("PROFILE", "SEM MEDIDAS")], "Peça sem medidas");
    const table = buildAreaTable([grating, cladding, mixed, missing], {
      widthSource: "auto",
      lengthSource: "LENGTH_NET",
      weightSource: "WEIGHT",
    });
    expect(table.pieceCount).toBe(4);
    expect(table.rows[1].lengthMm).toBe(7530.58);
    expect(table.rows[2].assemblyPos).toBe("CH3");
    expect(table.rows[2].widthMm).toBe(1200);
    expect(table.rows[2].lengthMm).toBe(2500);
    expect(table.rows[2].areaM2).toBeCloseTo(3, 8);
    expect(table.rows[2].weightKg).toBe(25);
    expect(table.rows[3].assemblyPos).toBe("Peça sem medidas");
    expect(table.rows[3].areaM2).toBeNull();
    const expectedArea = 1.305 * 1.45749 + 0.6161 * 7.53058 + 3;
    expect(table.totalAreaM2).toBeCloseTo(expectedArea, 8);
    expect(table.totalWeightKg).toBeCloseTo(125, 6);
    expect(table.totalAreaText).toMatch(/m²$/);
    expect(table.totalWeightText).toBe("125 kg");
  });

  it("cai para WEIGHT_NET e para o comprimento em falta", () => {
    const onlyNetWeight = piece(5, [
      text("ASSEMBLY_POS", "P5"),
      length("WIDTH", 1000),
      length("HEIGHT", 10),
      length("LENGTH_GROSS", 2000),
      mass("WEIGHT_NET", "1,5 t"),
    ]);
    const row = measureAreaRow(onlyNetWeight);
    expect(row.lengthMm).toBe(2000);
    expect(row.weightKg).toBe(1500);
    expect(row.areaM2).toBeCloseTo(2, 8);
    expect(row.weightText).toBe("1,5 t");
  });

  it("exporta as colunas pedidas, o total e o BOM UTF-8", () => {
    const table = buildAreaTable([grating, cladding], {
      widthSource: "auto",
      lengthSource: "LENGTH_GROSS",
      weightSource: "WEIGHT",
    });
    const csv = areaTableToCsv(table);
    expect(csv.startsWith("\uFEFFAssembly_POS;Quantidade;Width;Length;Área;Área total;Peso;Peso total\r\n")).toBe(true);
    expect(csv).toContain("CACD2;1;1\u00a0305 mm;1\u00a0457,49 mm;1,902 m²;1,902 m²;50 kg;50 kg\r\n");
    expect(csv).toContain("C001;1;616,1 mm;7\u00a0530,45 mm;4,64 m²;4,64 m²;50 kg;50 kg\r\n");
    const totalArea = 1.305 * 1.45749 + 0.6161 * 7.53045;
    expect(table.totalAreaM2).toBeCloseTo(totalArea, 8);
    expect(csv).toContain(`Total · 2 peças;2;;;;${table.totalAreaText};;100 kg\r\n`);
  });

  it("ordena e filtra as linhas sem perder o total numérico", () => {
    const table = buildAreaTable([cladding, grating]);
    const sorted = sortAreaTable(table, 4, "desc");
    expect(sorted.rows[0].assemblyPos).toBe("C001");
    const filtered = filterAreaTable(table, "cacd2");
    expect(filtered.rows).toHaveLength(1);
    expect(filtered.pieceCount).toBe(1);
    expect(filtered.totalAreaM2).toBeCloseTo(1.90202445, 8);
  });
});

function gratingCopy(
  id: number,
  assemblyPos: string,
  height: number,
  lengthNet: number,
  weightKg: number,
  extra: Property[] = [],
): InquiredObject {
  return piece(id, [
    ...(assemblyPos ? [text("ASSEMBLY_POS", assemblyPos)] : []),
    length("HEIGHT", height),
    length("WIDTH", 30),
    length("LENGTH_NET", lengthNet),
    mass("WEIGHT", weightKg),
    ...extra,
  ]);
}

describe("agrupamento de peças iguais", () => {
  const cacd2 = gratingCopy(201, "CACD2", 1305.004, 1457.494, 50.606);
  const cacd1 = Array.from({ length: 12 }, (_, index) => gratingCopy(202 + index, "CACD1", 800.005, 275, 6.133));

  it("agrupa 1× CACD2 e 12× CACD1 e soma quantidade, área e peso", () => {
    const table = buildAreaTable([cacd2, ...cacd1]);
    expect(table.pieceCount).toBe(13);
    expect(table.groupCount).toBe(2);
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0].assemblyPos).toBe("CACD2");
    expect(table.rows[0].quantity).toBe(1);
    expect(table.rows[0].widthText).toBe("1\u00a0305,004 mm");
    expect(table.rows[0].lengthText).toBe("1\u00a0457,494 mm");
    expect(table.rows[0].areaText).toBe("1,902 m²");
    expect(table.rows[0].weightText).toBe("50,606 kg");
    expect(table.rows[1].assemblyPos).toBe("CACD1");
    expect(table.rows[1].quantity).toBe(12);
    expect(table.rows[1].quantityText).toBe("12");
    expect(table.rows[1].widthText).toBe("800,005 mm");
    expect(table.rows[1].lengthText).toBe("275 mm");
    expect(table.rows[1].areaText).toBe("0,22 m²");
    expect(table.rows[1].totalAreaText).toBe("2,64 m²");
    expect(table.rows[1].weightText).toBe("6,133 kg");
    expect(table.rows[1].totalWeightText).toBe("73,596 kg");
    expect(table.totalAreaM2).toBeCloseTo(4.542052, 6);
    expect(table.totalWeightKg).toBeCloseTo(124.202, 6);
    expect(table.totalAreaText).toBe("4,542 m²");
    expect(table.totalWeightText).toBe("124,202 kg");
    expect(table.totalCells[1]).toBe("13");
    expect(table.totalCells[5]).toBe("4,542 m²");
    expect(table.totalCells[7]).toBe("124,202 kg");
  });

  it("não agrupa o mesmo Assembly_POS com Width ou Length diferentes", () => {
    const otherLength = gratingCopy(214, "CACD1", 800.005, 300, 6.7);
    const otherWidth = gratingCopy(215, "CACD1", 900, 275, 7);
    const table = buildAreaTable([cacd1[0], cacd1[1], otherLength, otherWidth]);
    expect(table.rows).toHaveLength(3);
    expect(table.rows.map((row) => [row.assemblyPos, row.quantity, row.widthMm, row.lengthMm])).toEqual([
      ["CACD1", 2, 800.005, 275],
      ["CACD1", 1, 800.005, 300],
      ["CACD1", 1, 900, 275],
    ]);
    expect(table.pieceCount).toBe(4);
  });

  it("agrupa ruído de vírgula flutuante e trata Assembly_POS vazio", () => {
    const noisy = gratingCopy(301, "CACD1", 800.0050004, 275.0000002, 6.133);
    const grouped = buildAreaTable([cacd1[0], noisy]);
    expect(grouped.rows).toHaveLength(1);
    expect(grouped.rows[0].quantity).toBe(2);

    const untitledA = piece(401, [
      text("PART_POS", "CH-A"),
      length("HEIGHT", 100),
      length("WIDTH", 20),
      length("LENGTH_NET", 200),
      mass("WEIGHT", 1),
    ], "  ");
    const untitledB = piece(402, [
      text("PART_POS", "CH-A"),
      length("HEIGHT", 100),
      length("WIDTH", 20),
      length("LENGTH_NET", 200),
      mass("WEIGHT", 1),
    ], "  ");
    const untitledC = piece(403, [
      text("PART_POS", "CH-B"),
      length("HEIGHT", 100),
      length("WIDTH", 20),
      length("LENGTH_NET", 200),
      mass("WEIGHT", 1),
    ], "  ");
    const emptyPos = buildAreaTable([untitledA, untitledB, untitledC]);
    expect(emptyPos.rows.map((row) => [row.assemblyPos, row.quantity])).toEqual([
      ["CH-A", 2],
      ["CH-B", 1],
    ]);
  });

  it("volta a agrupar quando muda a origem da largura", () => {
    const left = piece(501, [
      text("ASSEMBLY_POS", "PX"),
      length("WIDTH", 100),
      length("HEIGHT", 200),
      length("LENGTH_NET", 300),
      mass("WEIGHT", 4),
    ]);
    const right = piece(502, [
      text("ASSEMBLY_POS", "PX"),
      length("WIDTH", 100),
      length("HEIGHT", 250),
      length("LENGTH_NET", 300),
      mass("WEIGHT", 5),
    ]);
    const automatic = buildAreaTable([left, right]);
    expect(automatic.rows).toHaveLength(2);
    const byWidth = buildAreaTable([left, right], {
      widthSource: "WIDTH",
      lengthSource: "LENGTH_NET",
      weightSource: "WEIGHT",
    });
    expect(byWidth.rows).toHaveLength(1);
    expect(byWidth.rows[0].quantity).toBe(2);
    expect(byWidth.rows[0].widthMm).toBe(100);
    expect(byWidth.rows[0].totalWeightKg).toBe(9);
  });

  it("exporta o agrupamento, ordena por quantidade e filtra", () => {
    const table = buildAreaTable([cacd2, ...cacd1]);
    const csv = areaTableToCsv(table);
    expect(csv).toContain("CACD1;12;800,005 mm;275 mm;0,22 m²;2,64 m²;6,133 kg;73,596 kg\r\n");
    expect(csv).toContain("Total · 13 peças;13;;;;4,542 m²;;124,202 kg\r\n");

    const byQty = sortAreaTable(table, 1, "desc");
    expect(byQty.rows[0].assemblyPos).toBe("CACD1");
    expect(byQty.rows[0].quantity).toBe(12);

    const filtered = filterAreaTable(table, "cacd1");
    expect(filtered.rows).toHaveLength(1);
    expect(filtered.pieceCount).toBe(12);
    expect(filtered.totalAreaText).toBe("2,64 m²");
    expect(filtered.totalWeightText).toBe("73,596 kg");
  });
});
