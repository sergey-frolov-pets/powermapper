import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout, type LayoutResult, type LinkPath } from "@/core/layout/layout";
import { cornerInset } from "@/core/layout/link";
import { routePatch } from "@/core/edit/ops";
import { bendCount, type Rect } from "@/core/layout/ortho";

const DIR = join(__dirname, "fixtures");
const FILES = readdirSync(DIR).filter((f) => f.endsWith(".powermap")).sort();

function loadDoc(name: string) {
  return parseMermaid(readFileSync(join(DIR, name), "utf8")).doc!;
}

/** Отрезок заходит внутрь прямоугольника (касание кромки — не заход). */
function crosses(a: { x: number; y: number }, b: { x: number; y: number }, r: Rect): boolean {
  const horizontal = Math.abs(a.y - b.y) < 0.6;
  const x1 = Math.min(a.x, b.x);
  const x2 = Math.max(a.x, b.x);
  const y1 = Math.min(a.y, b.y);
  const y2 = Math.max(a.y, b.y);
  if (horizontal) {
    if (a.y <= r.y + 0.6 || a.y >= r.y + r.height - 0.6) return false;
    return x2 > r.x + 0.6 && x1 < r.x + r.width - 0.6;
  }
  if (a.x <= r.x + 0.6 || a.x >= r.x + r.width - 0.6) return false;
  return y2 > r.y + 0.6 && y1 < r.y + r.height - 0.6;
}

function cardRects(layout: LayoutResult): { id: string; rect: Rect }[] {
  return layout.cards.map((c) => ({
    id: c.id,
    rect: { x: c.x, y: c.y, width: c.width, height: c.height },
  }));
}

function badSegments(link: LinkPath, layout: LayoutResult): string[] {
  const rects = cardRects(layout);
  const bad: string[] = [];
  for (let i = 0; i < link.points.length - 1; i += 1) {
    const a = link.points[i];
    const b = link.points[i + 1];
    for (const { id, rect } of rects) {
      // Концы связи лежат на кромке своей карточки — их касание не считаем.
      if (crosses(a, b, rect) && id !== link.relation.from && id !== link.relation.to) {
        bad.push(`${link.id}: секция ${i} пересекает ${id}`);
      }
    }
  }
  return bad;
}

describe("трассировка связей", () => {
  for (const file of FILES) {
    it(`${file}: секции не заходят в карточки, ломаные ортогональны`, () => {
      const layout = computeLayout(loadDoc(file));
      const problems: string[] = [];
      for (const link of layout.links) {
        // Кривые — сэмплы Безье: ortho-cross даёт ложные срабатывания на дуге.
        if (link.shape === "elbow" || link.shape === "straight") {
          problems.push(...badSegments(link, layout));
        }
        if (link.shape === "elbow") {
          for (let i = 0; i < link.points.length - 1; i += 1) {
            const dx = Math.abs(link.points[i + 1].x - link.points[i].x);
            const dy = Math.abs(link.points[i + 1].y - link.points[i].y);
            if (dx > 0.6 && dy > 0.6) problems.push(`${link.id}: наклонная секция ${i}`);
          }
          if (bendCount(link.points) > 4 && !(link.relation.via?.length)) {
            problems.push(`${link.id}: слишком много изгибов (${link.points.length})`);
          }
        }
      }
      expect(problems).toEqual([]);
    });
  }

  it("стиль линии переключается на каждой связи", () => {
    const doc = loadDoc(FILES[0]);
    const relation = doc.relations.find((r) => r.kind === "influence") ?? doc.relations[0];
    const straight = computeLayout({
      ...doc,
      relations: doc.relations.map((r) => (r.id === relation.id ? { ...r, line: "straight" } : r)),
    }).links.find((l) => l.id === relation.id)!;
    expect(straight.shape).toBe("straight");
    expect(straight.points).toHaveLength(2);

    const elbow = computeLayout({
      ...doc,
      relations: doc.relations.map((r) => (r.id === relation.id ? { ...r, line: "elbow" } : r)),
    }).links.find((l) => l.id === relation.id)!;
    expect(elbow.shape).toBe("elbow");
    for (let i = 0; i < elbow.points.length - 1; i += 1) {
      const dx = Math.abs(elbow.points[i + 1].x - elbow.points[i].x);
      const dy = Math.abs(elbow.points[i + 1].y - elbow.points[i].y);
      expect(dx < 0.6 || dy < 0.6).toBe(true);
    }
    // По умолчанию: все связи — ломаные (единый тип), кроме явной прямой.
    const reports = computeLayout(doc).links.find((l) => l.relation.kind === "reports");
    if (reports) expect(reports.shape).toBe("elbow");
    const influence = computeLayout(doc).links.find((l) => l.relation.kind === "influence");
    if (influence && influence.relation.line !== "straight") {
      expect(influence.shape).toBe("elbow");
    }
  });

  it("одиночный якорь метит под цель, но не выходит за грань", () => {
    const doc = loadDoc(FILES[0]);
    const relation = doc.relations.find((r) => r.kind === "reports")!;
    const base = computeLayout(doc);
    const fromCard = base.cards.find((c) => c.id === relation.from)!;
    const before = base.links.find((l) => l.id === relation.id)!;
    // Смещение одного якоря ради прямой линии разрешено (требование 08.12),
    // но якорь обязан остаться внутри usable-диапазона грани.
    const inset = cornerInset(fromCard.width);
    expect(before.from.x).toBeGreaterThanOrEqual(fromCard.x + inset - 0.6);
    expect(before.from.x).toBeLessThanOrEqual(fromCard.x + fromCard.width - inset + 0.6);
    const shifted = computeLayout({
      ...doc,
      positions: {
        ...doc.positions,
        [relation.to]: {
          x: (doc.positions[relation.to]?.x ?? base.cards.find((c) => c.id === relation.to)!.x) + 90,
          y: (doc.positions[relation.to]?.y ?? base.cards.find((c) => c.id === relation.to)!.y) + 40,
          pinned: true,
        },
      },
    });
    const after = shifted.links.find((l) => l.id === relation.id)!;
    const afterCard = shifted.cards.find((c) => c.id === relation.from)!;
    expect(Math.abs(after.from.x - before.from.x)).toBeLessThan(120);
    expect(after.from.x).toBeGreaterThanOrEqual(afterCard.x + inset - 0.6);
    expect(after.from.x).toBeLessThanOrEqual(afterCard.x + afterCard.width - inset + 0.6);
  });

  it("ломаные не ползут по кромке своей карточки", () => {
    for (const file of FILES) {
      const layout = computeLayout(loadDoc(file));
      const byId = new Map(layout.cards.map((c) => [c.id, c]));
      for (const link of layout.links) {
        if (link.shape !== "elbow" || link.points.length < 2) continue;
        const ends = [byId.get(link.relation.from), byId.get(link.relation.to)];
        for (let i = 0; i < link.points.length - 1; i += 1) {
          const a = link.points[i];
          const b = link.points[i + 1];
          for (const card of ends) {
            if (!card) continue;
            const xOverlap =
              Math.max(a.x, b.x) > card.x + 2 && Math.min(a.x, b.x) < card.x + card.width - 2;
            const yOverlap =
              Math.max(a.y, b.y) > card.y + 2 && Math.min(a.y, b.y) < card.y + card.height - 2;
            const onBottom =
              yOverlap &&
              Math.abs(a.y - (card.y + card.height)) < 1.2 &&
              Math.abs(b.y - (card.y + card.height)) < 1.2;
            const onTop =
              yOverlap && Math.abs(a.y - card.y) < 1.2 && Math.abs(b.y - card.y) < 1.2;
            const onLeft =
              xOverlap && Math.abs(a.x - card.x) < 1.2 && Math.abs(b.x - card.x) < 1.2;
            const onRight =
              xOverlap &&
              Math.abs(a.x - (card.x + card.width)) < 1.2 &&
              Math.abs(b.x - (card.x + card.width)) < 1.2;
            const along = onBottom || onTop || onLeft || onRight;
            const span = onBottom || onTop ? Math.abs(a.x - b.x) : Math.abs(a.y - b.y);
            expect(along && span > 2, `${file}:${link.id} секция ${i} по кромке`).toBe(false);
          }
        }
      }
    }
  });

  it("якоря всех связей вне углов карточек", () => {
    for (const file of FILES) {
      const layout = computeLayout(loadDoc(file));
      const byId = new Map(layout.cards.map((c) => [c.id, c]));
      for (const link of layout.links) {
        for (const [end, cardId] of [
          [link.from, link.relation.from],
          [link.to, link.relation.to],
        ] as const) {
          const card = byId.get(cardId);
          if (!card) continue;
          const onTop = Math.abs(end.y - card.y) < 1.2;
          const onBottom = Math.abs(end.y - (card.y + card.height)) < 1.2;
          const onLeft = Math.abs(end.x - card.x) < 1.2;
          const onRight = Math.abs(end.x - (card.x + card.width)) < 1.2;
          if (onTop || onBottom) {
            const inset = cornerInset(card.width);
            expect(end.x, `${file}:${link.id}`).toBeGreaterThanOrEqual(card.x + inset - 0.6);
            expect(end.x, `${file}:${link.id}`).toBeLessThanOrEqual(card.x + card.width - inset + 0.6);
          }
          if (onLeft || onRight) {
            const inset = cornerInset(card.height);
            expect(end.y, `${file}:${link.id}`).toBeGreaterThanOrEqual(card.y + inset - 0.6);
            expect(end.y, `${file}:${link.id}`).toBeLessThanOrEqual(card.y + card.height - inset + 0.6);
          }
        }
      }
    }
  });

  it("ломаная обходит карточку, стоящую на прямой между концами", () => {
    const doc = loadDoc(FILES[0]);
    // Полная карточка выше зазора между рядами, поэтому концы и препятствие
    // расставляем закреплёнными позициями — так на линии точно есть преграда.
    const withBlock = {
      ...doc,
      people: [...doc.people, { id: "mid", name: "Между" }],
      positions: {
        ...doc.positions,
        ceo: { x: 0, y: 0, pinned: true },
        cfo: { x: 0, y: 420, pinned: true },
        mid: { x: 40, y: 160, pinned: true },
      },
    };
    const res = computeLayout(withBlock);
    const link = res.links.find((l) => l.relation.from === "ceo" && l.relation.to === "cfo")!;
    expect(link.shape).toBe("elbow");
    expect(link.points.length).toBeGreaterThan(2);
    expect(badSegments(link, res)).toEqual([]);
  });
});

describe("изгиб прямой связи", () => {
  it("изгиб ломаной проходит через узел; прямая тип не меняет", () => {
    const doc = loadDoc(FILES[0]);
    const relation = doc.relations.find((r) => r.kind === "influence") ?? doc.relations[0];
    const base = computeLayout(doc);
    const a = base.cards.find((c) => c.id === relation.from)!;
    const b = base.cards.find((c) => c.id === relation.to)!;
    const via = [{ x: Math.round(a.x + a.width + 80), y: Math.round((a.y + b.y) / 2) }];
    const straight = {
      ...doc,
      relations: doc.relations.map((r) => (r.id === relation.id ? { ...r, line: "straight" as const } : r)),
    };
    const straightPatch = routePatch(straight.relations.find((r) => r.id === relation.id)!, via);
    expect(straightPatch.line).toBeUndefined();
    expect(straightPatch.via).toBeUndefined();
    expect(computeLayout(straight).links.find((l) => l.id === relation.id)!.shape).toBe("straight");

    const elbowSource = {
      ...doc,
      relations: doc.relations.map((r) =>
        r.id === relation.id ? { ...r, line: "elbow" as const } : r,
      ),
    };
    const patch = routePatch(elbowSource.relations.find((r) => r.id === relation.id)!, via);
    expect(patch.via).toEqual(via);
    const bumped = {
      ...elbowSource,
      relations: elbowSource.relations.map((r) => (r.id === relation.id ? { ...r, ...patch } : r)),
    };
    const link = computeLayout(bumped).links.find((l) => l.id === relation.id)!;
    expect(link.shape).toBe("elbow");
    expect(link.points.some((p) => Math.abs(p.x - via[0].x) < 1 && Math.abs(p.y - via[0].y) < 1)).toBe(true);
    for (let i = 0; i < link.points.length - 1; i += 1) {
      const dx = Math.abs(link.points[i + 1].x - link.points[i].x);
      const dy = Math.abs(link.points[i + 1].y - link.points[i].y);
      expect(dx < 0.6 || dy < 0.6).toBe(true);
    }
  });
});
