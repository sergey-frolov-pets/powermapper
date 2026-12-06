import { describe, expect, it } from "vitest";
import { announceSelection, canvasAriaLabel } from "@/core/a11y/announce";
import { newDoc } from "@/core/model/doc";
import { emptySelection } from "@/core/selection";

describe("announce", () => {
  it("пустое выделение", () => {
    expect(announceSelection(null, emptySelection())).toBe("Ничего не выбрано");
  });

  it("имя карточки и связь", () => {
    const doc = newDoc("Тест");
    doc.people.push({ id: "a", name: "Анна", title: "CEO" });
    doc.relations.push({
      id: "r1",
      from: "a",
      to: "a",
      kind: "influence",
      linkType: "supporter",
    });
    const text = announceSelection(doc, { cards: ["a"], edges: ["r1"], teams: [] });
    expect(text).toContain("Анна, CEO");
    expect(text).toContain("1 связь");
  });

  it("aria-label холста", () => {
    const doc = newDoc("Север");
    expect(canvasAriaLabel(doc)).toContain("Север");
    expect(canvasAriaLabel(null)).toContain("Холст");
  });
});
