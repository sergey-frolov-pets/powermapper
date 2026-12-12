import { describe, expect, it } from "vitest";
import { EXPORT_PIXEL_SCALE, fitImageSize, scaledExportSize, sizeFromSide } from "./size";

describe("sizeFromSide", () => {
  it("высота вдвое больше ширины: заданная ширина не схлопывает отношение в 1", () => {
    expect(sizeFromSide("width", 3000, 2)).toEqual({ width: 2048, height: 4096 });
    expect(sizeFromSide("height", 3000, 2)).toEqual({ width: 1500, height: 3000 });
  });

  it("ширина вдвое больше высоты", () => {
    expect(sizeFromSide("height", 3000, 0.5)).toEqual({ width: 4096, height: 2048 });
    expect(sizeFromSide("width", 800, 0.5)).toEqual({ width: 800, height: 400 });
  });

  it("слишком маленькая сторона поднимает обе, пропорция та же", () => {
    expect(sizeFromSide("width", 10, 800 / 1200)).toEqual({ width: 96, height: 64 });
  });

  it("потолок 4096 держит отношение 1200×800", () => {
    expect(sizeFromSide("width", 6000, 800 / 1200)).toEqual({
      width: 4096,
      height: Math.round(4096 * (800 / 1200)),
    });
  });
});

describe("scaledExportSize", () => {
  it("авто-экспорт — 2× кадр, не исходный 1×", () => {
    expect(scaledExportSize({ width: 400, height: 800 }, EXPORT_PIXEL_SCALE)).toEqual({
      width: 800,
      height: 1600,
    });
  });
});

describe("fitImageSize", () => {
  it("квадрат у потолка остаётся квадратом", () => {
    expect(fitImageSize(8000, 8000)).toEqual({ width: 4096, height: 4096 });
  });
});
