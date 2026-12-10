import { describe, expect, it } from "vitest";
import { newDoc } from "@/core/model/doc";
import type { Person, PowerMapDoc } from "@/core/model/doc";
import { autoRelayout, pinnedCount, separateAroundPinned } from "@/core/layout/relayout";
import { computeLayout } from "@/core/layout/layout";
import type { PlacedCard } from "@/core/layout/layout";

function doc(people: Person[], positions: PowerMapDoc["positions"] = {}): PowerMapDoc {
  return { ...newDoc("Раскладка"), people, positions };
}

function card(id: string, x: number, y: number, pinned = false): PlacedCard {
  return {
    id,
    person: { id, name: id },
    x,
    y,
    width: 120,
    height: 60,
    depth: 0,
    pinned,
  };
}

function overlaps(a: PlacedCard, b: PlacedCard): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

describe("separateAroundPinned", () => {
  it("закреплённую не двигает, свободную сдвигает вниз", () => {
    const out = separateAroundPinned([card("pin", 0, 0, true), card("free", 0, 0)], 10);
    const pin = out.find((c) => c.id === "pin")!;
    const free = out.find((c) => c.id === "free")!;
    expect(pin).toMatchObject({ x: 0, y: 0 });
    expect(free.y).toBeGreaterThanOrEqual(pin.height);
    expect(overlaps(pin, free)).toBe(false);
  });

  it("свободные не сваливаются друг на друга", () => {
    const out = separateAroundPinned(
      [card("pin", 0, 0, true), card("a", 0, 0), card("b", 0, 0), card("c", 0, 0)],
      8,
    );
    for (let i = 0; i < out.length; i += 1) {
      for (let j = i + 1; j < out.length; j += 1) {
        expect(overlaps(out[i], out[j])).toBe(false);
      }
    }
  });

  it("порядок карточек в массиве сохраняется", () => {
    const input = [card("b", 0, 0), card("a", 0, 0, true)];
    expect(separateAroundPinned(input).map((c) => c.id)).toEqual(["b", "a"]);
  });
});

describe("autoRelayout", () => {
  const people: Person[] = [
    { id: "ceo", name: "Ген" },
    { id: "cfo", name: "Фин" },
    { id: "ops", name: "Опер" },
  ];

  it("закреплённая позиция остаётся ровно там же", () => {
    const src = doc(people, { cfo: { x: 900, y: 700, pinned: true } });
    const next = autoRelayout(src);
    expect(next.positions.cfo).toEqual({ x: 900, y: 700, pinned: true });
  });

  it("свободные получают мягкие позиции и не налезают на закреплённую", () => {
    const src = doc(people, { ceo: { x: 0, y: 0, pinned: true } });
    const next = autoRelayout(src);
    expect(next.positions.ceo?.pinned).toBe(true);
    for (const id of ["cfo", "ops"]) {
      expect(next.positions[id]?.pinned).toBe(false);
    }
    // Габариты берём из раскладки: полная карточка высотой ~130–150 px,
    // прежняя рамка 200×90 больше не описывает карточку.
    const boxes = new Map(computeLayout(src).cards.map((c) => [c.id, c]));
    const pinnedBox = boxes.get("ceo")!;
    for (const id of ["cfo", "ops"]) {
      const p = next.positions[id]!;
      const own = boxes.get(id)!;
      const clash =
        p.x < pinnedBox.x + pinnedBox.width && pinnedBox.x < p.x + own.width &&
        p.y < pinnedBox.y + pinnedBox.height && pinnedBox.y < p.y + own.height;
      expect(clash).toBe(false);
    }
  });

  it("повторный вызов ничего не сдвигает", () => {
    const once = autoRelayout(doc(people));
    const twice = autoRelayout(once);
    expect(twice.positions).toEqual(once.positions);
  });

  it("keepPins=false снимает и закреплённые", () => {
    const src = doc(people, { cfo: { x: 900, y: 700, pinned: true } });
    const next = autoRelayout(src, undefined, { keepPins: false });
    expect(next.positions.cfo?.pinned).toBe(false);
    expect(next.positions.cfo).not.toEqual({ x: 900, y: 700, pinned: true });
  });

  it("keepPins=false стирает ручные via и labelAt связей", () => {
    const src = {
      ...doc(people),
      relations: [
        {
          id: "r1",
          from: "ceo",
          to: "cfo",
          via: [{ x: 500, y: 900 }],
          labelAt: { x: 10, y: 20 },
        },
        { id: "r2", from: "cfo", to: "coo" },
      ] as PowerMapDoc["relations"],
    };
    const next = autoRelayout(src, undefined, { keepPins: false });
    expect(next.relations[0].via).toBeUndefined();
    expect(next.relations[0].labelAt).toBeUndefined();
    expect(next.relations[1].via).toBeUndefined();
  });

  it("keepPins=true сохраняет ручные via", () => {
    const src = {
      ...doc(people),
      relations: [
        { id: "r1", from: "ceo", to: "cfo", via: [{ x: 500, y: 900 }] } as PowerMapDoc["relations"][number],
      ],
    };
    const next = autoRelayout(src, undefined, { keepPins: true });
    expect(next.relations[0].via).toEqual([{ x: 500, y: 900 }]);
  });

  it("без позиций раскладка всё равно даёт координаты всем", () => {
    const next = autoRelayout(doc(people));
    for (const p of people) expect(next.positions[p.id]).toBeTruthy();
  });
});

describe("pinnedCount", () => {
  it("считает только явно закреплённые", () => {
    const src = doc(
      [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }],
      { a: { x: 0, y: 0, pinned: true }, b: { x: 1, y: 1, pinned: false }, c: { x: 2, y: 2 } },
    );
    expect(pinnedCount(src)).toBe(1);
  });
});
