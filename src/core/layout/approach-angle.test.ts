import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { SAMPLE_TEAMS } from "@/samples";
import { computeLayout } from "./layout";
import {
  approachAngleDeg,
  approachWithinCone,
  linkGeometry,
  normalAtBorder,
} from "./link";
import { portAt } from "./ports";

describe("approachAngleDeg / approachWithinCone", () => {
  it("перпендикуляр к кромке — 90°", () => {
    expect(approachAngleDeg({ x: 0, y: -1 }, { x: 0, y: -1 })).toBeCloseTo(90, 5);
    expect(approachWithinCone({ x: 0, y: -1 }, { x: 0, y: -1 })).toBe(true);
  });

  it("45° от нормали — на границе конуса", () => {
    const leave = { x: 1, y: -1 }; // 45° от (0,-1)
    expect(approachAngleDeg(leave, { x: 0, y: -1 })).toBeCloseTo(45, 0);
    expect(approachWithinCone(leave, { x: 0, y: -1 })).toBe(true);
  });

  it("скольжение вдоль кромки — вне конуса", () => {
    expect(approachWithinCone({ x: 1, y: -0.1 }, { x: 0, y: -1 })).toBe(false);
    expect(approachAngleDeg({ x: 1, y: 0 }, { x: 0, y: -1 })).toBeCloseTo(0, 5);
  });
});

describe("ломаные: угол подхода к якорю 45…135°", () => {
  it("найм/бюджет/релиз уходят по нормали", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    for (const label of ["найм", "бюджет", "релиз"]) {
      const link = layout.links.find((l) => l.relation.label === label)!;
      const fromCard = layout.cards.find((c) => c.id === link.relation.from)!;
      const toCard = layout.cards.find((c) => c.id === link.relation.to)!;
      const fromN = normalAtBorder(fromCard, link.from);
      const toN = normalAtBorder(toCard, link.to);
      const pts = link.points;
      const leave = { x: pts[1].x - pts[0].x, y: pts[1].y - pts[0].y };
      const arriveLeave = {
        x: pts[pts.length - 2].x - pts[pts.length - 1].x,
        y: pts[pts.length - 2].y - pts[pts.length - 1].y,
      };
      expect(approachWithinCone(leave, fromN)).toBe(true);
      expect(approachWithinCone(arriveLeave, toN)).toBe(true);
      const a0 = approachAngleDeg(leave, fromN);
      const a1 = approachAngleDeg(arriveLeave, toN);
      expect(a0).toBeGreaterThanOrEqual(45);
      expect(a0).toBeLessThanOrEqual(135);
      expect(a1).toBeGreaterThanOrEqual(45);
      expect(a1).toBeLessThanOrEqual(135);
    }
  });

  it("mixed right→top: без скольжения по верхней грани", () => {
    const from = { x: 0, y: 0, width: 120, height: 100 };
    const to = { x: 200, y: 180, width: 120, height: 100 };
    const fromPort = portAt(from, "right", 50);
    const toPort = portAt(to, "top", 260);
    const geo = linkGeometry({
      from,
      to,
      shape: "elbow",
      via: [],
      obstacles: [],
      gap: 12,
      fromPort,
      toPort,
    });
    const leave = {
      x: geo.points[1].x - geo.points[0].x,
      y: geo.points[1].y - geo.points[0].y,
    };
    const arriveLeave = {
      x: geo.points[geo.points.length - 2].x - geo.points[geo.points.length - 1].x,
      y: geo.points[geo.points.length - 2].y - geo.points[geo.points.length - 1].y,
    };
    expect(approachWithinCone(leave, fromPort.normal)).toBe(true);
    expect(approachWithinCone(arriveLeave, toPort.normal)).toBe(true);
    // Приход на верх: уход от якоря вверх, не вдоль грани.
    expect(arriveLeave.y).toBeLessThan(-1);
    expect(Math.abs(arriveLeave.y)).toBeGreaterThanOrEqual(Math.abs(arriveLeave.x));
  });
});
