import { describe, expect, it } from "vitest";
import { previewBridge } from "@/core/layout/preview";
import type { RenderedEdge } from "@/core/layout/layout";

const edge = (): RenderedEdge => ({ id: "e1", d: "M 0 0 L 1 1", points: [], dashed: false });

describe("previewBridge", () => {
  it("тянет вертикально, когда сосед ниже", () => {
    const moved = { x: 100, y: 0, width: 180, height: 56 };
    const other = { x: 100, y: 200, width: 180, height: 56 };
    const r = previewBridge(edge(), moved, other);
    expect(r.points).toEqual([
      { x: 190, y: 56 },
      { x: 190, y: 200 },
    ]);
    expect(r.d).toBe("M 190 56 L 190 200");
  });

  it("тянет от низа, если сосед выше", () => {
    const moved = { x: 100, y: 200, width: 180, height: 56 };
    const other = { x: 100, y: 0, width: 180, height: 56 };
    const r = previewBridge(edge(), moved, other);
    expect(r.points[0]).toEqual({ x: 190, y: 200 });
    expect(r.points[1]).toEqual({ x: 190, y: 56 });
  });

  it("тянет горизонтально, когда сосед сбоку", () => {
    const moved = { x: 0, y: 0, width: 180, height: 56 };
    const other = { x: 400, y: 10, width: 180, height: 56 };
    const r = previewBridge(edge(), moved, other);
    expect(r.points).toEqual([
      { x: 180, y: 28 },
      { x: 400, y: 38 },
    ]);
  });

  it("не теряет id и стиль", () => {
    const r = previewBridge({ ...edge(), dashed: true }, { x: 0, y: 0, width: 10, height: 10 }, { x: 0, y: 100, width: 10, height: 10 });
    expect(r.id).toBe("e1");
    expect(r.dashed).toBe(true);
  });
});
