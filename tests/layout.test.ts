import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { exportMermaid } from "@/core/parse/mermaid-export";
import {
  withUnpinned,
  computeLayout,
  measureCard,
  withPinned,
  reportEdges,
} from "@/core/layout/layout";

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
  it("полный вид: аватар 48 и полоса counterpart", () => {
    const m = measureCard({ id: "a", name: "Анна" });
    expect(m.slot).toBe(48);
    expect(m.width).toBeGreaterThanOrEqual(120);
    // 8 (отступ) + 48 (аватар) + 8 + 16 (имя) + 8 + 16 (чипы) + 16 (визави) + 8
    expect(m.height).toBe(128);
  });

  it("avatar=false убирает аватар и его отступ", () => {
    const withAvatar = measureCard({ id: "a", name: "Анна" });
    const hidden = measureCard({ id: "a", name: "Анна", avatar: false });
    expect(hidden.slot).toBe(0);
    expect(withAvatar.height - hidden.height).toBe(56);
  });

  it("компактный вид держит новые границы без аватара и полосы", () => {
    const m = measureCard({ id: "a", name: "Анна" }, "compact");
    expect(m.width).toBeGreaterThanOrEqual(184);
    expect(m.height).toBe(29);
    const long = measureCard(
      { id: "a", name: "Очень длинное имя персонажа с несколькими словами и уточнением" },
      "compact",
    );
    expect(long.width).toBeLessThanOrEqual(340);
  });

  it("должность добавляет строку в обоих видах", () => {
    const withTitle = measureCard({ id: "a", name: "Анна", title: "Директор" });
    const without = measureCard({ id: "a", name: "Анна" });
    expect(withTitle.height - without.height).toBe(16);
    const compactWith = measureCard({ id: "a", name: "Анна", title: "Директор" }, "compact");
    const compactWithout = measureCard({ id: "a", name: "Анна" }, "compact");
    expect(compactWith.height).toBeGreaterThan(compactWithout.height);
  });

  it("длинный визави расширяет карточку под полосу", () => {
    const plain = measureCard({ id: "a", name: "Анна" });
    const withCounterpart = measureCard({
      id: "a",
      name: "Анна",
      counterpart: "Александра Константинопольская, Варфоломей Преображенский",
    });
    expect(withCounterpart.width).toBeGreaterThan(plain.width);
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

  it("labelAt фиксирует mid подписи", () => {
    const base = computeLayout(doc);
    const link = base.links.find((l) => l.relation.label?.trim()) ?? base.links[0];
    expect(link).toBeTruthy();
    const withLabel = {
      ...doc,
      relations: doc.relations.map((r) =>
        r.id === link.id
          ? { ...r, label: r.label?.trim() ? r.label : "метка", labelAt: { x: 42, y: 77 } }
          : r,
      ),
    };
    const mid = computeLayout(withLabel).links.find((l) => l.id === link.id)!.mid;
    expect(mid).toEqual({ x: 42, y: 77 });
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
    // Кривая: кубический сплайн (C), скруглённая ломаная (Q) или прямая (L),
    // если маршрутизатор свёл связь к одному отрезку.
    const d = blocker.d.toLowerCase();
    expect(d.includes("c ") || d.includes("q ") || d.includes("l ")).toBe(true);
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

describe("ручные изгибы связи", () => {
  it("reportEdges ведёт ребро через via и помечает его для предпросмотра", () => {
    const doc = parseMermaid(load(fixtureFiles[0])).doc!;
    const relation = doc.relations.find((r) => r.kind === "reports");
    expect(relation).toBeTruthy();
    const layout = computeLayout(doc);
    const plain = reportEdges(doc, layout).find((e) => e.id === relation!.id)!;
    expect(plain.via).toBeUndefined();

    // Перпендикуляр на полпути между нижней кромкой карточки и верхней кромкой цели:
    // при полных карточках фиксированный сдвиг -120 попадал внутрь самой карточки.
    const bottom = plain.points[0].y;
    const top = plain.points[plain.points.length - 1].y;
    const via = [{ x: plain.points[0].x, y: (bottom + top) / 2 }];
    const bent = reportEdges(
      { ...doc, relations: doc.relations.map((r) => (r.id === relation!.id ? { ...r, via } : r)) },
      layout,
    ).find((e) => e.id === relation!.id)!;

    expect(bent.via).toEqual(via);
    // Изгиб попадает в ломаную и каждый сегмент ортогонален.
    expect(bent.points.some((p) => p.x === via[0].x && p.y === via[0].y)).toBe(true);
    for (let i = 0; i < bent.points.length - 1; i += 1) {
      const dx = Math.abs(bent.points[i + 1].x - bent.points[i].x);
      const dy = Math.abs(bent.points[i + 1].y - bent.points[i].y);
      expect(dx < 0.5 || dy < 0.5).toBe(true);
    }
    expect(bent.d).toContain("L");
  });

  it("влияние с via отдаёт ломаную вместо кривой", () => {
    const doc = parseMermaid(load(fixtureFiles[0])).doc!;
    const relation = doc.relations.find((r) => r.kind === "influence");
    if (!relation) return;
    const withVia = {
      ...doc,
      relations: doc.relations.map((r) =>
        r.id === relation.id ? { ...r, via: [{ x: 0, y: 0 }, { x: 500, y: 0 }] } : r,
      ),
    };
    const path = computeLayout(withVia).influences.find((p) => p.id === relation.id)!;
    expect(path.points.length).toBeGreaterThan(2);
    // Кривая с изгибами — сплайн через опорные точки, а не дуга по умолчанию.
    expect(path.d).toContain("C ");
    expect(path.d).toContain("500");
  });
});
