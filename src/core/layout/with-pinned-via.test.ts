import { describe, expect, it } from "vitest";
import { linkGeometryDelta, withPinned, withPinnedMany } from "./layout";
import { newDoc, type PowerMapDoc } from "@/core/model/doc";

function docWithBentLink(): PowerMapDoc {
  return {
    ...newDoc("t"),
    people: [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
      { id: "c", name: "C" },
    ],
    relations: [
      {
        id: "ab",
        kind: "influence",
        from: "a",
        to: "b",
        via: [
          { x: 100, y: 50 },
          { x: 100, y: 150 },
        ],
        label: "путь",
        labelAt: { x: 100, y: 100 },
        fromSide: "right",
        toSide: "left",
        fromAlong: 40,
        toAlong: 40,
      },
      {
        id: "ac",
        kind: "reports",
        from: "a",
        to: "c",
        via: [{ x: 50, y: 200 }],
      },
    ],
    positions: {
      a: { x: 0, y: 0, pinned: true },
      b: { x: 200, y: 100, pinned: true },
      c: { x: 0, y: 300, pinned: true },
    },
  };
}

describe("linkGeometryDelta", () => {
  it("одинаковый сдвиг обоих концов", () => {
    expect(linkGeometryDelta({ dx: 10, dy: 20 }, { dx: 10, dy: 20 })).toEqual({
      dx: 10,
      dy: 20,
    });
  });

  it("один конец — его сдвиг", () => {
    expect(linkGeometryDelta({ dx: 30, dy: 0 }, null)).toEqual({ dx: 30, dy: 0 });
    expect(linkGeometryDelta(null, { dx: 0, dy: 12 })).toEqual({ dx: 0, dy: 12 });
  });

  it("разные сдвиги — среднее", () => {
    expect(linkGeometryDelta({ dx: 0, dy: 0 }, { dx: 10, dy: 20 })).toEqual({
      dx: 5,
      dy: 10,
    });
  });
});

describe("withPinned: via и labelAt", () => {
  it("сдвигает via/labelAt связей перенесённой карточки", () => {
    const doc = docWithBentLink();
    const next = withPinned(doc, "a", 40, 10, { x: 0, y: 0 });
    const ab = next.relations.find((r) => r.id === "ab")!;
    expect(ab.via).toEqual([
      { x: 140, y: 60 },
      { x: 140, y: 160 },
    ]);
    expect(ab.labelAt).toEqual({ x: 140, y: 110 });
    // right/left — вертикальные грани: along += dy
    expect(ab.fromAlong).toBe(50);
    const ac = next.relations.find((r) => r.id === "ac")!;
    expect(ac.via).toEqual([{ x: 90, y: 210 }]);
  });

  it("группа: via сдвигается один раз при переносе обоих концов", () => {
    const doc = docWithBentLink();
    const next = withPinnedMany(doc, [
      { id: "a", x: 30, y: 20, prev: { x: 0, y: 0 } },
      { id: "b", x: 230, y: 120, prev: { x: 200, y: 100 } },
    ]);
    const ab = next.relations.find((r) => r.id === "ab")!;
    // δ = (30,20) у обоих — один сдвиг, не два.
    expect(ab.via).toEqual([
      { x: 130, y: 70 },
      { x: 130, y: 170 },
    ]);
    expect(ab.labelAt).toEqual({ x: 130, y: 120 });
    expect(ab.fromAlong).toBe(60);
    expect(ab.toAlong).toBe(60);
  });
});
