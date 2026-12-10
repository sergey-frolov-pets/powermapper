import { describe, expect, it } from "vitest";
import { scaleSvgExport, resizeSvgExport } from "@/core/export/raster";

describe("scaleSvgExport", () => {
  it("удваивает width/height, viewBox не трогает", () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 50"></svg>';
    const out = scaleSvgExport(svg, 2);
    expect(out).toContain('width="200"');
    expect(out).toContain('height="100"');
    expect(out).toContain('viewBox="0 0 100 50"');
  });
});

describe("resizeSvgExport", () => {
  it("ставит точные width/height, viewBox не трогает", () => {
    const svg = '<svg xmlns="x" width="800" height="600" viewBox="0 0 800 600"></svg>';
    const out = resizeSvgExport(svg, { width: 1920, height: 1080 });
    expect(out).toContain('width="1920"');
    expect(out).toContain('height="1080"');
    expect(out).toContain('viewBox="0 0 800 600"');
  });

  it("без размеров в root — возвращает как есть", () => {
    const svg = '<svg xmlns="x"></svg>';
    expect(resizeSvgExport(svg, { width: 100, height: 50 })).toBe(svg);
  });
});
