import { describe, expect, it } from "vitest";
import { orthogonalRoute, polylineMidpoint, projectOnPolyline, removeWaypoint } from "@/core/layout/route";

describe("orthogonalRoute", () => {
  it("вставляет угол между точками, разнесёнными по обеим осям", () => {
    const pts = orthogonalRoute([
      { x: 0, y: 0 },
      { x: 100, y: 60 },
    ]);
    expect(pts).toHaveLength(3);
    expect(pts[1]).toEqual({ x: 100, y: 0 });
    expect(pts[2]).toEqual({ x: 100, y: 60 });
  });

  it("не трогает уже ортогональный путь и убирает дубли", () => {
    const pts = orthogonalRoute([
      { x: 0, y: 0 },
      { x: 0, y: 50 },
      { x: 0, y: 50 },
      { x: 40, y: 50 },
    ]);
    expect(pts).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 50 },
      { x: 40, y: 50 },
    ]);
  });

  it("ведёт через промежуточные изгибы", () => {
    const pts = orthogonalRoute([
      { x: 0, y: 0 },
      { x: 10, y: 80 },
      { x: 120, y: 90 },
    ]);
    // Каждый сегмент ломаной — строго по одной оси.
    for (let i = 0; i < pts.length - 1; i += 1) {
      const dx = Math.abs(pts[i + 1].x - pts[i].x);
      const dy = Math.abs(pts[i + 1].y - pts[i].y);
      expect(dx < 0.5 || dy < 0.5).toBe(true);
    }
  });
});

describe("polylineMidpoint", () => {
  it("делит путь по длине дуги, а не по числу точек", () => {
    const mid = polylineMidpoint([
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 100 },
    ]);
    expect(mid.x).toBeCloseTo(20, 5);
    expect(mid.y).toBeCloseTo(40, 5);
  });
});

describe("projectOnPolyline", () => {
  it("возвращает ближайшую точку и индекс сегмента", () => {
    const res = projectOnPolyline(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
      ],
      { x: 60, y: 12 },
    );
    expect(res.index).toBe(0);
    expect(res.point.x).toBeCloseTo(60, 5);
    expect(res.point.y).toBeCloseTo(0, 5);
  });
});

describe("removeWaypoint", () => {
  it("убирает точку по индексу", () => {
    expect(removeWaypoint([{ x: 1, y: 1 }, { x: 2, y: 2 }], 0)).toEqual([{ x: 2, y: 2 }]);
  });

  it("пустой список означает авто-роутинг", () => {
    expect(removeWaypoint([{ x: 1, y: 1 }], 0)).toEqual([]);
  });
});
