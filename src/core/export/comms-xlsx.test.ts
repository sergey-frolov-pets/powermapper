import { describe, expect, it } from "vitest";
import { parseZip } from "@/core/files/zip";
import { computeLayout } from "@/core/layout/layout";
import { DEFAULT_STOPS, type Strip } from "@/core/model/strip";
import { parseMermaid } from "@/core/parse/adapter";
import { buildCommsSheet, commsWorkbook } from "@/core/export/comms-xlsx";
import { xlsxText, type XlsxValue } from "@/core/export/xlsx";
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

function zipXml(bytes: Uint8Array, path: string): string {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const entries = parseZip(buffer);
  const file = entries.find((entry) => entry.path === path);
  if (!file) throw new Error(`нет ${path}`);
  return new TextDecoder().decode(file.data);
}

function texts(row: XlsxValue[] | undefined): string[] {
  return (row ?? []).map((cell) => xlsxText(cell));
}

describe("экспорт таблицы коммуникаций в Excel", () => {
  it("ставит коды свойств слева, комментарии справа и цветную легенду на языке приложения", () => {
    const doc = docOf();
    const layout = computeLayout(doc);
    const model = buildCommsSheet(doc, layout, "en")!;
    const headers = model.sheet.rows.find((row) => texts(row).includes("Employee"))!;
    expect(texts(headers).slice(0, model.nameColumn)).toEqual(["Role", "Influence", "Action", "Attitude"]);
    expect(texts(headers).slice(model.nameColumn)).toEqual([
      "Employee",
      "Manager",
      "Contacts",
      "Links",
      "Who contacts",
      "When they contact",
      "Comments",
    ]);
    const anna = model.sheet.rows.find((row) => xlsxText(row[model.nameColumn]) === "Анна Петрова")!;
    expect(anna[0]).toMatchObject({ text: "E", fill: "#e5534b" });
    expect(xlsxText(anna.at(-1))).toBe("ждёт решения");
    const legendAt = model.sheet.rows.findIndex((row) => xlsxText(row[0]) === "Legend");
    expect(legendAt).toBeGreaterThan(model.sheet.rows.findIndex((row) => texts(row).includes("Анна Петрова")));
    expect(xlsxText(model.sheet.rows[legendAt + 1]?.[0])).toBe("Role");
    const endorser = model.sheet.rows.find((row) => xlsxText(row[0]) === "E" && xlsxText(row[1]) === "Endorser");
    expect(endorser?.[0]).toMatchObject({ fill: "#e5534b" });
    const supporter = model.sheet.rows.find((row) => xlsxText(row[1]) === "сторонник");
    expect(supporter?.[0]).toMatchObject({ text: "supporter", fill: "#1a7f37" });
    expect(model.sheet.name).toBe("Communications");
    expect(xlsxText(model.sheet.rows[0]?.[0])).toBe("Company Ромашка");
    expect(model.sheet.merges?.length).toBeGreaterThan(0);
  });

  it("пишет русские заголовки, когда выбран русский", () => {
    const doc = docOf();
    const model = buildCommsSheet(doc, computeLayout(doc), "ru")!;
    const headers = model.sheet.rows.find((row) => texts(row).includes("Сотрудник"))!;
    expect(xlsxText(headers[0])).toBe("Роль");
    expect(xlsxText(headers.at(-1))).toBe("Комментарии");
    expect(model.sheet.rows.some((row) => xlsxText(row[0]) === "Легенда")).toBe(true);
    expect(model.sheet.rows.some((row) => xlsxText(row[0]) === "Без команды")).toBe(true);
  });

  it("кладёт лист в xlsx, даже если таблица на холсте выключена", () => {
    const bytes = commsWorkbook(docOf(), computeLayout(docOf()), "de")!;
    const xml = zipXml(bytes, "xl/worksheets/sheet1.xml");
    const styles = zipXml(bytes, "xl/styles.xml");
    expect(xml).toContain("Kommentare");
    expect(xml).toContain("ждёт решения");
    expect(xml).toContain("Legende");
    expect(xml).toContain(">E<");
    expect(styles).toContain("FFE5534B");
    expect(styles).toContain('wrapText="1"');
    expect(xml).toContain('width="64"');
  });

  it("даёт визави отдельную строку и колонки «кто» и «когда» перед комментариями", () => {
    const doc = docOf();
    doc.people[0]!.counterpart = "Иван, Мария";
    const model = buildCommsSheet(doc, computeLayout(doc), "ru")!;
    const headers = model.sheet.rows.find((row) => texts(row).includes("Сотрудник"))!;
    const comments = texts(headers).indexOf("Комментарии");
    expect(texts(headers).slice(comments - 2, comments + 1)).toEqual([
      "Кто контактирует",
      "Когда контактирует",
      "Комментарии",
    ]);
    const anna = model.sheet.rows.filter((row) => xlsxText(row[model.nameColumn]) === "Анна Петрова");
    expect(anna).toHaveLength(2);
    expect(xlsxText(anna[0]![model.nameColumn + 2])).toBe("Иван");
    expect(xlsxText(anna[1]![model.nameColumn + 2])).toBe("Мария");
    expect(xlsxText(anna[0]!.at(-1))).toBe("ждёт решения");
    expect(xlsxText(anna[0]![comments - 2])).toBe("");
    expect(xlsxText(anna[0]![comments - 1])).toBe("");
  });

  it("берёт код и цвет из полосы, а не вшитую палитру", () => {
    const doc = docOf();
    const role = doc.strip.sections.find((section) => section.field === "role")!;
    const code = role.codes.find((item) => item.code === "E")!;
    code.color = "#123456";
    code.label = "Заказчик";
    const layout = computeLayout(doc);
    const model = buildCommsSheet(doc, layout, "ru")!;
    const anna = model.sheet.rows.find((row) => xlsxText(row[model.nameColumn]) === "Анна Петрова")!;
    expect(anna[0]).toMatchObject({ text: "E", fill: "#123456" });
    const legend = model.sheet.rows.find((row) => xlsxText(row[0]) === "E" && xlsxText(row[1]) === "Заказчик");
    expect(legend?.[0]).toMatchObject({ fill: "#123456" });
    const styles = zipXml(commsWorkbook(doc, layout, "ru")!, "xl/styles.xml");
    expect(styles).toContain("FF123456");
  });

  it("числовая секция в легенде показывает стопы шкалы своим цветом", () => {
    const strip: Strip = {
      counterpart: false,
      sections: [
        {
          id: "score",
          kind: "number",
          label: "Влияние, 0–100",
          field: "influenceScore",
          codes: [],
          min: 0,
          max: 100,
          stops: DEFAULT_STOPS.map((stop) => ({ ...stop })),
        },
      ],
    };
    const doc = docOf();
    doc.strip = strip;
    doc.people[0] = { ...doc.people[0]!, fields: { influenceScore: "80" } };
    const model = buildCommsSheet(doc, computeLayout(doc), "ru")!;
    const headers = model.sheet.rows.find((row) => texts(row).includes("Сотрудник"))!;
    expect(xlsxText(headers[0])).toBe("Влияние, 0–100");
    const anna = model.sheet.rows.find((row) => xlsxText(row[model.nameColumn]) === "Анна Петрова")!;
    expect(xlsxText(anna[0])).toBe("80");
    expect(anna[0]).toMatchObject({ fill: expect.stringMatching(/^#[0-9a-f]{6}$/) });
    expect(model.sheet.rows.some((row) => xlsxText(row[1]) === "Endorser")).toBe(false);
    const zero = model.sheet.rows.find((row) => xlsxText(row[0]) === "0");
    expect(zero?.[0]).toMatchObject({ fill: DEFAULT_STOPS[0]!.color });
  });
});
