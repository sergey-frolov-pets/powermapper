import { describe, expect, it } from "vitest";
import { routeEchelon, OccupiedSegments } from "./echelons";

const card = (id: string, x: number, y: number, width = 160, height = 96) => ({
  id,
  x,
  y,
  width,
  height,
});

describe("снап якорей к общей оси (прямая при малом расхождении)", () => {
  it("dy=6 в пределах SNAP_TOL → прямая из 2 точек", () => {
    const pts = routeEchelon({
      from: { point: { x: 160, y: 48 }, normal: { x: 1, y: 0 } },
      to: { point: { x: 320, y: 54 }, normal: { x: -1, y: 0 } },
      cards: [card("a", 0, 0), card("b", 320, 0)],
      fromId: "a",
      toId: "b",
      gap: 6,
    });
    expect(pts).toHaveLength(2);
    // Прямая — значит общая ось Y.
    expect(pts[0].y).toBeCloseTo(pts[1].y, 6);
  });

  it("dy=30 больше SNAP_TOL → прежнее поведение (не прямая)", () => {
    const pts = routeEchelon({
      from: { point: { x: 160, y: 48 }, normal: { x: 1, y: 0 } },
      to: { point: { x: 320, y: 78 }, normal: { x: -1, y: 0 } },
      cards: [card("a", 0, 0), card("b", 320, 0)],
      fromId: "a",
      toId: "b",
      gap: 6,
    });
    expect(pts.length).toBeGreaterThan(2);
  });

  it("обе оси свободны, соседняя связь ближе к первой → выбирается ось второго", () => {
    const occ = new OccupiedSegments();
    // Соседняя связь на y=34: вне полосы оси 48 (14 > BAND 13.5, обе оси
    // свободны), ближе к первой (48: dist 14) чем ко второй (56: dist 22)
    // → прямая должна лечь на ось второго.
    occ.addPath([{ x: 0, y: 34 }, { x: 600, y: 34 }]);
    const pts = routeEchelon({
      from: { point: { x: 160, y: 48 }, normal: { x: 1, y: 0 } },
      to: { point: { x: 320, y: 56 }, normal: { x: -1, y: 0 } },
      cards: [card("a", 0, 0), card("b", 320, 0)],
      fromId: "a",
      toId: "b",
      gap: 6,
      occupied: occ,
    });
    // Прямая, но не на оси, ближайшей к соседней связи.
    expect(pts).toHaveLength(2);
    expect(pts[0].y).toBeCloseTo(56, 6);
  });

  it("via задан → снап не применяется", () => {
    const pts = routeEchelon({
      from: { point: { x: 160, y: 48 }, normal: { x: 1, y: 0 } },
      to: { point: { x: 320, y: 54 }, normal: { x: -1, y: 0 } },
      cards: [card("a", 0, 0), card("b", 320, 0)],
      fromId: "a",
      toId: "b",
      gap: 6,
      via: [{ x: 240, y: 51 }],
    });
    // Начало пути — исходный якорь без притяжения.
    expect(pts[0]).toEqual({ x: 160, y: 48 });
  });
});
