import { describe, expect, it } from "vitest";
import { SNAP_GRID, snapCard } from "@/core/layout/snap";
import type { PlacedCard } from "@/core/layout/layout";

const card = (id: string, x: number, y: number, width = 100, height = 40): PlacedCard =>
  ({ id, x, y, width, height, person: { id, name: id } }) as unknown as PlacedCard;

const cards = [card("a", 0, 0), card("b", 300, 200)];

describe("snapCard", () => {
  it("притягивает левый край к левому краю соседа", () => {
    const r = snapCard(cards, "tmp", 3, 500, 100, 40);
    expect(r.x).toBe(0);
    expect(r.guides.some((g) => g.axis === "x" && g.at === 0)).toBe(true);
  });

  it("притягивает центр к центру соседа", () => {
    // центр соседа b по x = 350, у нас центр = 297 + 50 = 347 — разница 3
    const r = snapCard(cards, "tmp", 297, 500, 100, 40);
    expect(r.x).toBe(300);
  });

  it("притягивает по вертикали к верхнему краю", () => {
    const r = snapCard(cards, "tmp", 900, 197, 100, 40);
    expect(r.y).toBe(200);
    expect(r.guides.some((g) => g.axis === "y" && g.at === 200)).toBe(true);
  });

  it("без соседей округляет к сетке", () => {
    const r = snapCard([], "tmp", 123, 77, 100, 40);
    expect(r.x).toBe(Math.round(123 / SNAP_GRID) * SNAP_GRID);
    expect(r.y).toBe(Math.round(77 / SNAP_GRID) * SNAP_GRID);
    expect(r.guides).toHaveLength(0);
  });

  it("дальше порога не притягивает к соседу", () => {
    const r = snapCard(cards, "tmp", 40, 500, 100, 40);
    expect(r.x).toBe(Math.round(40 / SNAP_GRID) * SNAP_GRID);
  });
});
