import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  buildSheetPreview,
  listSheetInfo,
  loadCsvWorkbook,
  loadWorkbook,
  normalizeSheetRows,
  workbookFromSheets,
} from "./spreadsheet";

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, "../../../tests/fixtures");

describe("normalizeSheetRows", () => {
  it("приводит числа и null к строкам", () => {
    expect(normalizeSheetRows([["a", 1, null, true]])).toEqual([["a", "1", "", "TRUE"]]);
  });
});

describe("loadCsvWorkbook", () => {
  it("один лист CSV", () => {
    const text = readFileSync(join(fixtures, "people-template.csv"), "utf8");
    const book = loadCsvWorkbook(text, "people-template.csv");
    expect(book.kind).toBe("csv");
    expect(book.sheets).toHaveLength(1);
    expect(book.sheets[0]?.name).toBe("CSV");
    expect(listSheetInfo(book)[0]).toMatchObject({ rowCount: 4, colCount: 8 });
  });
});

describe("loadWorkbook xlsx", () => {
  it("читает оба листа шаблона", async () => {
    const buf = readFileSync(join(fixtures, "people-template.xlsx"));
    const book = await loadWorkbook(buf, "people-template.xlsx");
    expect(book.kind).toBe("xlsx");
    expect(book.sheets.map((s) => s.name)).toEqual(["Люди", "Схема"]);
    expect(book.sheets[0]?.rows[0]?.[0]).toBe("id");
    expect(book.sheets[0]?.rows[1]?.[1]).toBe("Иванов");
  });

  it("csv по расширению имени", async () => {
    const buf = readFileSync(join(fixtures, "people-template.csv"));
    const book = await loadWorkbook(buf, "people.csv");
    expect(book.kind).toBe("csv");
    expect(book.sheets[0]?.rows[1]?.[0]).toBe("p1");
  });
});

describe("buildSheetPreview", () => {
  it("режет по диапазону и помечает усечение", () => {
    const rows = Array.from({ length: 50 }, (_, i) => [`r${i}`, `v${i}`]);
    const book = workbookFromSheets("t.xlsx", [{ name: "S", rows }]);
    const preview = buildSheetPreview(book, "S", "A1:B50", 10);
    expect(preview.totalRows).toBe(50);
    expect(preview.rows).toHaveLength(10);
    expect(preview.truncated).toBe(true);
    expect(preview.rows[0]).toEqual(["r0", "v0"]);
  });

  it("весь лист без rangeText", () => {
    const book = workbookFromSheets("t.xlsx", [
      {
        name: "S",
        rows: [
          ["a", "b"],
          ["1", "2"],
        ],
      },
    ]);
    const preview = buildSheetPreview(book, "S");
    expect(preview.totalRows).toBe(2);
    expect(preview.totalCols).toBe(2);
    expect(preview.truncated).toBe(false);
  });
});
