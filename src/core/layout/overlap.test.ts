import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout } from "@/core/layout/layout";
import type { PowerMapDoc, Person, Relation } from "@/core/model/doc";
import { checkLinks, findCardCrossings, significant, summarize } from "./overlap";

function loadDoc(name: string): PowerMapDoc {
  const src = readFileSync(`tests/fixtures/${name}`, "utf8");
  const res = parseMermaid(src);
  if (!res.ok || !res.doc) throw new Error(`не разобрали ${name}`);
  return res.doc;
}

/** Сетка 12 колонок, команды по 10, детерминированные связи «каждый к нескольким». */
function synthDoc(n: number, perCard: number): PowerMapDoc {
  const people: Person[] = [];
  const teams = [];
  for (let i = 0; i < n; i += 1) {
    people.push({ id: `p${i}`, name: `Person ${i}`, team: `t${i % 10}` } as Person);
  }
  for (let t = 0; t < 10; t += 1) teams.push({ id: `t${t}`, label: `Team ${t}` });
  const relations: Relation[] = [];
  let k = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = 1; j <= perCard; j += 1) {
      const to = (i * 7 + j * 13 + 3) % n;
      if (to === i) continue;
      relations.push({ id: `r${k++}`, from: `p${i}`, to: `p${to}`, kind: "influence" } as Relation);
    }
  }
  return {
    version: 1,
    people,
    teams,
    relations,
    linkStyles: [],
    strips: [],
    positions: {},
  } as unknown as PowerMapDoc;
}

/** Дерево подчинения (reports) + влияния: проверяет reports-шины после separateLinkLanes. */
function synthMixedDoc(n: number, perCard: number, reportsEvery: number): PowerMapDoc {
  const doc = synthDoc(n, perCard);
  const relations: Relation[] = [];
  let reportCount = 0;
  for (let i = 1; i < n; i += 1) {
    if (i % reportsEvery !== 0) continue;
    relations.push({
      id: `rep${reportCount++}`,
      from: `p${Math.floor(i / 3)}`,
      to: `p${i}`,
      kind: "reports",
    } as Relation);
  }
  return { ...doc, relations: [...relations, ...doc.relations] };
}

const FIXTURES = [
  "01-minimal.powermap",
  "02-scales.powermap",
  "03-teams.powermap",
  "04-influence.powermap",
  "05-cycles.powermap",
  "06-big60.powermap",
];

describe("наложения связей", () => {
  for (const fixture of FIXTURES) {
    it(`${fixture}: без наложений и самопересечений`, () => {
      const layout = computeLayout(loadDoc(fixture));
      const report = significant(checkLinks(layout.links));
      expect(report.pairs, summarize(report)).toHaveLength(0);
      expect(report.self, summarize(report)).toHaveLength(0);
    });
  }

  for (const [cards, perCard] of [
    [60, 3],
    [120, 3],
    [200, 2],
  ] as const) {
    it(`синтетика ${cards} карточек: без наложений (${cards * perCard}+ связей)`, () => {
      const layout = computeLayout(synthDoc(cards, perCard));
      const report = significant(checkLinks(layout.links));
      expect(report.pairs, summarize(report)).toHaveLength(0);
      expect(report.self, summarize(report)).toHaveLength(0);
    }, 60000);
  }

  it("via в общем коридоре нескольких связей не создаёт наложений", () => {
    const doc = synthDoc(24, 3);
    doc.relations[0].via = [{ x: 420, y: 300 }];
    doc.relations[1].via = [{ x: 420, y: 300 }];
    doc.relations[2].via = [{ x: 420, y: 300 }];
    const layout = computeLayout(doc);
    const report = significant(checkLinks(layout.links));
    expect(report.pairs, summarize(report)).toHaveLength(0);
    expect(report.self, summarize(report)).toHaveLength(0);
    // Все три via обязаны остаться на трассе.
    const has = (link: { points: readonly { x: number; y: number }[] }, x: number, y: number) =>
      link.points.some((p) => Math.abs(p.x - x) < 1 && Math.abs(p.y - y) < 1);
    for (const r of doc.relations.slice(0, 3)) {
      const link = layout.links.find((l) => l.id === r.id)!;
      expect(has(link, 420, 300), r.id).toBe(true);
    }
  }, 30000);

  it("reports-шины + влияния на 120 карточках: без наложений", () => {
    const layout = computeLayout(synthMixedDoc(120, 3, 2));
    const report = significant(checkLinks(layout.links));
    const reports = layout.links.filter((l) => l.relation.kind === "reports").length;
    expect(reports).toBeGreaterThan(30);
    expect(report.pairs, summarize(report) + " " + report.pairs.map((p) => p.a + "/" + p.b + "@" + p.axis.toFixed(0) + "+" + p.from.toFixed(0) + " len" + p.length.toFixed(0)).join("; ")).toHaveLength(0);
    expect(report.self, summarize(report)).toHaveLength(0);
  }, 60000);

  it("plain-сетки: ни одна связь не проходит сквозь карточку", () => {
    for (const [label, layout] of [
      ["60", computeLayout(synthDoc(60, 2))],
      ["120", computeLayout(synthDoc(120, 3))],
    ] as const) {
      const cross = findCardCrossings(layout.links, layout.cards);
      expect(cross, label + ": " + cross.slice(0, 5).map((c) => c.link + "/" + c.card).join("; ")).toHaveLength(0);
    }
  }, 120000);

  it("mixed-сетка: пересечений с карточками не больше бюджета", () => {
    const layout = computeLayout(synthMixedDoc(120, 3, 2));
    const cross = findCardCrossings(layout.links, layout.cards);
    // Бюджет-страховка от регресса; цель — 0 (см. BL-210).
    expect(cross.length, cross.slice(0, 6).map((c) => c.link + "/" + c.card).join("; ")).toBeLessThanOrEqual(20);
  }, 120000);

  it("повторный расчёт даёт те же точки (детерминизм)", () => {
    const doc = synthDoc(60, 3);
    const a = computeLayout(doc);
    const b = computeLayout(doc);
    expect(b.links.length).toBe(a.links.length);
    for (const link of a.links) {
      const twin = b.links.find((l) => l.id === link.id)!;
      expect(twin.points, link.id).toEqual(link.points);
    }
  }, 60000);

  it("curve-стиль на 120 карточках: без наложений", () => {
    const doc = synthDoc(120, 3);
    for (const r of doc.relations) (r as unknown as { line: string }).line = "curve";
    const layout = computeLayout(doc);
    const report = significant(checkLinks(layout.links));
    expect(report.pairs, summarize(report)).toHaveLength(0);
    expect(report.self, summarize(report)).toHaveLength(0);
  }, 60000);

  it("полный layout 200 карточек укладывается в бюджет", () => {
    const doc = synthDoc(200, 2);
    const started = performance.now();
    const layout = computeLayout(doc);
    const elapsed = performance.now() - started;
    const report = significant(checkLinks(layout.links));
    // eslint-disable-next-line no-console
    console.log("synth200: " + layout.links.length + " связей, " + elapsed.toFixed(0) + " мс, " + summarize(report));
    expect(report.pairs, summarize(report)).toHaveLength(0);
    expect(layout.links.length).toBeGreaterThan(350);
    expect(elapsed).toBeLessThan(2500);
  }, 60000);
});
