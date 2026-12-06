import { describe, expect, it } from "vitest";
import {
  cameraForOverview,
  cameraForRect,
  frameToWorldPan,
  normToWorld,
  worldPanToFrame,
  worldToNorm,
} from "@/core/present/layout-camera";

const layout = { width: 1000, height: 800, origin: { x: -50, y: -20 } };

describe("layout-camera", () => {
  it("нормализует мировые координаты относительно origin", () => {
    expect(worldToNorm(-50, -20, layout)).toEqual({ x: 0, y: 0 });
    expect(worldToNorm(450, 380, layout)).toEqual({ x: 0.5, y: 0.5 });
    expect(normToWorld(0.5, 0.5, layout)).toEqual({ x: 450, y: 380 });
  });

  it("обзор целится в центр карты", () => {
    const frame = cameraForOverview(layout, { width: 1280, height: 720 });
    expect(frame.anchorX).toBeCloseTo(0.5);
    expect(frame.anchorY).toBeCloseTo(0.5);
    expect(frame.scale).toBeGreaterThan(0);
  });

  it("кадр по rect ставит якорь в центр области и увеличивает scale", () => {
    const overview = cameraForOverview(layout);
    const detail = cameraForRect({ x: 100, y: 100, width: 120, height: 80 }, layout);
    expect(detail.scale).toBeGreaterThan(overview.scale);
    expect(detail.anchorX).toBeCloseTo((100 + 60 - layout.origin.x) / layout.width);
  });

  it("frameToWorldPan / worldPanToFrame обратимы", () => {
    const frame = cameraForRect({ x: 200, y: 150, width: 160, height: 100 }, layout);
    const pan = frameToWorldPan(frame, layout, 1280, 720);
    const back = worldPanToFrame(
      { ...pan, viewportWidth: 1280, viewportHeight: 720 },
      layout,
    );
    expect(back.anchorX).toBeCloseTo(frame.anchorX, 5);
    expect(back.anchorY).toBeCloseTo(frame.anchorY, 5);
    expect(back.scale).toBeCloseTo(frame.scale, 5);
  });
});
