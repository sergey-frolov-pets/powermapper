import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout, type LayoutResult } from "@/core/layout/layout";
import { buildComms, commsRows } from "@/core/render/comms";
import { renderSvg } from "@/core/render/svg";
import { THEMES } from "@/core/theme";
import type { PowerMapDoc } from "@/core/model/doc";

const SRC = `
powermap
title Связи
company Ромашка
legend on
link supporter color=#1a7f37 style=solid label=сторонник
link mentor color=#0969da style=solid label=наставник
team eng "Инженерия"
team sales "Продажи"
ceo [Анна Петрова|CEO] role=E influence=L action=U attitude=+ gender=f
cto [Борис Ким|CTO] role=D influence=L action=U attitude=+ gender=m team=eng
dev [Вера Соколова|Разработчик] role=U influence=S action=M attitude=+ gender=f team=eng counterpart="Анна Петрова, Борис Ким"
sales [Глеб Орлов|Продажи] role=D influence=M action=S attitude=0 gender=m team=sales
ceo -> cto
cto -> dev
cto -supporter-> sales
dev -mentor-> cto label="наставничество"
comms on
`;

function build(): { doc: PowerMapDoc; layout: LayoutResult } {
  const parsed = parseMermaid(SRC);
  if (!parsed.ok || !parsed.doc) throw new Error("не разобрался: " + JSON.stringify(parsed.errors));
  const doc = parsed.doc;
  return { doc, layout: computeLayout(doc) };
}

describe("таблица коммуникаций", () => {
  it("строит строку на каждого человека с руководителем и контактами", () => {
    const { doc, layout } = build();
    const rows = commsRows(doc, layout);
    expect(rows.map((r) => r.name)).toEqual([
      "Анна Петрова",
      "Борис Ким",
      "Вера Соколова",
      "Глеб Орлов",
    ]);
    const vera = rows.find((r) => r.name === "Вера Соколова")!;
    expect(vera.manager).toEqual(["Борис Ким"]);
    expect(vera.contacts).toEqual(["Анна Петрова", "Борис Ким"]);
    expect(rows.find((r) => r.name === "Анна Петрова")!.manager).toEqual(["—"]);
  });

  it("связи показывают направление, тип и команду собеседника", () => {
    const { doc, layout } = build();
    const boris = commsRows(doc, layout).find((r) => r.name === "Борис Ким")!;
    const text = boris.links.join("\n");
    expect(text).toContain("→ Глеб Орлов (Продажи): сторонник");
    expect(text).toContain("← Вера Соколова: наставник — наставничество");
    expect(text).not.toContain("Вера Соколова (Инженерия)");
  });

  it("группирует по командам и добавляет «Без команды»", () => {
    const { doc, layout } = build();
    const block = buildComms(doc, layout)!;
    expect(block.title).toBe("Компания Ромашка");
    expect(block.groups.map((g) => g.caption)).toEqual(["Инженерия", "Продажи", "Без команды"]);
    const free = block.groups.find((g) => g.caption === "Без команды")!;
    expect(free.table.rows.map((r) => r.name)).toEqual(["Анна Петрова"]);
  });

  it("выключенный comms не даёт блока и не меняет экспорт", () => {
    const parsed = parseMermaid(SRC.replace("comms on", "comms off"));
    const doc = parsed.doc!;
    const layout = computeLayout(doc);
    expect(buildComms(doc, layout)).toBeNull();
    expect(renderSvg(doc, layout)).not.toContain("data-comms");
  });

  it("экспорт добавляет таблицу под картой и растягивает холст", () => {
    const { doc, layout } = build();
    const block = buildComms(doc, layout)!;
    const svg = renderSvg(doc, layout);
    expect(svg).toContain('data-comms="powermap"');
    expect(svg).toContain("Компания Ромашка");
    expect(svg).toContain("Сотрудник");
    expect(svg).toContain("→ Глеб Орлов (Продажи): сторонник");
    const height = Number(/height="([\d.]+)"/.exec(svg)![1]);
    // Отступ до таблицы — LEGEND_MAP_GAP (16), если позиция не сохранена.
    expect(height).toBeGreaterThanOrEqual(layout.height + 16 + block.height);
    const width = Number(/width="([\d.]+)"/.exec(svg)![1]);
    expect(width).toBeGreaterThanOrEqual(block.width);
  });

  it("шапка таблицы берётся из темы", () => {
    const { doc, layout } = build();
    expect(renderSvg(doc, layout)).toContain("#f6f8fa");
    expect(renderSvg(doc, layout, { theme: THEMES.dark })).toContain("#2a3036");
  });
});
