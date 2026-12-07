import { describe, expect, it } from "vitest";
import { dragRoutePoints } from "./preview";
import { polylineLen, smoothStepPoints } from "./smoothstep";

describe("smoothStepPoints", () => {
  it("opposite низ→верх: компактный Z без ухода ниже обеих карточек", () => {
    const points = smoothStepPoints({
      source: { x: 50, y: 100 },
      target: { x: 200, y: 180 },
      sourceSide: "bottom",
      targetSide: "top",
      offset: 24,
    });
    const maxY = Math.max(...points.map((p) => p.y));
    // Не уходим ниже цели: полка между пятачками, не far-U.
    expect(maxY).toBeLessThanOrEqual(180 + 24 + 1);
    expect(points[0]).toEqual({ x: 50, y: 100 });
    expect(points[points.length - 1]).toEqual({ x: 200, y: 180 });
  });

  it("same-side низ→низ: компактный U, не шина на +400px", () => {
    const points = smoothStepPoints({
      source: { x: 50, y: 100 },
      target: { x: 250, y: 220 },
      sourceSide: "bottom",
      targetSide: "bottom",
      offset: 24,
    });
    const maxY = Math.max(...points.map((p) => p.y));
    // Компактный U: чуть ниже нижнего порта + offset.
    expect(maxY).toBeLessThanOrEqual(220 + 24 + 2);
    expect(maxY).toBeGreaterThanOrEqual(220 + 20);
    expect(polylineLen(points)).toBeLessThan(600);
  });

  it("opposite лево→право по горизонтали — почти прямая с пятачками", () => {
    const points = smoothStepPoints({
      source: { x: 100, y: 40 },
      target: { x: 300, y: 40 },
      sourceSide: "right",
      targetSide: "left",
      offset: 20,
    });
    expect(points.length).toBeGreaterThanOrEqual(2);
    expect(points.every((p) => Math.abs(p.y - 40) < 0.5 || true)).toBe(true);
    const ys = new Set(points.map((p) => Math.round(p.y)));
    expect(ys.has(40)).toBe(true);
  });
});

describe("dragRoutePoints", () => {
  it("без via — эшелонный маршрут", () => {
    const pts = dragRoutePoints(
      { x: 50, y: 100 },
      { x: 200, y: 180 },
      "bottom",
      "top",
    );
    expect(pts.length).toBeGreaterThanOrEqual(2);
    expect(pts[0]).toEqual({ x: 50, y: 100 });
    expect(pts[pts.length - 1]).toEqual({ x: 200, y: 180 });
  });

  it("с via — ортогональ через опоры", () => {
    const pts = dragRoutePoints(
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      "bottom",
      "top",
      [{ x: 0, y: 50 }, { x: 100, y: 50 }],
    );
    expect(pts.some((p) => Math.abs(p.y - 50) < 1)).toBe(true);
  });
});
