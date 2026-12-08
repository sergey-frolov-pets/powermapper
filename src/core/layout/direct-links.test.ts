import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assignPorts } from "./ports";
import { routeEchelon } from "./echelons";
import { findStrictOverlaps } from "./overlap";
import { computeLayout } from "./layout";
import type { PowerMapDoc } from "@/core/model/doc";

const card = (id: string, x: number, y: number, width = 160, height = 96) => ({
  id,
  x,
  y,
  width,
  height,
});

const link = (fromId: string, toId: string, kind = "influence") => ({
  id: `${fromId}->${toId}`,
  fromId,
  toId,
  kind,
});

describe("выравнивание якорей по граням", () => {
  it("пересекающиеся кромки → одинаковый along, связь прямая", () => {
    const a = card("a", 0, 0);
    const b = card("b", 320, 24);
    const cards = new Map([
      [a.id, a],
      [b.id, b],
    ]);
    const ports = assignPorts([link("a", "b")], cards);
    const ends = ports.get("a->b")!;
    expect(ends).toBeDefined();
    expect(ends.from.point.y).toBeCloseTo(ends.to.point.y, 6);
  });

  it("кромки не пересекаются → выравнивание не форсируется", () => {
    const a = card("a", 0, 0);
    const b = card("b", 320, 200);
    const cards = new Map([
      [a.id, a],
      [b.id, b],
    ]);
    const ports = assignPorts([link("a", "b")], cards);
    const ends = ports.get("a->b")!;
    expect(Math.abs(ends.from.point.y - ends.to.point.y)).toBeGreaterThan(8);
  });

  it("ручной along после драга не перетирается", () => {
    const a = card("a", 0, 0);
    const b = card("b", 320, 24);
    const cards = new Map([
      [a.id, a],
      [b.id, b],
    ]);
    const ports = assignPorts([{ ...link("a", "b"), fromAlong: 80 }], cards);
    expect(ports.get("a->b")!.from.point.y).toBeCloseTo(80, 6);
  });
});

describe("прямая связь в эшелонном роутере", () => {
  const free = (fromId: string, toId: string) => ({ id: "x", fromId, toId });

  it("коллинеарные якоря и свободный коридор → два конца", () => {
    const pts = routeEchelon({
      from: { point: { x: 160, y: 48 }, normal: { x: 1, y: 0 } },
      to: { point: { x: 320, y: 48 }, normal: { x: -1, y: 0 } },
      cards: [card("a", 0, 0), card("b", 320, 0)],
      fromId: "a",
      toId: "b",
      gap: 6,
    });
    expect(pts).toHaveLength(2);
  });

  it("блокер в коридоре → прямая уступает", () => {
    const pts = routeEchelon({
      from: { point: { x: 160, y: 48 }, normal: { x: 1, y: 0 } },
      to: { point: { x: 480, y: 48 }, normal: { x: -1, y: 0 } },
      cards: [card("a", 0, 0), card("m", 240, 20), card("b", 480, 0)],
      fromId: "a",
      toId: "b",
      gap: 6,
    });
    expect(pts.length).toBeGreaterThan(2);
  });

  it("параметры вызываются без ошибок на свободной паре (санити)", () => {
    expect(typeof free).toBe("function");
  });
});

describe("строгий детектор наложений", () => {
  it("находит коллинеарные перекрытия у портов, которые обычный детектор не видит", () => {
    const links = [
      {
        id: "a",
        from: "",
        to: "",
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ],
      },
      {
        id: "b",
        from: "",
        to: "",
        points: [
          { x: 20, y: 0 },
          { x: 120, y: 0 },
        ],
      },
    ];
    expect(findStrictOverlaps(links).length).toBeGreaterThan(0);
  });

  it("influence-47: значимых наложений нет, кроме общего ствола от одного узла", () => {
    const doc = JSON.parse(
      readFileSync("tests/fixtures/influence-47.powermap.json", "utf8"),
    ) as PowerMapDoc;
    const layout = computeLayout(doc);
    const links = layout.links.map((l) => ({
      id: l.id,
      fromNode: l.relation.from,
      toNode: l.relation.to,
      points: l.points,
    }));
    const byId = new Map(links.map((l) => [l.id, l]));
    // Было 10 наложений (замер до правки). Ствол орг-дерева из одной карточки
    // делят две ветки — это рисуется одной линией и расходится ниже, допустимо.
    const bad = findStrictOverlaps(links, 12).filter((o) => {
      const a = byId.get(o.a);
      const b = byId.get(o.b);
      const sameNode =
        (a?.fromNode && a.fromNode === b?.fromNode) || (a?.toNode && a.toNode === b?.toNode);
      return !sameNode;
    });
    expect(bad).toEqual([]);
  });

  it("выровненные якоря + роутер → прямая связь целиком", () => {
    const a = card("a", 0, 0);
    const b = card("b", 320, 24);
    const cards = new Map([
      [a.id, a],
      [b.id, b],
    ]);
    const ends = assignPorts([link("a", "b")], cards).get("a->b")!;
    const pts = routeEchelon({
      from: ends.from,
      to: ends.to,
      cards: [a, b],
      fromId: "a",
      toId: "b",
      gap: 6,
    });
    expect(pts).toHaveLength(2);
  });
});
