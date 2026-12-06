import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseCsv, parseCsvLine } from "./csv";

const here = dirname(fileURLToPath(import.meta.url));
const fixture = join(here, "../../../tests/fixtures/people-template.csv");

describe("parseCsvLine", () => {
  it("режет по запятой и уважает кавычки", () => {
    expect(parseCsvLine(`a,"b,c",d`)).toEqual(["a", "b,c", "d"]);
    expect(parseCsvLine(`"a""b",c`)).toEqual(['a"b', "c"]);
  });

  it("поддерживает ;", () => {
    expect(parseCsvLine("a;b;c", ";")).toEqual(["a", "b", "c"]);
  });
});

describe("parseCsv", () => {
  it("читает шаблон людей", () => {
    const text = readFileSync(fixture, "utf8");
    const rows = parseCsv(text);
    expect(rows[0]?.[0]).toBe("id");
    expect(rows[0]?.[1]).toBe("name");
    expect(rows).toHaveLength(4);
    expect(rows[1]?.[1]).toBe("Иванов");
    expect(rows[3]?.[1]).toBe("Сидоров, А.");
    expect(rows[3]?.[7]).toBe('заметка с "кавычками"');
  });

  it("выбирает ; если его больше", () => {
    const rows = parseCsv("id;name\n1;Ann\n");
    expect(rows).toEqual([
      ["id", "name"],
      ["1", "Ann"],
    ]);
  });

  it("пустой текст → []", () => {
    expect(parseCsv("")).toEqual([]);
    expect(parseCsv("\n\n")).toEqual([]);
  });
});
