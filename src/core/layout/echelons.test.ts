import { describe, expect, it } from "vitest";
import {
  ARROW_HEIGHT,
  MIN_EDGE_STUB,
  OccupiedSegments,
  buildEchelonAxes,
  edgeStubLength,
  routeEchelon,
  routeEchelonBatch,
  stubAlongNormal,
} from "./echelons";
import { bendCount } from "./ortho";

const cards = [
  { id: "a", x: 0, y: 0, width: 120, height: 80 },
  { id: "b", x: 240, y: 200, width: 120, height: 80 },
  { id: "c", x: 80, y: 100, width: 100, height: 60 },
];

describe("эшелоны", () => {
  it("MIN_EDGE_STUB = 2×высота стрелки", () => {
    expect(MIN_EDGE_STUB).toBe(ARROW_HEIGHT * 2);
    expect(MIN_EDGE_STUB).toBeGreaterThanOrEqual(14);
  });

  it("между карточками есть H/V эшелоны", () => {
    const axes = buildEchelonAxes(cards, { gap: 12 });
    expect(axes.xs.length).toBeGreaterThan(2);
    expect(axes.ys.length).toBeGreaterThan(2);
    // Середина щели a|b по X.
    expect(axes.xs.some((x) => x > 120 && x < 240)).toBe(true);
    // Середина щели a|b по Y.
    expect(axes.ys.some((y) => y > 80 && y < 200)).toBe(true);
  });

  it("краевые секции 90° и ≥ MIN_EDGE_STUB", () => {
    const from = { point: { x: 60, y: 80 }, normal: { x: 0, y: 1 } };
    const to = { point: { x: 300, y: 200 }, normal: { x: 0, y: -1 } };
    const pts = routeEchelon({
      from,
      to,
      cards,
      fromId: "a",
      toId: "b",
      gap: 12,
    });
    expect(pts.length).toBeGreaterThanOrEqual(2);
    expect(stubAlongNormal(pts, from, "from")).toBe(true);
    expect(stubAlongNormal(pts, to, "to")).toBe(true);
    expect(edgeStubLength(pts, "from")).toBeGreaterThanOrEqual(MIN_EDGE_STUB - 0.5);
    expect(edgeStubLength(pts, "to")).toBeGreaterThanOrEqual(MIN_EDGE_STUB - 0.5);
    for (let i = 0; i < pts.length - 1; i += 1) {
      const dx = Math.abs(pts[i + 1].x - pts[i].x);
      const dy = Math.abs(pts[i + 1].y - pts[i].y);
      expect(dx < 0.6 || dy < 0.6).toBe(true);
    }
    expect(bendCount(pts)).toBeLessThanOrEqual(4);
  });

  it("маршрут проходит через via (точка драга)", () => {
    const from = { point: { x: 60, y: 80 }, normal: { x: 0, y: 1 } };
    const to = { point: { x: 300, y: 200 }, normal: { x: 0, y: -1 } };
    const via = [{ x: 360, y: 140 }];
    const pts = routeEchelon({
      from,
      to,
      cards,
      via,
      fromId: "a",
      toId: "b",
      gap: 12,
    });
    expect(pts.some((p) => Math.abs(p.x - via[0].x) < 1 && Math.abs(p.y - via[0].y) < 1)).toBe(
      true,
    );
  });

  it("пакетный роутинг не накладывает параллельные полки", () => {
    const a = { id: "a", x: 0, y: 0, width: 100, height: 60 };
    const b = { id: "b", x: 0, y: 200, width: 100, height: 60 };
    const c = { id: "c", x: 200, y: 0, width: 100, height: 60 };
    const d = { id: "d", x: 200, y: 200, width: 100, height: 60 };
    const batchCards = [a, b, c, d];
    const edges = [
      {
        id: "e1",
        fromId: "a",
        toId: "b",
        from: { point: { x: 50, y: 60 }, normal: { x: 0, y: 1 } },
        to: { point: { x: 50, y: 200 }, normal: { x: 0, y: -1 } },
      },
      {
        id: "e2",
        fromId: "c",
        toId: "d",
        from: { point: { x: 250, y: 60 }, normal: { x: 0, y: 1 } },
        to: { point: { x: 250, y: 200 }, normal: { x: 0, y: -1 } },
      },
    ];
    const routed = routeEchelonBatch(edges, batchCards, 12);
    const p1 = routed.get("e1")!;
    const p2 = routed.get("e2")!;
    // Горизонтальные полки с пересекающимся X-пролётом не должны совпадать по Y.
    const shelves = (pts: { x: number; y: number }[]) => {
      const out: { y: number; x0: number; x1: number }[] = [];
      for (let i = 0; i < pts.length - 1; i += 1) {
        if (Math.abs(pts[i].y - pts[i + 1].y) > 0.5) continue;
        out.push({
          y: pts[i].y,
          x0: Math.min(pts[i].x, pts[i + 1].x),
          x1: Math.max(pts[i].x, pts[i + 1].x),
        });
      }
      return out;
    };
    for (const s1 of shelves(p1)) {
      for (const s2 of shelves(p2)) {
        const overlap = s1.x1 > s2.x0 + 2 && s1.x0 < s2.x1 - 2;
        if (overlap) expect(Math.abs(s1.y - s2.y)).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it("OccupiedSegments блокирует совпадающий эшелон", () => {
    const occ = new OccupiedSegments();
    occ.addPath([
      { x: 0, y: 100 },
      { x: 200, y: 100 },
    ]);
    expect(occ.freeH(100, 50, 150)).toBe(false);
    expect(occ.freeH(120, 50, 150)).toBe(true);
  });
});
