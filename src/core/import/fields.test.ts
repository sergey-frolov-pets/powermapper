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

  it("колонка свойства узнаётся по id или по подписи", () => {
    const sections = [
      {
        id: "budget",
        kind: "number" as const,
        label: "Бюджет",
        field: "budgetScore",
        codes: [],
        min: 0,
        max: 100,
        stops: [],
      },
      {
        id: "role",
        kind: "codes" as const,
        label: "Роль",
        field: "role",
        codes: [],
        min: 0,
        max: 100,
        stops: [],
      },
    ];
    expect(suggestMapping(["id", "Бюджет", "budget"], sections)).toEqual([
      "id",
      "extra:budgetScore",
      "extra:budgetScore",
    ]);
    expect(suggestMapping(["Роль"], sections)).toEqual(["role"]);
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
