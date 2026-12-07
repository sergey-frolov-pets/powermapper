// @vitest-environment node
/**
 * Стабильность маршрутов (BL: связи не «скачут» после перетаскивания).
 * Сдвиг одной карточки не должен менять геометрию связей, которые её не касаются.
 */
import { describe, expect, it } from "vitest";
import { computeLayout } from "@/core/layout/layout";
import { newDoc } from "@/core/model/doc";
import type { PowerMapDoc } from "@/core/model/doc";

function docWith(moveA: number): PowerMapDoc {
  const doc = newDoc("stability");
  doc.people = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, name: id.toUpperCase() }));
  doc.relations = [
    { id: "ab", kind: "influence", from: "a", to: "b" },
    { id: "bc", kind: "influence", from: "b", to: "c" },
    { id: "de", kind: "influence", from: "d", to: "e" },
    { id: "ef", kind: "influence", from: "e", to: "f" },
    { id: "ad", kind: "influence", from: "a", to: "d" },
    { id: "cf", kind: "influence", from: "c", to: "f" },
  ];
  doc.positions = {
    a: { x: 0, y: moveA, pinned: true },
    b: { x: 0, y: 220, pinned: true },
    c: { x: 0, y: 440, pinned: true },
    d: { x: 420, y: 0, pinned: true },
    e: { x: 420, y: 220, pinned: true },
    f: { x: 420, y: 440, pinned: true },
  };
  return doc;
}

function points(doc: PowerMapDoc, id: string) {
  const link = computeLayout(doc).links.find((l) => l.id === id);
  return link?.points.map((p) => `${p.x},${p.y}`).join(" ");
}

describe("стабильность маршрутов при перетаскивании", () => {
  it("связи вне затронутой карточки не меняют геометрию", () => {
    const before = docWith(0);
    const after = docWith(80);
    expect(points(after, "de")).toBe(points(before, "de"));
    expect(points(after, "ef")).toBe(points(before, "ef"));
  });
});
