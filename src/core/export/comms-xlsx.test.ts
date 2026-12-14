import { describe, expect, it } from "vitest";
import { parseZip } from "@/core/files/zip";
import { computeLayout } from "@/core/layout/layout";
import { parseMermaid } from "@/core/parse/adapter";
import { buildCommsSheet, commsWorkbook } from "@/core/export/comms-xlsx";
import type { PowerMapDoc } from "@/core/model/doc";

const SRC = `
powermap
title Связи
company Ромашка
legend on
link supporter color=#1a7f37 style=solid label=сторонник
team eng "Инженерия"
ceo [Анна Петрова|CEO] role=E influence=L action=U attitude=+ gender=f
cto [Борис Ким|CTO] role=D influence=L action=U attitude=+ gender=m team=eng
ceo -> cto
comms off
`;

function docOf(): PowerMapDoc {
  const parsed = parseMermaid(SRC);
  if (!parsed.ok || !parsed.doc) throw new Error("parse");
  const doc = parsed.doc;
  doc.people[0]!.notes = "ждёт решения";
  return doc;
}

function sheetXml(bytes: Uint8Array): string {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const entries = parseZip(buffer);
  const sheet = entries.find((entry) => entry.path === "xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("нет листа");
  return new TextDecoder().decode(sheet.data);
}

describe("экспорт таблицы коммуникаций в Excel", () => {
  it("ставит свойства слева, комментарии справа и легенду под таблицей на языке приложения", () => {
    const doc = docOf();
    const layout = computeLayout(doc);
    const model = buildCommsSheet(doc, layout, "en")!;
    const headers = model.sheet.rows.find((row) => row.includes("Employee"))!;
    expect(headers.slice(0, model.nameColumn)).toEqual(["Role", "Influence", "Action", "Attitude"]);
    expect(headers.slice(model.nameColumn)).toEqual(["Employee", "Manager", "Contacts", "Links", "Comments"]);
    const anna = model.sheet.rows.find((row) => row[model.nameColumn] === "Анна Петрова")!;
    expect(anna[0]).toBe("Endorser");
    expect(anna.at(-1)).toBe("ждёт решения");
    const legendAt = model.sheet.rows.findIndex((row) => row[0] === "Legend");
    expect(legendAt).toBeGreaterThan(model.sheet.rows.findIndex((row) => row.includes("Анна Петрова")));
    expect(model.sheet.rows[legendAt + 1]?.[0]).toBe("Roles");
    expect(model.sheet.rows[legendAt + 1]).toContain("E — Endorser");
    expect(model.sheet.rows.some((row) => row[0] === "Links" && row.includes("сторонник"))).toBe(true);
    expect(model.sheet.name).toBe("Communications");
    expect(model.sheet.rows[0]?.[0]).toBe("Company Ромашка");
  });

  it("пишет русские заголовки, когда выбран русский", () => {
    const doc = docOf();
    const model = buildCommsSheet(doc, computeLayout(doc), "ru")!;
    const headers = model.sheet.rows.find((row) => row.includes("Сотрудник"))!;
    expect(headers[0]).toBe("Роль");
    expect(headers.at(-1)).toBe("Комментарии");
    expect(model.sheet.rows.some((row) => row[0] === "Легенда")).toBe(true);
    expect(model.sheet.rows.some((row) => row[0] === "Без команды")).toBe(true);
  });

  it("кладёт лист в xlsx, даже если таблица на холсте выключена", () => {
    const bytes = commsWorkbook(docOf(), computeLayout(docOf()), "de")!;
    const xml = sheetXml(bytes);
    expect(xml).toContain("Kommentare");
    expect(xml).toContain("ждёт решения");
    expect(xml).toContain("Legende");
  });
});
