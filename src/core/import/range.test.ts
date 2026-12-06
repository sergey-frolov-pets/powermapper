import { describe, expect, it } from "vitest";
import {
  colLettersToIndex,
  formatA1Range,
  indexToColLetters,
  parseA1Range,
  sliceGrid,
} from "./range";
import type { SheetGrid } from "./types";

const grid: SheetGrid = [
  ["id", "name", "title", "role"],
  ["p1", "Иванов", "CEO", "sponsor"],
  ["p2", "Петрова", "CFO", "ally"],
  ["p3", "Сидоров", "CTO", "blocker"],
];

describe("col letters", () => {
  it("A/Z/AA", () => {
    expect(colLettersToIndex("A")).toBe(0);
    expect(colLettersToIndex("Z")).toBe(25);
    expect(colLettersToIndex("AA")).toBe(26);
    expect(indexToColLetters(0)).toBe("A");
    expect(indexToColLetters(25)).toBe("Z");
    expect(indexToColLetters(26)).toBe("AA");
  });
});

describe("parseA1Range", () => {
  it("пустой текст — весь лист", () => {
    expect(parseA1Range("", grid)).toEqual({
      startRow: 0,
      endRow: 3,
      startCol: 0,
      endCol: 3,
    });
  });

  it("A1:B2", () => {
    expect(parseA1Range("A1:B2", grid)).toEqual({
      startRow: 0,
      endRow: 1,
      startCol: 0,
      endCol: 1,
    });
  });

  it("колонки B:D", () => {
    expect(parseA1Range("B:D", grid)).toEqual({
      startRow: 0,
      endRow: 3,
      startCol: 1,
      endCol: 3,
    });
  });

  it("строки 2:3", () => {
    expect(parseA1Range("2:3", grid)).toEqual({
      startRow: 1,
      endRow: 2,
      startCol: 0,
      endCol: 3,
    });
  });

  it("одна ячейка", () => {
    expect(parseA1Range("C2", grid)).toEqual({
      startRow: 1,
      endRow: 1,
      startCol: 2,
      endCol: 2,
    });
  });

  it("ошибка на мусоре", () => {
    expect(() => parseA1Range("??", grid)).toThrow(/Неверный/);
  });
});

describe("sliceGrid", () => {
  it("вырезает прямоугольник", () => {
    const range = parseA1Range("A1:B2", grid);
    expect(sliceGrid(grid, range)).toEqual([
      ["id", "name"],
      ["p1", "Иванов"],
    ]);
    expect(formatA1Range(range)).toBe("A1:B2");
  });
});
