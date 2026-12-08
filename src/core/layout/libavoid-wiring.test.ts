// @vitest-environment node
/**
 * Конвейер раскладки обязан реально использовать libavoid.
 *
 * BL-224 добавил `libavoid-route.ts`, но `routeOrthogonalBatch` не вызывался:
 * klient качал 476 КБ WASM, а трассы строились самописными эшелонами.
 * Тест ловит регресс «модуль подключён, но мёртв»: шпион на функцию +
 * инварианты геометрии на синтетической сетке.
 */
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("./libavoid-route", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./libavoid-route")>();
  return { ...actual, routeOrthogonalBatch: vi.fn(actual.routeOrthogonalBatch) };
});

import { computeLayout } from "@/core/layout/layout";
import { newDoc } from "@/core/model/doc";
import type { PowerMapDoc } from "@/core/model/doc";
import { blocked } from "@/core/layout/ortho";
import { ensureLibavoid, resetLibavoidForTests, routeOrthogonalBatch } from "./libavoid-route";

function gridDoc(): PowerMapDoc {
  const doc = newDoc("libavoid-wiring");
  // 3×3 сетка: связь a→c и d→f обязаны обходить среднюю карточку.
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
  doc.people = ids.map((id) => ({ id, name: `Узел ${id.toUpperCase()}` }));
  const coords: Record<string, { x: number; y: number }> = {
    a: { x: 0, y: 0 },
    b: { x: 300, y: 0 },
    c: { x: 600, y: 0 },
    d: { x: 0, y: 240 },
    e: { x: 300, y: 240 },
    f: { x: 600, y: 240 },
    g: { x: 0, y: 480 },
    h: { x: 300, y: 480 },
    i: { x: 600, y: 480 },
  };
  doc.positions = Object.fromEntries(
    ids.map((id) => [id, { ...coords[id], pinned: true }]),
  );
  doc.relations = [
    { id: "ac", kind: "influence", from: "a", to: "c" },
    { id: "df", kind: "influence", from: "d", to: "f" },
    { id: "ai", kind: "influence", from: "a", to: "i" },
    { id: "cg", kind: "influence", from: "c", to: "g" },
    { id: "gi", kind: "influence", from: "g", to: "i" },
    { id: "ag", kind: "influence", from: "a", to: "g" },
    { id: "ci", kind: "influence", from: "c", to: "i" },
  ];
  return doc;
}

describe("libavoid подключён к computeLayout", () => {
  it("роутер вызывается с карточками и связями", () => {
    const layout = computeLayout(gridDoc());
    expect(layout.links.length).toBeGreaterThan(0);
    expect(vi.mocked(routeOrthogonalBatch)).toHaveBeenCalled();
    const input = vi.mocked(routeOrthogonalBatch).mock.calls[0][0];
    expect(input.cards.length).toBeGreaterThanOrEqual(9);
    expect(input.edges.length).toBeGreaterThan(0);
  });

  it("маршруты не проходят сквозь чужие карточки и не «змейки»", () => {
    const layout = computeLayout(gridDoc());
    const boxes = layout.cards.map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y,
      width: c.width,
      height: c.height,
    }));
    for (const link of layout.links) {
      if (link.shape === "straight") continue;
      const own = new Set([link.relation.from, link.relation.to]);
      const foreign = boxes.filter((b) => !own.has(b.id));
      for (let i = 0; i < link.points.length - 1; i += 1) {
        const hit = foreign.some((b) => blocked(link.points[i], link.points[i + 1], [b]));
        expect(hit, `связь ${link.id} режет карточку на сегменте ${i}`).toBe(false);
      }
      expect(link.points.length, `связь ${link.id} слишком ломаная`).toBeLessThanOrEqual(10);
    }
  });
});

describe("откат, когда WASM недоступен", () => {
  it("computeLayout не падает и отдаёт пути старого роутера", () => {
    resetLibavoidForTests();
    const layout = computeLayout(gridDoc());
    expect(layout.links.length).toBeGreaterThan(0);
    for (const link of layout.links) {
      expect(link.points.length).toBeGreaterThanOrEqual(2);
    }
  });

  afterAll(async () => {
    await ensureLibavoid();
  });
});
