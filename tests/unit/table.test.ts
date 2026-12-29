import { describe, expect, it } from "vitest";
import { toCsv } from "../../src/domain/csv";
import { formatNumberPt, formatValue } from "../../src/domain/format";
import { columnsToItems, filterItems, toInquiredObject } from "../../src/domain/properties";
import { DEFAULT_TABLE_SORT, inquiryTableToCsv, parseLocaleNumber, parseQuantity, sortInquiryTable, sumQuantities, buildInquiryTable, objectTableLabel } from "../../src/domain/table";
import { PropertyType, type InquiredObject, type Property, type RawObject } from "../../src/domain/types";

const SCREENSHOT_LENGTHS_MM = [
  3999.565,
  1130.121,
  1219.391,
  3881.5,
  354.379,
  104.022,
  3152.765,
  3152.765,
  285.931,
  2441.503,
];

function piece(title: string, conjunto: string, weight: number, area: string): InquiredObject {
  const raw: RawObject = {
    id: title.length,
    properties: [
      {
        name: "Identificação",
        properties: [
          { name: "Nome", type: PropertyType.StringValue, value: title },
          { name: "Conjunto", type: PropertyType.StringValue, value: conjunto },
        ],
      },
      {
        name: "Quantidades",
        properties: [
          { name: "Peso", type: PropertyType.MassMeasure, value: weight },
          { name: "Área", type: PropertyType.StringValue, value: area },
        ],
      },
    ],
  };
  return toInquiredObject("m", raw, null);
}

describe("quantidades", () => {
  it("lê números em pt, fr e en e conserva a unidade", () => {
    expect(parseLocaleNumber("1 234,5")).toBe(1234.5);
    expect(parseLocaleNumber("1.234,5")).toBe(1234.5);
    expect(parseLocaleNumber("1,234.5")).toBe(1234.5);
    expect(parseLocaleNumber("1.234")).toBe(1234);
    expect(parseLocaleNumber("1.5")).toBe(1.5);
    expect(parseLocaleNumber("1,234,567")).toBe(1234567);
    expect(parseLocaleNumber("354,379")).toBe(354.379);
    expect(parseLocaleNumber("1,234")).toBe(1.234);
    expect(parseLocaleNumber("0,125")).toBe(0.125);
    expect(parseLocaleNumber("1\u00a0234,567")).toBe(1234.567);
    expect(parseLocaleNumber("1\u202f234,567")).toBe(1234.567);
    expect(parseQuantity("615,9 kg")).toEqual({ value: 615.9, unit: "kg" });
    expect(parseQuantity("1,5 t")).toEqual({ value: 1.5, unit: "t" });
    expect(parseQuantity("2,45 m²")).toEqual({ value: 2.45, unit: "m²" });
    expect(parseQuantity("4.8 m3")).toEqual({ value: 4.8, unit: "m³" });
    expect(parseQuantity("6 m")).toEqual({ value: 6, unit: "m" });
    expect(parseQuantity("354,379 mm")).toEqual({ value: 354.379, unit: "mm" });
    expect(parseQuantity("3\u00a0999,565 mm")).toEqual({ value: 3999.565, unit: "mm" });
    expect(parseQuantity("PT20")).toBeNull();
    expect(parseQuantity("S275JR")).toBeNull();
  });

  it("relê o número que a tabela formata em pt-PT", () => {
    for (const value of [...SCREENSHOT_LENGTHS_MM, 1.234, 12.345, 0.125, 999.999, 1000]) {
      expect(parseLocaleNumber(formatNumberPt(value))).toBe(value);
      expect(parseQuantity(formatValue({ name: "LENGTH_NET", type: PropertyType.LengthMeasure, value }, true)))
        .toEqual({ value, unit: "mm" });
    }
  });

  it("soma a mesma unidade e converte kg com t", () => {
    expect(sumQuantities([
      parseQuantity("253,8 kg"),
      parseQuantity("163,8 kg"),
    ])).toBe("417,6 kg");
    expect(sumQuantities([
      parseQuantity("2,45 m²"),
      parseQuantity("1,55 m²"),
    ])).toBe("4 m²");
    expect(sumQuantities([
      parseQuantity("500 kg"),
      parseQuantity("1,5 t"),
    ])).toBe("2 t");
    expect(sumQuantities([parseQuantity("HEA200"), null])).toBe("—");
    expect(sumQuantities([
      parseQuantity("354,379 mm"),
      parseQuantity("104,022 mm"),
      parseQuantity("285,931 mm"),
    ])).toBe("744,332 mm");
    expect(sumQuantities([
      parseQuantity("1 m"),
      parseQuantity("500 mm"),
    ])).toBe("1,5 m");
    expect(sumQuantities([
      parseQuantity("1,5 t"),
      parseQuantity("250 kg"),
      null,
    ])).toBe("1,75 t");
  });
});

describe("tabela por peça", () => {
  it("põe uma linha por objeto, identifica o conjunto e totaliza o peso", () => {
    const objects = [piece("Viga V1", "ZSCA11-0", 253.8, "3,72 m²"), piece("Pilar P1", "ZSCA10-0", 163.8, "1,84 m²")];
    const columns = columnsToItems([
      { field: "Quantidades.Peso", label: "Peso" },
      { field: "Quantidades.Área", label: "Área" },
    ]);
    const table = buildInquiryTable(objects, columns, true);
    expect(table.rows.map((row) => row.label)).toEqual(["Viga V1 · ZSCA11-0", "Pilar P1 · ZSCA10-0"]);
    expect(objectTableLabel(objects[0])).toBe("Viga V1 · ZSCA11-0");
    expect(table.totalLabel).toBe("2 peças");
    expect(table.totalCells[0]).toBe("417,6 kg");
    expect(table.totalCells[1]).toBe("5,56 m²");
    const sorted = sortInquiryTable(table, 2, "asc");
    expect(sorted.rows[0].label).toContain("Pilar");
    const csv = toCsv(objects, columns, true);
    expect(csv.startsWith("\uFEFFPeça;Quantidade;Peso;Área\r\n")).toBe(true);
    expect(csv).toContain("Total · 2 peças;2;417,6 kg;5,56 m²\r\n");
  });

  it("agrupa a mesma referência, conta as peças e ordena pela primeira propriedade", () => {
    const objects = [
      piece("PROFIL L", "00-5551-2000", 42.1, "1 m²"),
      piece("PROFIL L", "00-5550-2032", 84.7, "2 m²"),
      piece("PROFIL L", "00-5551-2000", 42.1, "1 m²"),
      piece("PROFIL L", "00-5550-2020", 97.3, "3 m²"),
      piece("PROFIL L", "00-5551-2000", 42.1, "1 m²"),
    ];
    const columns = columnsToItems([
      { field: "Identificação.Conjunto", label: "Conjunto" },
      { field: "Quantidades.Peso", label: "Peso" },
    ]);
    const table = sortInquiryTable(
      buildInquiryTable(objects, columns, true), DEFAULT_TABLE_SORT.index, DEFAULT_TABLE_SORT.direction,
    );
    expect(table.rows.map((row) => [row.quantity, ...row.cells])).toEqual([
      [1, "00-5550-2020", "97,3 kg"],
      [1, "00-5550-2032", "84,7 kg"],
      [3, "00-5551-2000", "42,1 kg"],
    ]);
    expect(table.totalQuantity).toBe(5);
    expect(table.totalLabel).toBe("5 peças");
    expect(table.totalCells).toEqual(["", "308,3 kg"]);
    const csv = inquiryTableToCsv(table);
    expect(csv).toContain("PROFIL L · 00-5551-2000;3;00-5551-2000;42,1 kg\r\n");
    expect(csv).toContain("Total · 5 peças;5;;308,3 kg\r\n");
    expect(sortInquiryTable(table, 1, "desc").rows[0].quantity).toBe(3);
  });

  it("separa a mesma referência quando os valores diferem", () => {
    const objects = [
      piece("Viga", "V1", 10, "1 m²"), piece("Viga", "V1", 12, "1 m²"), piece("Viga", "V1", 10, "1 m²"),
    ];
    const columns = columnsToItems([{ field: "Quantidades.Peso", label: "Peso" }]);
    const table = buildInquiryTable(objects, columns, true);
    expect(table.rows.map((row) => [row.quantity, row.cells[0]])).toEqual([[2, "10 kg"], [1, "12 kg"]]);
    expect(table.totalCells).toEqual(["32 kg"]);
  });

  it("soma os dez LENGTH_NET da captura e exporta o mesmo total no CSV", () => {
    const objects = SCREENSHOT_LENGTHS_MM.map((length, index) => viga(index + 1, length));
    const columns = columnsToItems([{ field: "Quantidades.LENGTH_NET", label: "LENGTH_NET" }]);
    const table = buildInquiryTable(objects, columns, true);
    expect(table.rows.map((row) => row.cells[0])).toEqual([
      "3\u00a0999,565 mm",
      "1\u00a0130,121 mm",
      "1\u00a0219,391 mm",
      "3\u00a0881,5 mm",
      "354,379 mm",
      "104,022 mm",
      "3\u00a0152,765 mm",
      "285,931 mm",
      "2\u00a0441,503 mm",
    ]);
    expect(table.rows.map((row) => row.quantity)).toEqual([1, 1, 1, 1, 1, 1, 2, 1, 1]);
    expect(table.totalLabel).toBe("10 peças");
    expect(table.totalCells).toEqual(["19\u00a0721,942 mm"]);
    const csv = toCsv(objects, columns, true);
    expect(csv).toContain("Total · 10 peças;10;19\u00a0721,942 mm\r\n");
    const sorted = sortInquiryTable(table, 2, "asc");
    expect(sorted.rows.map((row) => row.cells[0])).toEqual([
      "104,022 mm",
      "285,931 mm",
      "354,379 mm",
      "1\u00a0130,121 mm",
      "1\u00a0219,391 mm",
      "2\u00a0441,503 mm",
      "3\u00a0152,765 mm",
      "3\u00a0881,5 mm",
      "3\u00a0999,565 mm",
    ]);
    expect(sorted.totalCells).toEqual(["19\u00a0721,942 mm"]);
  });

  it("soma unidades mistas, ignora valores em falta e respeita o filtro de colunas", () => {
    const objects = [
      viga(1, 354.379, { peso: 12.5, comprimentoTexto: "1,5 m" }),
      viga(2, 104.022, { peso: null, comprimentoTexto: "500 mm" }),
      viga(3, null, { peso: 0.125, comprimentoTexto: "—" }),
    ];
    const columns = columnsToItems([
      { field: "Quantidades.LENGTH_NET", label: "LENGTH_NET" },
      { field: "Quantidades.Peso", label: "Peso" },
      { field: "Quantidades.ComprimentoTexto", label: "ComprimentoTexto" },
      { field: "Identificação.Nome", label: "Nome" },
    ]);
    const table = buildInquiryTable(objects, columns, true);
    expect(table.rows[2].cells[0]).toBe("—");
    expect(table.totalCells[0]).toBe("458,401 mm");
    expect(table.totalCells[1]).toBe("12,625 kg");
    expect(table.totalCells[2]).toBe("2 m");
    expect(table.totalCells[3]).toBe("");

    const filtered = filterItems(columns, objects, "length_net", true);
    expect(filtered.map((item) => item.label)).toEqual(["LENGTH_NET"]);
    const filteredTable = buildInquiryTable(objects, filtered, true);
    expect(filteredTable.totalLabel).toBe("3 peças");
    expect(filteredTable.totalCells).toEqual(["458,401 mm"]);
    expect(toCsv(objects, filtered, true)).toContain("Total · 3 peças;3;458,401 mm\r\n");
  });
});

function viga(
  id: number,
  length: number | null,
  extra: { peso?: number | null; comprimentoTexto?: string } = {},
): InquiredObject {
  const quantities: Property[] = [
    { name: "LENGTH_NET", type: PropertyType.LengthMeasure, value: length },
  ];
  if (extra.peso !== undefined) {
    quantities.push({ name: "Peso", type: PropertyType.MassMeasure, value: extra.peso });
  }
  if (extra.comprimentoTexto !== undefined) {
    quantities.push({ name: "ComprimentoTexto", type: PropertyType.StringValue, value: extra.comprimentoTexto });
  }
  const raw: RawObject = {
    id,
    class: "IfcBeam",
    product: { name: "VIGA" },
    properties: [
      { name: "Identificação", properties: [{ name: "Nome", type: PropertyType.StringValue, value: "VIGA" }] },
      { name: "Quantidades", properties: quantities },
    ],
  };
  return toInquiredObject("m", raw, null);
}
