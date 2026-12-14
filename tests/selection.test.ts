import { describe, expect, it } from "vitest";
import type { PlacedCard, Point, TeamFrame } from "@/core/layout/layout";
import {
  describeSelection,
  distanceToPolyline,
  emptySelection,
  hitTest,
  isSelected,
  mergeSelection,
  normalizeRect,
  polylineIntersectsRect,
  selectionSize,
  plainCardClick,
  setSingle,
  targetsInRect,
  toggleTarget,
  type EdgeGeometry,
  type HitContext,
} from "@/core/selection";

function card(id: string, x: number, y: number, w = 184, h = 44): PlacedCard {
  return {
    id,
    person: { id, name: id },
    x,
    y,
    width: w,
    height: h,
    depth: 0,
    pinned: false,
  } as PlacedCard;
}

function frame(id: string, x: number, y: number, w: number, h: number): TeamFrame {
  return { id, label: id, x, y, width: w, height: h, fill: "#fff", stroke: "#ccc" };
}

function edge(id: string, points: Point[]): EdgeGeometry {
  return { id, points };
}

const cards = [card("a", 0, 0), card("b", 400, 0)];
const frames = [frame("team-big", -20, -40, 700, 160), frame("team-small", 380, -20, 200, 100)];
const edges = [edge("r1", [{ x: 100, y: 22 }, { x: 200, y: 22 }, { x: 400, y: 22 }])];
const ctx: HitContext = { cards, edges, frames };

describe("hitTest", () => {
  it("находит карточку под курсором", () => {
    expect(hitTest(ctx, { x: 10, y: 10 })).toEqual({ kind: "card", id: "a" });
  });

  it("верхняя карточка важнее нижней", () => {
    const stacked: HitContext = { cards: [card("a", 0, 0), card("b", 10, 10)], edges: [], frames: [] };
    expect(hitTest(stacked, { x: 20, y: 20 })).toEqual({ kind: "card", id: "b" });
  });

  it("карточка важнее ребра и рамки", () => {
    expect(hitTest(ctx, { x: 410, y: 10 })?.kind).toBe("card");
  });

  it("находит ребро с допуском", () => {
    expect(hitTest(ctx, { x: 250, y: 28 })).toEqual({ kind: "edge", id: "r1" });
  });

  it("далеко от ребра — попадания нет", () => {
    expect(hitTest(ctx, { x: 250, y: 400 })).toBeNull();
  });

  it("рамка — только если нет карточки и ребра", () => {
    expect(hitTest(ctx, { x: 300, y: 120 })).toEqual({ kind: "team", id: "team-big" });
  });

  it("вложенная команда перекрывает внешнюю", () => {
    expect(hitTest(ctx, { x: 460, y: 60 })).toEqual({ kind: "team", id: "team-small" });
  });

  it("пустое место — null", () => {
    expect(hitTest(ctx, { x: 5000, y: 5000 })).toBeNull();
  });
});

describe("рамка выделения", () => {
  it("берёт карточки, пересекающие прямоугольник", () => {
    const found = targetsInRect(ctx, { x: -10, y: -10, width: 210, height: 80 });
    expect(found.cards).toEqual(["a"]);
  });

  it("берёт ребро, которое режет прямоугольник без попадания вершин", () => {
    const found = targetsInRect(ctx, { x: 230, y: 0, width: 40, height: 44 });
    expect(found.edges).toEqual(["r1"]);
  });

  it("берёт команды по пересечению рамки", () => {
    const found = targetsInRect(ctx, { x: 380, y: 0, width: 40, height: 40 });
    expect(found.teams).toEqual(["team-big", "team-small"]);
  });

  it("пустой прямоугольник ничего не берёт", () => {
    const found = targetsInRect(ctx, { x: 3000, y: 3000, width: 10, height: 10 });
    expect(selectionSize(found)).toBe(0);
  });
});

describe("геометрия", () => {
  it("нормализует прямоугольник из любых двух точек", () => {
    expect(normalizeRect({ x: 100, y: 80 }, { x: 20, y: 10 })).toEqual({
      x: 20,
      y: 10,
      width: 80,
      height: 70,
    });
  });

  it("считает расстояние до ломаной", () => {
    expect(distanceToPolyline({ x: 50, y: 14 }, [{ x: 0, y: 0 }, { x: 100, y: 0 }])).toBeCloseTo(14);
  });

  it("видит пересечение отрезка с прямоугольником", () => {
    expect(polylineIntersectsRect([{ x: 0, y: 50 }, { x: 100, y: 50 }], { x: 40, y: 20, width: 20, height: 60 })).toBe(true);
    expect(polylineIntersectsRect([{ x: 0, y: 50 }, { x: 100, y: 50 }], { x: 40, y: 60, width: 20, height: 20 })).toBe(false);
  });
});

describe("модель выделения", () => {
  it("одиночное выделение снимает остальное", () => {
    const sel = setSingle({ kind: "edge", id: "r1" });
    expect(sel).toEqual({ cards: [], edges: ["r1"], teams: [] });
  });

  it("Shift добавляет и снимает по повторному клику", () => {
    let sel = setSingle({ kind: "card", id: "a" });
    sel = toggleTarget(sel, { kind: "card", id: "b" });
    expect(sel.cards).toEqual(["a", "b"]);
    sel = toggleTarget(sel, { kind: "card", id: "a" });
    expect(sel.cards).toEqual(["b"]);
  });

  it("isSelected смотрит в свой список", () => {
    const sel = { cards: ["a"], edges: [], teams: ["t"] };
    expect(isSelected(sel, { kind: "card", id: "a" })).toBe(true);
    expect(isSelected(sel, { kind: "team", id: "t" })).toBe(true);
    expect(isSelected(sel, { kind: "edge", id: "a" })).toBe(false);
  });

  it("объединение не даёт дублей", () => {
    const merged = mergeSelection(
      { cards: ["a"], edges: [], teams: [] },
      { cards: ["a", "b"], edges: ["r1"], teams: [] },
    );
    expect(merged).toEqual({ cards: ["a", "b"], edges: ["r1"], teams: [] });
  });

  it("повторный клик добавляет карточку и не сбрасывает группу", () => {
    const one = { cards: ["a"], edges: [], teams: [] };
    expect(plainCardClick(one, "b")).toBe("add");
    expect(plainCardClick({ cards: ["a", "b"], edges: [], teams: [] }, "a")).toBe("keep");
    expect(plainCardClick(one, "a")).toBe("replace");
    expect(plainCardClick({ cards: ["a"], edges: ["r"], teams: [] }, "b")).toBe("replace");
  });

  it("null очищает выделение", () => {
    expect(setSingle(null)).toEqual(emptySelection());
  });
});

describe("описание выделения", () => {
  it("склоняет по-русски", () => {
    expect(describeSelection({ cards: ["a"], edges: [], teams: [] })).toBe("1 карточка");
    expect(describeSelection({ cards: ["a", "b"], edges: ["r"], teams: ["t"] })).toBe(
      "2 карточки, 1 связь, 1 команда",
    );
    expect(describeSelection({ cards: Array(5).fill("x"), edges: [], teams: [] })).toBe("5 карточек");
    expect(describeSelection(emptySelection())).toBe("");
  });
});
