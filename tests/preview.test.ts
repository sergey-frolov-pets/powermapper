import { describe, expect, it } from "vitest";
import { previewBridge, previewLink } from "@/core/layout/preview";
import type { LinkPath, RenderedEdge } from "@/core/layout/layout";
import { cornerInset } from "@/core/layout/link";

const edge = (): RenderedEdge => ({ id: "e1", d: "M 0 0 L 1 1", points: [], dashed: false });

describe("previewBridge", () => {
  it("тянет вертикально низ→верх, когда сосед ниже", () => {
    const fromBox = { x: 100, y: 0, width: 180, height: 56 };
    const toBox = { x: 100, y: 200, width: 180, height: 56 };
    const r = previewBridge(edge(), fromBox, toBox);
    expect(r.points).toEqual([
      { x: 190, y: 56 },
      { x: 190, y: 200 },
    ]);
    expect(r.d).toBe("M 190 56 L 190 200");
  });

  it("тянет сверху вниз, если сосед выше", () => {
    const fromBox = { x: 100, y: 200, width: 180, height: 56 };
    const toBox = { x: 100, y: 0, width: 180, height: 56 };
    const r = previewBridge(edge(), fromBox, toBox);
    expect(r.points[0]).toEqual({ x: 190, y: 200 });
    expect(r.points[1]).toEqual({ x: 190, y: 56 });
  });

  it("для соседей в ряду — боковые якоря вне углов", () => {
    const fromBox = { x: 0, y: 0, width: 180, height: 56 };
    const toBox = { x: 400, y: 10, width: 180, height: 56 };
    // previewBridge считает поток подчинения; при сильном dx всё равно
    // низ→верх, но якоря не на углах.
    const r = previewBridge(edge(), fromBox, toBox);
    // portAt: мягкий inset 4 (crawl у угла), не even-slot 12.
    const inset = Math.min(4, cornerInset(180));
    expect(r.points[0].x).toBeGreaterThanOrEqual(fromBox.x + inset - 0.1);
    expect(r.points[0].x).toBeLessThanOrEqual(fromBox.x + fromBox.width - inset + 0.1);
    expect(r.points[r.points.length - 1].x).toBeGreaterThanOrEqual(toBox.x + inset - 0.1);
    expect(r.points[r.points.length - 1].x).toBeLessThanOrEqual(toBox.x + toBox.width - inset + 0.1);
  });

  it("не теряет id и стиль", () => {
    const r = previewBridge(
      { ...edge(), dashed: true },
      { x: 0, y: 0, width: 80, height: 40 },
      { x: 0, y: 100, width: 80, height: 40 },
    );
    expect(r.id).toBe("e1");
    expect(r.dashed).toBe(true);
  });
});

describe("previewLink", () => {
  const base = (): LinkPath =>
    ({
      id: "r1",
      relation: { id: "r1", kind: "influence", from: "a", to: "b" },
      shape: "curve",
      d: "",
      from: { x: 0, y: 0 },
      to: { x: 0, y: 0 },
      mid: { x: 0, y: 0 },
      color: "#000",
      dashed: false,
      fromArrow: "none",
      toArrow: "arrow",
      points: [],
    }) as LinkPath;

  it("якоря влияния в ряду — на боковых сторонах, не на углах", () => {
    const fromBox = { x: 0, y: 0, width: 180, height: 56 };
    const toBox = { x: 400, y: 0, width: 180, height: 56 };
    const r = previewLink(base(), fromBox, toBox);
    const my = cornerInset(56);
    expect(r.from.x).toBe(180);
    expect(r.to.x).toBe(400);
    expect(r.from.y).toBeGreaterThanOrEqual(fromBox.y + my - 0.1);
    expect(r.from.y).toBeLessThanOrEqual(fromBox.y + fromBox.height - my + 0.1);
    expect(r.to.y).toBeGreaterThanOrEqual(toBox.y + my - 0.1);
    expect(r.to.y).toBeLessThanOrEqual(toBox.y + toBox.height - my + 0.1);
  });

  it("явный якорь липнет к грани карточки при сдвиге", () => {
    const origin = { x: 0, y: 0, width: 180, height: 56 };
    const moved = { x: 80, y: 0, width: 180, height: 56 };
    const peer = { x: 400, y: 0, width: 180, height: 56 };
    const link = {
      ...base(),
      relation: {
        id: "r1",
        kind: "influence" as const,
        from: "a",
        to: "b",
        fromSide: "right" as const,
        toSide: "left" as const,
        fromAlong: 28,
        toAlong: 28,
      },
      from: { x: 180, y: 28 },
      to: { x: 400, y: 28 },
    };
    const r = previewLink(link, moved, peer, origin, peer);
    expect(r.from.x).toBe(260);
    expect(r.from.y).toBeCloseTo(28, 5);
    expect(r.to.x).toBe(400);
    expect(r.to.y).toBeCloseTo(28, 5);
  });

  it("via едет вместе с переносимой карточкой", () => {
    const origin = { x: 0, y: 0, width: 120, height: 80 };
    const moved = { x: 50, y: 20, width: 120, height: 80 };
    const peer = { x: 300, y: 0, width: 120, height: 80 };
    const link = {
      ...base(),
      relation: {
        id: "r1",
        kind: "influence" as const,
        from: "a",
        to: "b",
        fromSide: "right" as const,
        toSide: "left" as const,
        via: [
          { x: 180, y: 40 },
          { x: 180, y: 120 },
        ],
      },
      from: { x: 120, y: 40 },
      to: { x: 300, y: 40 },
    };
    const r = previewLink(link, moved, peer, origin, peer);
    expect(r.points.some((p) => Math.abs(p.x - 230) < 1 && Math.abs(p.y - 60) < 1)).toBe(true);
    expect(r.points.some((p) => Math.abs(p.x - 230) < 1 && Math.abs(p.y - 140) < 1)).toBe(true);
  });
});
