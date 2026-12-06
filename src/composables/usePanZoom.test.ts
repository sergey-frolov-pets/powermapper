import { describe, expect, it } from "vitest";
import { parseZoomPercent, usePanZoom, PAN_ZOOM_MAX, PAN_ZOOM_MIN } from "./usePanZoom";

describe("parseZoomPercent", () => {
  it("читает число и процент", () => {
    expect(parseZoomPercent("100")).toBe(1);
    expect(parseZoomPercent("85%")).toBeCloseTo(0.85);
    expect(parseZoomPercent(" 120 % ")).toBeCloseTo(1.2);
    expect(parseZoomPercent("50,5")).toBeCloseTo(0.505);
  });

  it("отклоняет мусор", () => {
    expect(parseZoomPercent("")).toBeNull();
    expect(parseZoomPercent("%")).toBeNull();
    expect(parseZoomPercent("abc")).toBeNull();
  });
});

describe("usePanZoom.setScaleAt", () => {
  it("ставит масштаб вокруг якоря и клипает границы", () => {
    const pan = usePanZoom({ scale: 1, tx: 0, ty: 0 });
    pan.setScaleAt(100, 50, 2);
    expect(pan.scale.value).toBe(2);
    // мир (100, 50) остаётся под (100, 50)
    expect(pan.screenToWorld(100, 50)).toEqual({ x: 100, y: 50 });

    pan.setScaleAt(100, 50, 0.01);
    expect(pan.scale.value).toBe(PAN_ZOOM_MIN);
    pan.setScaleAt(100, 50, 99);
    expect(pan.scale.value).toBe(PAN_ZOOM_MAX);
  });
});
