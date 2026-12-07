import { describe, expect, it } from "vitest";
import { libavoidReady, routeOrthogonalBatch } from "./libavoid-route";
import { blocked, type Rect } from "./ortho";

describe("libavoid роутинг", () => {
  it("WASM готов после setup", () => {
    expect(libavoidReady()).toBe(true);
  });

  it("обходит среднюю карточку без пересечения", () => {
    const cards = [
      { id: "a", x: 0, y: 100, width: 140, height: 120 },
      { id: "b", x: 200, y: 100, width: 140, height: 120 },
      { id: "c", x: 400, y: 80, width: 140, height: 120 },
    ];
    const routed = routeOrthogonalBatch({
      cards,
      edges: [
        {
          id: "e1",
          fromId: "a",
          toId: "c",
          from: { point: { x: 140, y: 160 }, normal: { x: 1, y: 0 } },
          to: { point: { x: 400, y: 140 }, normal: { x: -1, y: 0 } },
        },
      ],
      gap: 12,
    });
    expect(routed).not.toBeNull();
    const pts = routed!.get("e1");
    expect(pts).toBeDefined();
    expect(pts!.length).toBeGreaterThanOrEqual(2);

    const mid: Rect = { x: 200, y: 100, width: 140, height: 120 };
    for (let i = 0; i < pts!.length - 1; i += 1) {
      expect(blocked(pts![i], pts![i + 1], [mid])).toBe(false);
    }
    // Не «змей» с кучей изгибов.
    expect(pts!.length).toBeLessThanOrEqual(8);
  });

  it("прямая соседняя связь без лишних изгибов", () => {
    const routed = routeOrthogonalBatch({
      cards: [
        { id: "a", x: 0, y: 0, width: 120, height: 100 },
        { id: "b", x: 200, y: 0, width: 120, height: 100 },
      ],
      edges: [
        {
          id: "ab",
          fromId: "a",
          toId: "b",
          from: { point: { x: 120, y: 50 }, normal: { x: 1, y: 0 } },
          to: { point: { x: 200, y: 50 }, normal: { x: -1, y: 0 } },
        },
      ],
    });
    const pts = routed!.get("ab")!;
    expect(pts.length).toBe(2);
    expect(pts[0]).toEqual({ x: 120, y: 50 });
    expect(pts[1]).toEqual({ x: 200, y: 50 });
  });
});
