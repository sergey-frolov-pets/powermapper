// @vitest-environment node
/**
 * Live-трасса при драге связи должна считать «своими» настоящие концы.
 * Раньше dragRoutePoints брал cards[0]/cards[1] из полного списка карточек —
 * маршрут в драге отличался от финального и «скакал» на отпускании.
 */
import { describe, expect, it } from "vitest";
import { MIN_EDGE_STUB, OccupiedSegments, routeEchelon } from "@/core/layout/echelons";
import { dragRoutePoints } from "@/core/layout/preview";
import type { EchCard } from "@/core/layout/echelons";

const cards: EchCard[] = [
  { id: "A", x: 0, y: 0, width: 100, height: 50 },
  { id: "B", x: 0, y: 300, width: 100, height: 50 },
  { id: "C", x: 400, y: 300, width: 100, height: 50 },
];

describe("dragRoutePoints: концы и занятые секции", () => {
  it("ctx.fromId/toId совпадает с прямым вызовом routeEchelon", () => {
    const start = { x: 100, y: 325 };
    const end = { x: 400, y: 325 };
    const got = dragRoutePoints(start, end, "right", "left", [], MIN_EDGE_STUB, cards, {
      fromId: "B",
      toId: "C",
    });
    const want = routeEchelon({
      from: { point: start, normal: { x: 1, y: 0 } },
      to: { point: end, normal: { x: -1, y: 0 } },
      cards,
      via: [],
      stubLen: MIN_EDGE_STUB,
      gap: 12,
      fromId: "B",
      toId: "C",
    });
    expect(got).toEqual(want);
  });

  it("занятая секция не переиспользуется live-трассой", () => {
    const start = { x: 100, y: 325 };
    const end = { x: 400, y: 325 };
    const occupied = new OccupiedSegments();
    occupied.addPath([
      { x: 120, y: 325 },
      { x: 380, y: 325 },
    ]);
    const points = dragRoutePoints(start, end, "right", "left", [], MIN_EDGE_STUB, cards, {
      fromId: "B",
      toId: "C",
      occupied,
    });
    const collinear = points.some((p, i) => {
      const q = points[i + 1];
      if (!q) return false;
      const horizontal = Math.abs(p.y - q.y) < 0.5 && Math.abs(p.y - 325) < 0.5;
      if (!horizontal) return false;
      const lo = Math.min(p.x, q.x);
      const hi = Math.max(p.x, q.x);
      return hi > 120 && lo < 380;
    });
    expect(collinear).toBe(false);
  });
});
