import { describe, expect, it } from "vitest";
import {
  LINE_HEIGHT,
  PAD_TOP,
  groupByLine,
  issueBands,
  lineRange,
  scrollTopFor,
  splitLines,
} from "@/core/import-issues";

const issue = (line: number, message: string, col = 0) => ({ line, col, message });

describe("lineRange", () => {
  const text = "a\nbb\n\nccc";

  it("находит границы строк", () => {
    expect(lineRange(text, 1)).toEqual({ start: 0, end: 1 });
    expect(lineRange(text, 2)).toEqual({ start: 2, end: 4 });
    expect(lineRange(text, 3)).toEqual({ start: 5, end: 5 });
    expect(lineRange(text, 4)).toEqual({ start: 6, end: 9 });
  });

  it("зажимает номера вне диапазона", () => {
    expect(lineRange(text, 0)).toEqual({ start: 0, end: 1 });
    expect(lineRange(text, 99)).toEqual({ start: 6, end: 9 });
    expect(lineRange(text, Number.NaN)).toEqual({ start: 0, end: 1 });
  });

  it("работает с \\r\\n и пустым текстом", () => {
    expect(lineRange("x\r\ny", 2)).toEqual({ start: 3, end: 4 });
    expect(lineRange("", 1)).toEqual({ start: 0, end: 0 });
  });
});

describe("groupByLine", () => {
  it("склеивает сообщения одной строки и сортирует", () => {
    const groups = groupByLine([issue(5, "второе"), issue(2, "первое"), issue(5, "ещё")]);
    expect(groups).toEqual([
      { line: 2, message: "первое" },
      { line: 5, message: "второе; ещё" },
    ]);
  });

  it("пустой список — пустая группировка", () => {
    expect(groupByLine([])).toEqual([]);
  });
});

describe("issueBands", () => {
  it("считает вертикальное смещение и видимость", () => {
    const bands = issueBands([issue(1, "a"), issue(3, "b"), issue(10, "c")], 5, 0);
    expect(bands.map((b) => Math.round(b.top))).toEqual([PAD_TOP, PAD_TOP + 2 * LINE_HEIGHT, PAD_TOP + 9 * LINE_HEIGHT]);
    expect(bands.map((b) => b.visible)).toEqual([true, true, false]);
  });

  it("учитывает прокрутку", () => {
    const [band] = issueBands([issue(3, "b")], 10, LINE_HEIGHT);
    expect(band.top).toBe(PAD_TOP + LINE_HEIGHT);
  });
});

describe("scrollTopFor", () => {
  it("центрирует строку", () => {
    expect(scrollTopFor(1, 180, 40)).toBe(0);
    expect(scrollTopFor(20, 180, 40)).toBe(19 * LINE_HEIGHT - 90 + LINE_HEIGHT);
  });

  it("не уходит за начало и конец", () => {
    expect(scrollTopFor(0, 180, 40)).toBe(0);
    expect(scrollTopFor(999, 180, 3)).toBeGreaterThanOrEqual(0);
  });
});

describe("splitLines", () => {
  it("делит как textarea (только \\n)", () => {
    expect(splitLines("a\nb\n")).toEqual(["a", "b", ""]);
    expect(splitLines("a\r\nb")).toEqual(["a\r", "b"]);
  });
});
