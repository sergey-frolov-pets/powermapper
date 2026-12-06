import { describe, expect, it } from "vitest";
import {
  normalizeHeader,
  parseAttitude,
  parseInfluence,
  parseRole,
  suggestMapping,
} from "./fields";

describe("suggestMapping", () => {
  it("узнаёт шаблонные заголовки", () => {
    const map = suggestMapping(["id", "ФИО", "Должность", "role", "влияние", "team", "photo"]);
    expect(map).toEqual(["id", "name", "title", "role", "influence", "team", "photo"]);
  });

  it("дубликат поля уходит в extra", () => {
    const map = suggestMapping(["name", "имя"]);
    expect(map[0]).toBe("name");
    expect(map[1]).toMatch(/^extra:/);
  });

  it("нормализует пробелы и регистр", () => {
    expect(normalizeHeader(" Link To ")).toBe("link_to");
  });
});

describe("enum parsers", () => {
  it("role / influence / attitude алиасы", () => {
    expect(parseRole("sponsor")).toBe("E");
    expect(parseRole("D")).toBe("D");
    expect(parseInfluence("high")).toBe("L");
    expect(parseInfluence("medium")).toBe("M");
    expect(parseAttitude("ally")).toBe("+");
    expect(parseAttitude("++")).toBe("++");
    expect(parseRole("???")).toBeNull();
  });
});
