// @vitest-environment jsdom
/**
 * Текст связи: левая кнопка — перетаскивание без режима, правая — ничего,
 * многострочность, автоположение после смены маршрута.
 */
import { describe, expect, it } from "vitest";
import { splitLabelLines } from "@/vendor/code2graph/common";
import { routePatch } from "@/core/edit/ops";
import { newDoc } from "@/core/model/doc";

describe("splitLabelLines", () => {
  it("\\n разбивает на строки", () => {
    expect(splitLabelLines("a\\nb")).toEqual(["a", "b"]);
  });
  it("<br> разбивает на строки", () => {
    expect(splitLabelLines("a<br>b<br/>c")).toEqual(["a", "b", "c"]);
  });
  it("без переносов — одна строка", () => {
    expect(splitLabelLines("релиз")).toEqual(["релиз"]);
  });
});

describe("routePatch сбрасывает ручную подпись", () => {
  const doc = newDoc("t");
  doc.relations = [
    {
      id: "r1", from: "p1", to: "p2", kind: "influence",
      label: "x", labelAt: { x: 100, y: 200 }, via: [{ x: 5, y: 5 }],
    },
  ] as never;
  it("labelAt удаляется при новом via", () => {
    const patch = routePatch(doc.relations[0]!, [{ x: 1, y: 2 }]);
    expect(patch).toEqual({ via: [{ x: 1, y: 2 }], labelAt: undefined });
  });
});
