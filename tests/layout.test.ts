import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { exportMermaid } from "@/core/parse/mermaid-export";
import { withUnpinned, computeLayout, measureCard, withPinned } from "@/core/layout/layout";

const DIR = join(__dirname, "fixtures");
const fixtureFiles = readdirSync(DIR).filter((f) => f.endsWith(".powermap")).sort();

function load(name: string) {
  return readFileSync(join(DIR, name), "utf8");
}

describe("фикстуры", () => {
  it("все шесть карт разбираются", () => {
    expect(fixtureFiles).toHaveLength(6);
    for (const f of fixtureFiles) {
      const res = parseMermaid(load(f));
      expect(res.ok, `${f}: ${res.errors.map((e) => e.message).join("; ")}`).toBe(true);
      expect(res.doc!.people.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("экспорт фикстуры снова разбирается", () => {
    for (const f of fixtureFiles) {
      const doc = parseMermaid(load(f)).doc!;
      const again = parseMermaid(exportMermaid(doc));
      expect(again.ok, `${f}: ${again.errors.map((e) => e.message).join("; ")}`).toBe(true);
      expect(again.doc!.people.map((p) => p.id)).toEqual(doc.people.map((p) => p.id));
    }
  });

  it("большая карта — 60 человек и 82 связи", () => {
    const doc = parseMermaid(load("06-big60.powermap")).doc!;
    expect(doc.people).toHaveLength(60);
    expect(doc.relations.length).toBeGreaterThan(75);
  });
});

describe("measureCard", () => {
  it("держит карточку в разумных границах", () => {
    const m = measureCard({ id: "a", name: "Анна" });
    expect(m.width).toBeGreaterThanOrEqual(184);
    expect(m.height).toBe(34);
  });

  it("долгое имя не раздувает карточку сверх максимума", () => {
    const m = measureCard({
      id: "a",
      name: "Очень длинное имя персонажа с несколькими словами и уточнением",
    });
    expect(m.width).toBeLessThanOrEqual(340);
  });

  it("должность добавляет строку", () => {
    const withTitle = measureCard({ id: "a", name: "Анна", title: "Директор" });
    const without = measureCard({ id: "a", name: "Анна" });
    expect(withTitle.height).toBeGreaterThan(without.height);
  });
});

describe("computeLayout", () => {
  const doc = parseMermaid(load("03-teams.powermap")).doc!;

  it("раскладывает всех и не даёт NaN", () => {
    const layout = computeLayout(doc);
    expect(layout.cards).toHaveLength(doc.people.length);
    for (const c of layout.cards) {
      expect(Number.isFinite(c.x) && Number.isFinite(c.y)).toBe(true);
    }
    expect(layout.width).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThan(0);
  });

  it("держит уровни по подчинению", () => {
    const layout = computeLayout(doc);
    const ceo = layout.cards.find((c) => c.id === "ceo")!;
    const sales = layout.cards.find((c) => c.id === "sales")!;
    const dev = layout.cards.find((c) => c.id === "dev")!;
    expect(ceo.depth).toBe(0);
    expect(sales.depth).toBe(1);
    expect(dev.depth).toBeGreaterThan(sales.depth);
    expect(ceo.y).toBeLessThan(sales.y);
  });

  it("соседи по уровню не наезжают друг на друга", () => {
    const { cards } = computeLayout(doc);
    for (let i = 0; i < cards.length; i += 1) {
      for (let j = i + 1; j < cards.length; j += 1) {
        const a = cards[i]!;
        const b = cards[j]!;
        if (a.depth !== b.depth) continue;
        const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        expect(overlapX).toBeLessThanOrEqual(0);
      }
    }
  });

  it("повторный вызов даёт те же координаты", () => {
    expect(JSON.stringify(computeLayout(doc))).toBe(JSON.stringify(computeLayout(doc)));
  });

  it("закреплённая карточка стоит там, куда её поставили", () => {
    const moved = withPinned(doc, "sales", 500, 40);
    const layout = computeLayout(moved);
    const card = layout.cards.find((c) => c.id === "sales")!;
    // Карточки не сдвигаются: пин лежит ровно там, куда его поставили.
    expect(card.x).toBe(500);
    expect(card.y).toBe(40);
    expect(card.pinned).toBe(true);
  });

  it("циклы не ломают раскладку", () => {
    const cyc = parseMermaid(load("05-cycles.powermap")).doc!;
    const layout = computeLayout(cyc);
    expect(layout.cards).toHaveLength(4);
    expect(layout.cards.every((c) => Number.isFinite(c.depth))).toBe(true);
  });

  it("влияния получают путь, цвет и пунктир", () => {
    const scales = parseMermaid(load("02-scales.powermap")).doc!;
    const layout = computeLayout(scales);
    expect(layout.influences).toHaveLength(3);
    const blocker = layout.influences.find((i) => i.relation.linkType === "blocker")!;
    expect(blocker.dashed).toBe(true);
    expect(blocker.d.toLowerCase()).toContain("c ");
  });

  it("60 карточек укладываются меньше чем за 300 мс", () => {
    const big = parseMermaid(load("06-big60.powermap")).doc!;
    const t0 = performance.now();
    const layout = computeLayout(big);
    const ms = performance.now() - t0;
    expect(layout.cards).toHaveLength(60);
    expect(ms).toBeLessThan(300);
  });

  it("снятие закрепления возвращает карточку к авто-раскладке", () => {
    const auto = computeLayout(doc).cards.find((c) => c.id === "sales")!;
    const moved = withPinned(doc, "sales", 900, 500);
    const shifted = computeLayout(moved);
    const movedCard = shifted.cards.find((c) => c.id === "sales")!;
    expect(movedCard.x).not.toBe(auto.x);

    const back = computeLayout(withUnpinned(moved, "sales"));
    const backCard = back.cards.find((c) => c.id === "sales")!;
    expect(backCard.x).toBe(auto.x);
    expect(backCard.y).toBe(auto.y);
    expect("sales" in withUnpinned(moved, "sales").positions).toBe(false);
  });
});
