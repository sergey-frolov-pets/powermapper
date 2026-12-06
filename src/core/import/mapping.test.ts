import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "./csv";
import { suggestMapping } from "./fields";
import { buildDocFromMapping, importSheetToDoc, mapSheetRows } from "./mapping";
import { loadWorkbook } from "./spreadsheet";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "../../../tests/fixtures");

describe("mapSheetRows", () => {
  it("маппит CSV-шаблон в людей", () => {
    const rows = parseCsv(readFileSync(join(fixtures, "people-template.csv"), "utf8"));
    const result = mapSheetRows(rows);
    expect(result.people).toHaveLength(3);
    expect(result.people[0]?.person).toMatchObject({
      id: "p1",
      name: "Иванов",
      title: "CEO",
      role: "E",
      influence: "L",
      team: "hq",
    });
    expect(result.people[0]?.person.fields?.photo).toBe("ivanov.jpg");
    expect(result.people[2]?.person.name).toBe("Сидоров, А.");
  });

  it("пишет warning на неизвестный enum", () => {
    const rows = [
      ["id", "name", "role"],
      ["a1", "Анна", "wizard"],
    ];
    const result = mapSheetRows(rows);
    expect(result.people).toHaveLength(1);
    expect(result.people[0]?.person.role).toBeUndefined();
    expect(result.issues.some((i) => i.field === "role" && i.level === "warning")).toBe(true);
  });

  it("пропускает дубликаты id", () => {
    const rows = [
      ["id", "name"],
      ["x", "Один"],
      ["x", "Два"],
    ];
    const result = mapSheetRows(rows);
    expect(result.people).toHaveLength(1);
    expect(result.issues.some((i) => /Дубликат/.test(i.message))).toBe(true);
  });
});

describe("buildDocFromMapping", () => {
  it("собирает команды и reports/influence", () => {
    const rows = [
      ["id", "name", "team", "reports_to", "link_to", "link_type", "link_label"],
      ["ceo", "Шеф", "hq", "", "cfo", "supporter", "бюджет"],
      ["cfo", "Фин", "hq", "ceo", "", "", ""],
    ];
    const mapped = mapSheetRows(rows);
    const { doc, issues } = buildDocFromMapping(mapped, { title: "Тест" });
    expect(doc.meta.title).toBe("Тест");
    expect(doc.people.map((p) => p.id)).toEqual(["ceo", "cfo"]);
    expect(doc.teams).toEqual([{ id: "hq", label: "hq" }]);
    expect(doc.relations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ from: "ceo", to: "cfo", kind: "reports" }),
        expect.objectContaining({
          from: "ceo",
          to: "cfo",
          kind: "influence",
          linkType: "supporter",
          label: "бюджет",
        }),
      ]),
    );
    expect(issues.filter((i) => i.level === "error")).toHaveLength(0);
  });
});

describe("importSheetToDoc + xlsx", () => {
  it("xlsx Люди → документ", async () => {
    const book = await loadWorkbook(
      readFileSync(join(fixtures, "people-template.xlsx")),
      "people-template.xlsx",
    );
    const sheet = book.sheets.find((s) => s.name === "Люди");
    expect(sheet).toBeTruthy();
    const { doc, result } = importSheetToDoc(sheet!.rows, suggestMapping(sheet!.rows[0] ?? []));
    expect(result.people.length).toBeGreaterThanOrEqual(2);
    expect(doc.people[0]?.name).toBe("Иванов");
  });
});
