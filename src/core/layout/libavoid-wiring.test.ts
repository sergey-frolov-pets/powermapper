// @vitest-environment node
/**
 * Конвейер раскладки обязан реально использовать libavoid.
 *
 * BL-224 добавил `libavoid-route.ts`, но `routeOrthogonalBatch` не вызывался:
 * клиент качал 476 КБ WASM, а трассы строились самописными эшелонами.
 * Тест ловит регресс «модуль подключён, но мёртв»: шпион на функцию +
 * инварианты геометрии на плотной сетке (порог libavoid — от 50 связей).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./libavoid-route", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./libavoid-route")>();
  return { ...actual, routeOrthogonalBatch: vi.fn(actual.routeOrthogonalBatch) };
});

import { computeLayout, setLibavoidEnabled } from "@/core/layout/layout";
import { newDoc } from "@/core/model/doc";
import type { PowerMapDoc } from "@/core/model/doc";
import { blocked } from "@/core/layout/ortho";
import { ensureLibavoid, resetLibavoidForTests, routeOrthogonalBatch } from "./libavoid-route";

/** 4×4 сетка и 60 связей: выше AVOID_MIN_EDGES, роутер обязан включиться. */
function denseDoc(): PowerMapDoc {
  const doc = newDoc("libavoid-wiring");
  const ids: string[] = [];
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const id = `n${row * 4 + col}`;
      ids.push(id);
      doc.people.push({ id, name: `Узел ${id}` });
      doc.positions[id] = { x: col * 300, y: row * 240, pinned: true };
    }
  }
  const relations: NonNullable<PowerMapDoc["relations"]> = [];
  for (let i = 0; i < ids.length; i += 1) {
    for (let k = 1; k <= 4; k += 1) {
      const to = (i * 7 + k * 5 + 1) % ids.length;
      if (to === i) continue;
      relations.push({ id: `r${i}-${k}`, kind: "influence", from: ids[i], to: ids[to] });
    }
  }
  doc.relations = relations;
  return doc;
}

describe("libavoid подключён к computeLayout", () => {
  beforeAll(() => {
    setLibavoidEnabled(true);
  });

  it("роутер вызывается с карточками и связями", () => {
    const layout = computeLayout(denseDoc());
    expect(layout.links.length).toBeGreaterThanOrEqual(50);
    expect(vi.mocked(routeOrthogonalBatch)).toHaveBeenCalled();
    const input = vi.mocked(routeOrthogonalBatch).mock.calls[0][0];
    expect(input.cards.length).toBeGreaterThanOrEqual(16);
    expect(input.edges.length).toBeGreaterThanOrEqual(50);
  });

  it("маршруты не проходят сквозь чужие карточки и не «змейки»", () => {
    const layout = computeLayout(denseDoc());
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
      expect(link.points.length, `связь ${link.id} слишком ломаная`).toBeLessThanOrEqual(12);
    }
  });
});

describe("откат, когда WASM недоступен", () => {
  beforeAll(() => {
    setLibavoidEnabled(false);
  });

  it("computeLayout не падает и отдаёт пути старого роутера", () => {
    resetLibavoidForTests();
    const layout = computeLayout(denseDoc());
    expect(layout.links.length).toBeGreaterThan(0);
    for (const link of layout.links) {
      expect(link.points.length).toBeGreaterThanOrEqual(2);
    }
  });

  afterAll(async () => {
    await ensureLibavoid();
  });
});
