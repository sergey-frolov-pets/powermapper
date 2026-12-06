import { describe, expect, it } from "vitest";
import { computeLayout } from "@/core/layout";
import { newDoc } from "@/core/model/doc";
import { THEMES } from "@/core/theme";
import {
  COMMS_DRAG_ID,
  LEGEND_DRAG_ID,
  commsPosition,
  isOverlayDragId,
  legendPosition,
  measureScoreLegend,
  renderScoreLegendSvg,
} from "./legend";

describe("score legend", () => {
  it("рисует колонки ролей/влияния при legend.on", () => {
    const doc = newDoc("Тест");
    doc.people = [{ id: "a", name: "Анна" }];
    doc.legend = { on: true };
    const box = measureScoreLegend(doc);
    expect(box).not.toBeNull();
    expect(box!.columns.map((c) => c.title)).toEqual([
      "Роли",
      "Влияние",
      "Действие",
      "Отношение",
      "Визави",
    ]);
    expect(box!.width).toBeGreaterThan(100);
    expect(box!.height).toBeGreaterThan(40);
  });

  it("выключенная легенда не измеряется", () => {
    const doc = newDoc("Тест");
    doc.legend = { on: false };
    expect(measureScoreLegend(doc)).toBeNull();
  });

  it("хранит и отдаёт позицию легенды и таблицы", () => {
    const doc = newDoc("Тест");
    doc.people = [{ id: "a", name: "Анна" }];
    doc.legend = { on: true, x: 40, y: 500 };
    doc.comms = true;
    doc.commsAt = { x: 10, y: 700 };
    const layout = computeLayout(doc, THEMES.light);
    expect(legendPosition(doc, layout)).toEqual({ x: 40, y: 500 });
    expect(commsPosition(doc, layout, measureScoreLegend(doc))).toEqual({ x: 10, y: 700 });
  });

  it("таблица не едет за перетащенной легендой без своего commsAt", () => {
    const doc = newDoc("Тест");
    doc.people = [{ id: "a", name: "Анна" }];
    doc.legend = { on: true, x: 200, y: 40 };
    doc.comms = true;
    const layout = computeLayout(doc, THEMES.light);
    const origin = layout.origin ?? { x: 0, y: 0 };
    expect(commsPosition(doc, layout, measureScoreLegend(doc))).toEqual({
      x: origin.x,
      y: origin.y + layout.height + 16,
    });
  });

  it("SVG-экспорт содержит data-legend и коды", () => {
    const doc = newDoc("Тест");
    doc.linkStyles = [{ name: "mentor", color: "#0969da", style: "dash", label: "ментор", width: 1.5 }];
    const box = measureScoreLegend(doc)!;
    const svg = renderScoreLegendSvg(box, 0, 0, "#1f2328", "#ffffff");
    expect(svg).toContain('data-legend="powermap"');
    expect(svg).toContain("Роли");
    expect(svg).toContain(">E<");
    expect(svg).toContain("ментор");
    expect(svg).toContain("stroke-dasharray");
  });

  it("id оверлеев распознаются", () => {
    expect(isOverlayDragId(LEGEND_DRAG_ID)).toBe(true);
    expect(isOverlayDragId(COMMS_DRAG_ID)).toBe(true);
    expect(isOverlayDragId("ceo")).toBe(false);
  });
});
