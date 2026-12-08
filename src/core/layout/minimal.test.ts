import { describe, expect, it } from "vitest";
import {
  bendsOf,
  minimalRoute,
  projectToPerimeter,
  type MiniCard,
  type MiniPort,
} from "./minimal";

const card = (id: string, x: number, y: number, width = 160, height = 64): MiniCard => ({
  id,
  x,
  y,
  width,
  height,
});

const port = (x: number, y: number, n: "top" | "bottom" | "left" | "right"): MiniPort => {
  const normal =
    n === "top"
      ? { x: 0, y: -1 }
      : n === "bottom"
        ? { x: 0, y: 1 }
        : n === "left"
          ? { x: -1, y: 0 }
          : { x: 1, y: 0 };
  return { point: { x, y }, normal };
};

describe("projectToPerimeter", () => {
  const box = card("a", 0, 0, 100, 50);

  it("точка справа — правая грань", () => {
    expect(projectToPerimeter(box, { x: 180, y: 30 }).side).toBe("right");
  });

  it("точка слева-снизу — левая или нижняя, но не правая", () => {
    const side = projectToPerimeter(box, { x: -40, y: 90 }).side;
    expect(["left", "bottom"]).toContain(side);
  });

  it("точка внутри у верхней кромки — верхняя грань", () => {
    expect(projectToPerimeter(box, { x: 50, y: 4 }).side).toBe("top");
  });

  it("along — координата вдоль грани", () => {
    const hit = projectToPerimeter(box, { x: 140, y: 33 });
    expect(hit.side).toBe("right");
    expect(hit.along).toBeCloseTo(33, 1);
  });
});

describe("minimalRoute: минимальное число секций", () => {
  it("прямая по одной оси — 0 изгибов, 2 точки", () => {
    const from = card("a", 0, 0);
    const to = card("b", 400, 0);
    const pts = minimalRoute({
      from: port(160, 32, "right"),
      to: port(400, 32, "left"),
      cards: [from, to],
      fromId: "a",
      toId: "b",
      stub: 14,
      clearance: 6,
    });
    expect(pts).not.toBeNull();
    expect(pts!.length).toBe(2);
    expect(bendsOf(pts!)).toBe(0);
  });

  it("встречные грани со смещением — Z: 4 точки, 2 изгиба", () => {
    const from = card("a", 0, 0);
    const to = card("b", 400, 200);
    const pts = minimalRoute({
      from: port(160, 32, "right"),
      to: port(400, 232, "left"),
      cards: [from, to],
      fromId: "a",
      toId: "b",
      stub: 14,
      clearance: 6,
    });
    expect(pts).not.toBeNull();
    expect(bendsOf(pts!)).toBe(2);
    expect(pts!.length).toBe(4);
  });

  it("перпендикулярные грани — L: 1 изгиб", () => {
    const from = card("a", 0, 0);
    const to = card("b", 400, 200);
    // уходим вправо и приходим в верхнюю грань цели сверху
    const pts = minimalRoute({
      from: port(160, 32, "right"),
      to: port(480, 200, "top"),
      cards: [from, to],
      fromId: "a",
      toId: "b",
      stub: 14,
      clearance: 6,
    });
    expect(pts).not.toBeNull();
    expect(bendsOf(pts!)).toBe(1);
    expect(pts!.length).toBe(3);
  });

  it("одна и та же грань (обе вправо) — U, не больше 2 изгибов", () => {
    const from = card("a", 0, 0);
    const to = card("b", 0, 300);
    const pts = minimalRoute({
      from: port(160, 32, "right"),
      to: port(160, 332, "right"),
      cards: [from, to],
      fromId: "a",
      toId: "b",
      stub: 14,
      clearance: 6,
    });
    expect(pts).not.toBeNull();
    expect(bendsOf(pts!)).toBeLessThanOrEqual(2);
    // шина справа от обеих карточек
    const busX = Math.max(...pts!.map((p) => p.x));
    expect(busX).toBeGreaterThan(160);
  });

  it("чужая карточка поперёк — минимальный путь не принимается", () => {
    const from = card("a", 0, 0);
    const to = card("b", 400, 0);
    const wall = card("wall", 200, -400, 60, 800);
    const pts = minimalRoute({
      from: port(160, 32, "right"),
      to: port(400, 32, "left"),
      cards: [from, to, wall],
      fromId: "a",
      toId: "b",
      stub: 14,
      clearance: 6,
    });
    expect(pts).toBeNull();
  });

  it("пятачок не короче стрелки: слишком близкие грани — null", () => {
    const from = card("a", 0, 0, 160, 64);
    const to = card("b", 170, 0, 160, 64);
    const pts = minimalRoute({
      from: port(160, 32, "right"),
      to: port(170, 32, "left"),
      cards: [from, to],
      fromId: "a",
      toId: "b",
      stub: 14,
      clearance: 6,
    });
    expect(pts).toBeNull();
  });

  it("не больше трёх изгибов на любом разумном случае", () => {
    const from = card("a", 0, 0);
    const to = card("b", 420, 260);
    const combos: MiniPort[] = [
      port(160, 32, "right"),
      port(80, 64, "bottom"),
      port(0, 32, "left"),
      port(80, 0, "top"),
    ];
    const targets: MiniPort[] = [
      port(420, 292, "left"),
      port(500, 260, "top"),
      port(420, 324, "bottom"),
      port(580, 292, "right"),
    ];
    for (const f of combos) {
      for (const t of targets) {
        const pts = minimalRoute({
          from: f,
          to: t,
          cards: [from, to],
          fromId: "a",
          toId: "b",
          stub: 14,
          clearance: 6,
        });
        if (!pts) continue; // обход отдан A*
        expect(bendsOf(pts)).toBeLessThanOrEqual(3);
        expect(pts[0]).toEqual(f.point);
        expect(pts[pts.length - 1]).toEqual(t.point);
      }
    }
  });
});
