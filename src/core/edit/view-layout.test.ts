import { describe, expect, it } from "vitest";
import { switchCardView } from "@/core/edit/view-layout";
import { newDoc, type PowerMapDoc } from "@/core/model/doc";

function map(): PowerMapDoc {
  const doc = newDoc("Вид");
  doc.people = [
    { id: "a", name: "Анна" },
    { id: "b", name: "Борис" },
  ];
  doc.relations = [
    {
      id: "r1",
      from: "a",
      to: "b",
      kind: "influence",
      label: "бюджет",
      via: [{ x: 10, y: 20 }],
      labelAt: { x: 30, y: 40 },
    },
  ];
  doc.positions = { a: { x: 100, y: 200, pinned: true } };
  return doc;
}

describe("снимки полного и компактного вида", () => {
  it("возвращает карточки, подпись и линию на свои места", () => {
    const full = map();
    const compact = switchCardView(full, "full", "compact", [
      { id: "a", x: 100, y: 200 },
      { id: "b", x: 300, y: 80 },
    ]);
    expect(compact.positions).toEqual({});
    expect(compact.relations[0]?.via).toBeUndefined();
    expect(compact.relations[0]?.labelAt).toBeUndefined();
    expect(compact.relations[0]?.label).toBe("бюджет");

    const moved: PowerMapDoc = {
      ...compact,
      positions: { b: { x: 12, y: 14, pinned: true } },
      relations: compact.relations.map((rel) =>
        rel.id === "r1" ? { ...rel, via: [{ x: 1, y: 2 }], labelAt: { x: 3, y: 4 } } : rel,
      ),
    };
    const back = switchCardView(moved, "compact", "full", [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 12, y: 14 },
    ]);
    expect(back.positions.a).toEqual({ x: 100, y: 200, pinned: true });
    expect(back.positions.b).toEqual({ x: 300, y: 80 });
    expect(back.relations[0]?.via).toEqual([{ x: 10, y: 20 }]);
    expect(back.relations[0]?.labelAt).toEqual({ x: 30, y: 40 });

    const again = switchCardView(back, "full", "compact", [
      { id: "a", x: 100, y: 200 },
      { id: "b", x: 300, y: 80 },
    ]);
    expect(again.positions.b).toEqual({ x: 12, y: 14, pinned: true });
    expect(again.relations[0]?.via).toEqual([{ x: 1, y: 2 }]);
    expect(again.relations[0]?.labelAt).toEqual({ x: 3, y: 4 });
    expect(again.relations[0]?.label).toBe("бюджет");
  });
});
