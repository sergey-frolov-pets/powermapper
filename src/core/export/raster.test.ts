import { describe, expect, it } from "vitest";
import { scaleSvgExport } from "@/core/export/raster";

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
