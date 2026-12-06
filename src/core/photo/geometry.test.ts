import { describe, expect, it } from "vitest";
import { squareCrop } from "./geometry";

describe("squareCrop", () => {
  it("центрирует квадрат и ограничивает max", () => {
    expect(squareCrop(800, 600, 256)).toEqual({
      sx: 100,
      sy: 0,
      side: 600,
      out: 256,
    });
  });

  it("не увеличивает мелкоe", () => {
    expect(squareCrop(40, 40, 256).out).toBe(40);
  });

  it("минимум 24", () => {
    expect(squareCrop(10, 10, 256).out).toBe(24);
  });
});
