import { describe, expect, it } from "vitest";
import { isTitleTaken, normalizeTitle, uniqueTitle } from "@/core/library/titles";

describe("уникальные имена карт", () => {
  const existing = [
    { id: "a", title: "Карта влияния" },
    { id: "b", title: "Клиенты" },
  ];

  it("нормализует пробелы", () => {
    expect(normalizeTitle("  Карта   влияния ")).toBe("Карта влияния");
  });

  it("ловит совпадение без регистра", () => {
    expect(isTitleTaken("карта ВЛИЯНИЯ", existing)).toBe(true);
    expect(isTitleTaken("карта ВЛИЯНИЯ", existing, "a")).toBe(false);
    expect(isTitleTaken("Новая", existing)).toBe(false);
  });

  it("подбирает свободный суффикс", () => {
    expect(uniqueTitle("Карта влияния", existing)).toBe("Карта влияния (2)");
    expect(uniqueTitle("Новая", existing)).toBe("Новая");
    expect(uniqueTitle("Карта влияния", existing, "a")).toBe("Карта влияния");
  });
});
