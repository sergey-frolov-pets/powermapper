import { describe, expect, it } from "vitest";
import { alongFromPoint, shiftAlong, stickyAlong, stickyPort } from "./anchor-sticky";

describe("anchor-sticky", () => {
  it("shiftAlong сдвигает горизонтальную грань по dx, вертикальную по dy", () => {
    expect(shiftAlong("bottom", 100, 40, 10)).toBe(140);
    expect(shiftAlong("left", 80, 40, 10)).toBe(90);
  });

  it("stickyAlong держит относительную позицию на карточке", () => {
    const origin = { x: 0, y: 0, width: 120, height: 60 };
    const moved = { x: 50, y: 0, width: 120, height: 60 };
    expect(stickyAlong(moved, origin, "bottom", 90, { x: 90, y: 60 })).toBe(140);
  });

  it("stickyPort без along — от layout-точки", () => {
    const origin = { x: 0, y: 0, width: 120, height: 60 };
    const moved = { x: 30, y: 10, width: 120, height: 60 };
    const p = stickyPort(moved, origin, "right", undefined, { x: 120, y: 40 });
    expect(p.x).toBe(150);
    expect(p.y).toBeCloseTo(50, 5);
  });

  it("alongFromPoint", () => {
    expect(alongFromPoint("top", { x: 12, y: 3 })).toBe(12);
    expect(alongFromPoint("left", { x: 12, y: 3 })).toBe(3);
  });
});
