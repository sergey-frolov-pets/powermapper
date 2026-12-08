import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout } from "@/core/layout/layout";
import { checkLinks, findStrictOverlaps, significant } from "@/core/layout/overlap";
import type { PowerMapDoc } from "@/core/model/doc";

const FIX = join(process.cwd(), "tests/fixtures");

function load(name: string): PowerMapDoc {
  return parseMermaid(readFileSync(join(FIX, name), "utf8")).doc!;
}

function linksOf(doc: PowerMapDoc) {
  const layout = computeLayout(doc);
  return layout.links.map((l) => ({
    id: l.id,
    points: l.points,
    fromNode: l.relation.from,
    toNode: l.relation.to,
  }));
}

/** Строгие наложения (>12 px), без общего ствола: две связи из/в один узел. */
function heavyOverlaps(doc: PowerMapDoc): number {
  const links = linksOf(doc);
  const byId = new Map(links.map((l) => [l.id, l]));
  return findStrictOverlaps(links, 12).filter((o) => {
    const a = byId.get(o.a);
    const b = byId.get(o.b);
    return !((a?.fromNode && a.fromNode === b?.fromNode) || (a?.toNode && a.toNode === b?.toNode));
  }).length;
}

describe("плотная карта 06-big60", () => {
  it("значимых наложений нет", () => {
    const { pairs } = significant(checkLinks(linksOf(load("06-big60.powermap"))));
    expect(pairs).toHaveLength(0);
  });

  it("тяжёлых наложений не больше 60 (до правки было 180)", () => {
    expect(heavyOverlaps(load("06-big60.powermap"))).toBeLessThanOrEqual(60);
  });

  it("раскладка укладывается в перф-бюджет", () => {
    const doc = load("06-big60.powermap");
    computeLayout(doc); // прогрев
    const t0 = performance.now();
    computeLayout(doc);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});

describe("орг-схема influence-47", () => {
  it("тяжёлых наложений не больше двух", () => {
    expect(heavyOverlaps(load("influence-47.powermap.json"))).toBeLessThanOrEqual(2);
  });
});
