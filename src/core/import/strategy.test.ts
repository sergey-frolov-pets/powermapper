import { describe, expect, it } from "vitest";
import { newDoc, type PowerMapDoc } from "@/core/model/doc";
import { applyImportStrategy, normalizePersonName, previewImport } from "./strategy";

function docWith(
  people: { id: string; name: string; title?: string; team?: string }[],
): PowerMapDoc {
  const doc = newDoc("base");
  doc.people = people.map((p) => ({ ...p }));
  doc.teams = [...new Set(people.map((p) => p.team).filter(Boolean))].map((id) => ({
    id: id!,
    label: id!,
  }));
  return doc;
}

describe("normalizePersonName", () => {
  it("схлопывает пробелы и регистр", () => {
    expect(normalizePersonName("  Иван   Петров ")).toBe("иван петров");
  });
});

describe("applyImportStrategy", () => {
  it("replace подменяет людей, сохраняет meta.id", () => {
    const base = docWith([{ id: "a", name: "Аня" }]);
    base.meta.id = "keep-me";
    const incoming = docWith([{ id: "b", name: "Боря" }]);
    const { doc, diff } = applyImportStrategy(base, incoming, "replace");
    expect(doc.meta.id).toBe("keep-me");
    expect(doc.people.map((p) => p.id)).toEqual(["b"]);
    expect(diff.summary.removed).toBe(1);
    expect(diff.summary.added).toBe(1);
  });

  it("update-id обновляет и добавляет, не удаляет", () => {
    const base = docWith([
      { id: "a", name: "Аня", title: "old" },
      { id: "c", name: "Катя" },
    ]);
    const incoming = docWith([
      { id: "a", name: "Аня", title: "new" },
      { id: "b", name: "Боря" },
    ]);
    const { doc, diff } = applyImportStrategy(base, incoming, "update-id");
    expect(doc.people.map((p) => p.id).sort()).toEqual(["a", "b", "c"]);
    expect(doc.people.find((p) => p.id === "a")?.title).toBe("new");
    expect(diff.summary.updated).toBe(1);
    expect(diff.summary.added).toBe(1);
    expect(diff.summary.kept).toBe(1);
    expect(diff.summary.removed).toBe(0);
  });

  it("merge-name склеивает по ФИО и переназначает связи", () => {
    const base = docWith([{ id: "old-a", name: "Анна Иванова", title: "old" }]);
    base.relations = [];
    const incoming = docWith([
      { id: "p1", name: "анна  иванова", title: "CEO" },
      { id: "p2", name: "Пётр", title: "CTO" },
    ]);
    incoming.relations = [
      { id: "r1", from: "p1", to: "p2", kind: "reports" },
    ];
    const { doc, diff } = applyImportStrategy(base, incoming, "merge-name");
    expect(doc.people).toHaveLength(2);
    const anna = doc.people.find((p) => normalizePersonName(p.name) === "анна иванова");
    expect(anna?.id).toBe("old-a");
    expect(anna?.title).toBe("CEO");
    expect(diff.summary.updated).toBe(1);
    expect(diff.summary.added).toBe(1);
    expect(doc.relations[0]).toMatchObject({ from: "old-a", kind: "reports" });
  });
});

describe("previewImport", () => {
  it("совпадает с apply для update-id", () => {
    const base = docWith([{ id: "a", name: "Аня" }]);
    const incoming = docWith([{ id: "a", name: "Аня", title: "x" }]);
    const preview = previewImport(base, incoming, "update-id");
    const applied = applyImportStrategy(base, incoming, "update-id").diff;
    expect(preview.summary).toEqual(applied.summary);
  });
});
