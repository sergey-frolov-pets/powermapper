import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout } from "@/core/layout/layout";
import {
  compressLane,
  nudgeOffCorners,
  separateHorizontals,
  separateLinkLanes,
  spreadContacts,
  type LaneCard,
  type LaneRoute,
} from "@/core/layout/lanes";
import { borderPoint, cornerInset } from "@/core/layout/link";
import { SAMPLE_TEAMS } from "@/samples";

describe("якоря связей", () => {
  it("borderPoint не садится на угол даже при диагональном луче", () => {
    const box = { x: 0, y: 0, width: 120, height: 144 };
    const insetX = cornerInset(box.width);
    const insetY = cornerInset(box.height);
    const samples = [
      { x: 120, y: 144 },
      { x: -40, y: -40 },
      { x: 200, y: -20 },
      { x: -10, y: 200 },
    ];
    for (const toward of samples) {
      const p = borderPoint(box, toward);
      const onVertical = Math.abs(p.x - box.x) < 0.6 || Math.abs(p.x - (box.x + box.width)) < 0.6;
      const onHorizontal = Math.abs(p.y - box.y) < 0.6 || Math.abs(p.y - (box.y + box.height)) < 0.6;
      expect(onVertical || onHorizontal).toBe(true);
      if (onHorizontal) {
        expect(p.x).toBeGreaterThanOrEqual(box.x + insetX - 0.1);
        expect(p.x).toBeLessThanOrEqual(box.x + box.width - insetX + 0.1);
      }
      if (onVertical) {
        expect(p.y).toBeGreaterThanOrEqual(box.y + insetY - 0.1);
        expect(p.y).toBeLessThanOrEqual(box.y + box.height - insetY + 0.1);
      }
    }
  });

  it("nudgeOffCorners уводит одиночный якорь с угла", () => {
    const cards: LaneCard[] = [{ id: "a", x: 0, y: 0, width: 120, height: 80 }];
    const routes: LaneRoute[] = [
      {
        points: [
          { x: 0, y: 0 },
          { x: 0, y: -20 },
          { x: -40, y: -20 },
        ],
        shape: "elbow",
        kind: "influence",
        fromId: "a",
        toId: "b",
      },
    ];
    nudgeOffCorners(routes, cards);
    const inset = cornerInset(120);
    expect(routes[0].points[0].x).toBeGreaterThanOrEqual(inset - 0.1);
    expect(routes[0].points[0].y).toBe(0);
  });
});

describe("разведение дорожек связей", () => {
  it("порты на одной кромке разносятся", () => {
    const cards: LaneCard[] = [{ id: "a", x: 0, y: 0, width: 120, height: 80 }];
    const routes: LaneRoute[] = [
      {
        points: [
          { x: 60, y: 80 },
          { x: 60, y: 120 },
          { x: 20, y: 120 },
          { x: 20, y: 200 },
        ],
        shape: "elbow",
        kind: "reports",
        fromId: "a",
        toId: "b",
      },
      {
        points: [
          { x: 60, y: 80 },
          { x: 60, y: 120 },
          { x: 100, y: 120 },
          { x: 100, y: 200 },
        ],
        shape: "elbow",
        kind: "reports",
        fromId: "a",
        toId: "c",
      },
      {
        points: [
          { x: 60, y: 80 },
          { x: 60, y: 120 },
          { x: 140, y: 120 },
          { x: 140, y: 200 },
        ],
        shape: "elbow",
        kind: "reports",
        fromId: "a",
        toId: "d",
      },
    ];
    spreadContacts(routes, cards);
    const xs = routes.map((r) => r.points[0].x).sort((a, b) => a - b);
    expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(8);
    expect(xs[2] - xs[1]).toBeGreaterThanOrEqual(8);
  });

  it("демо: полки подчинения не петляют ниже детей", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    for (const link of layout.links.filter((l) => l.relation.kind === "reports")) {
      const lo = Math.min(link.from.y, link.to.y);
      const hi = Math.max(link.from.y, link.to.y);
      for (const p of link.points) {
        expect(p.y).toBeGreaterThanOrEqual(lo - 0.6);
        expect(p.y).toBeLessThanOrEqual(hi + 0.6);
      }
    }
  });

  it("полка не уходит за коридор якорей при рамке команды в зазоре", () => {
    const cards: LaneCard[] = [
      { id: "ceo", x: 0, y: 0, width: 120, height: 140 },
      { id: "a", x: -40, y: 200, width: 100, height: 140 },
      { id: "b", x: 140, y: 200, width: 100, height: 140 },
      { id: "c", x: 280, y: 200, width: 100, height: 140 },
    ];
    const frames: LaneCard[] = [{ id: "back", x: 100, y: 170, width: 320, height: 400 }];
    const routes: LaneRoute[] = [
      {
        points: [
          { x: 30, y: 140 },
          { x: 30, y: 170 },
          { x: 10, y: 170 },
          { x: 10, y: 200 },
        ],
        shape: "elbow",
        kind: "reports",
        fromId: "ceo",
        toId: "a",
      },
      {
        points: [
          { x: 60, y: 140 },
          { x: 60, y: 170 },
          { x: 190, y: 170 },
          { x: 190, y: 200 },
        ],
        shape: "elbow",
        kind: "reports",
        fromId: "ceo",
        toId: "b",
      },
      {
        points: [
          { x: 90, y: 140 },
          { x: 90, y: 170 },
          { x: 330, y: 170 },
          { x: 330, y: 200 },
        ],
        shape: "elbow",
        kind: "reports",
        fromId: "ceo",
        toId: "c",
      },
    ];
    separateHorizontals(routes, cards, frames);
    for (const route of routes) {
      const lo = Math.min(route.points[0].y, route.points[route.points.length - 1].y);
      const hi = Math.max(route.points[0].y, route.points[route.points.length - 1].y);
      for (const p of route.points) {
        expect(p.y).toBeGreaterThanOrEqual(lo - 0.6);
        expect(p.y).toBeLessThanOrEqual(hi + 0.6);
      }
    }
  });

  it("полки одного родителя разведены, влияние не лежит на них", () => {
    const cards: LaneCard[] = [
      { id: "p", x: 100, y: 0, width: 100, height: 60 },
      { id: "c1", x: 0, y: 160, width: 100, height: 60 },
      { id: "c2", x: 200, y: 160, width: 100, height: 60 },
      { id: "x", x: 400, y: 0, width: 100, height: 60 },
      { id: "y", x: 400, y: 160, width: 100, height: 60 },
    ];
    const routes: LaneRoute[] = [
      {
        points: [
          { x: 120, y: 60 },
          { x: 120, y: 100 },
          { x: 50, y: 100 },
          { x: 50, y: 160 },
        ],
        shape: "elbow",
        kind: "reports",
        fromId: "p",
        toId: "c1",
      },
      {
        points: [
          { x: 180, y: 60 },
          { x: 180, y: 100 },
          { x: 250, y: 100 },
          { x: 250, y: 160 },
        ],
        shape: "elbow",
        kind: "reports",
        fromId: "p",
        toId: "c2",
      },
      {
        points: [
          { x: 40, y: 30 },
          { x: 20, y: 30 },
          { x: 20, y: 100 },
          { x: 200, y: 100 },
          { x: 200, y: 190 },
          { x: 180, y: 190 },
        ],
        shape: "elbow",
        kind: "influence",
        fromId: "x",
        toId: "y",
      },
    ];
    separateHorizontals(routes, cards);
    const y0 = routes[0].points[1].y;
    const y1 = routes[1].points[1].y;
    expect(Math.abs(y0 - y1)).toBeGreaterThanOrEqual(10);
    // Якоря родителя на месте.
    expect(routes[0].points[0].y).toBe(60);
    expect(routes[1].points[0].y).toBe(60);
    const influenceShelfY = routes[2].points[2].y;
    expect(Math.abs(influenceShelfY - y0)).toBeGreaterThanOrEqual(10);
    expect(Math.abs(influenceShelfY - y1)).toBeGreaterThanOrEqual(10);
  });

  it("compressLane убирает коллинеарные точки", () => {
    const points = compressLane([
      { x: 0, y: 0 },
      { x: 0, y: 10 },
      { x: 0, y: 20 },
      { x: 30, y: 20 },
    ]);
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 20 },
      { x: 30, y: 20 },
    ]);
  });

  it("на фикстурах якоря не ближе 16 px к углам карточек", () => {
    for (const file of ["03-teams.powermap", "04-influence.powermap", "06-big60.powermap"]) {
      const doc = parseMermaid(readFileSync(join(__dirname, "fixtures", file), "utf8")).doc!;
      const layout = computeLayout(doc);
      const problems: string[] = [];
      for (const link of layout.links) {
        for (const [end, pt] of [
          ["from", link.from],
          ["to", link.to],
        ] as const) {
          const cardId = end === "from" ? link.relation.from : link.relation.to;
          const card = layout.cards.find((c) => c.id === cardId)!;
          const corners = [
            [card.x, card.y],
            [card.x + card.width, card.y],
            [card.x, card.y + card.height],
            [card.x + card.width, card.y + card.height],
          ];
          for (const [cx, cy] of corners) {
            if (Math.hypot(pt.x - cx, pt.y - cy) < 16) {
              problems.push(`${file} ${link.id} ${end} → угол (${cx},${cy})`);
            }
          }
        }
      }
      expect(problems).toEqual([]);
    }
  });

  it("на big60 порты детей одного родителя больше не слипаются", () => {
    const doc = parseMermaid(
      readFileSync(join(__dirname, "fixtures", "06-big60.powermap"), "utf8"),
    ).doc!;
    const layout = computeLayout(doc);
    const byParent = new Map<string, { x: number; y: number }[]>();
    for (const link of layout.links) {
      if (link.relation.kind !== "reports") continue;
      const list = byParent.get(link.relation.from) ?? [];
      list.push(link.from);
      byParent.set(link.relation.from, list);
    }
    let collisions = 0;
    for (const ports of byParent.values()) {
      if (ports.length < 2) continue;
      for (let i = 0; i < ports.length; i += 1) {
        for (let j = i + 1; j < ports.length; j += 1) {
          if (Math.hypot(ports[i].x - ports[j].x, ports[i].y - ports[j].y) < 4) {
            collisions += 1;
          }
        }
      }
    }
    expect(collisions).toBe(0);
  });

  it("влияние не лежит на шине подчинения после раскладки", () => {
    const doc = parseMermaid(
      readFileSync(join(__dirname, "fixtures", "06-big60.powermap"), "utf8"),
    ).doc!;
    const layout = computeLayout(doc);
    const reportBuses: { y: number; x0: number; x1: number }[] = [];
    for (const link of layout.links) {
      if (link.relation.kind !== "reports") continue;
      for (let i = 1; i < link.points.length - 2; i += 1) {
        const a = link.points[i];
        const b = link.points[i + 1];
        if (Math.abs(a.y - b.y) > 0.6 || Math.abs(a.x - b.x) < 8) continue;
        reportBuses.push({ y: a.y, x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x) });
      }
    }
    let hits = 0;
    for (const link of layout.links) {
      if (link.relation.kind !== "influence") continue;
      // Кривые — свободная дуга; полки шины проверяем у ломаных.
      if (link.shape !== "elbow") continue;
      // Внутренние полки (не пятачки у якоря): index 2 … length-4.
      for (let i = 2; i < link.points.length - 3; i += 1) {
        const a = link.points[i];
        const b = link.points[i + 1];
        if (Math.abs(a.y - b.y) > 0.6 || Math.abs(a.x - b.x) < 48) continue;
        const x0 = Math.min(a.x, b.x);
        const x1 = Math.max(a.x, b.x);
        for (const bus of reportBuses) {
          if (Math.abs(bus.y - a.y) < 8 && x1 > bus.x0 + 2 && x0 < bus.x1 - 2) hits += 1;
        }
      }
    }
    expect(hits).toBe(0);
  });

  it("separateLinkLanes не ломает ортогональность", () => {
    const cards: LaneCard[] = [
      { id: "a", x: 0, y: 0, width: 80, height: 60 },
      { id: "b", x: 200, y: 0, width: 80, height: 60 },
      { id: "c", x: 0, y: 160, width: 80, height: 60 },
      { id: "d", x: 200, y: 160, width: 80, height: 60 },
    ];
    const routes: LaneRoute[] = [
      {
        points: [
          { x: 40, y: 60 },
          { x: 40, y: 100 },
          { x: 240, y: 100 },
          { x: 240, y: 160 },
        ],
        shape: "elbow",
        kind: "reports",
        fromId: "a",
        toId: "d",
      },
      {
        points: [
          { x: 240, y: 60 },
          { x: 240, y: 100 },
          { x: 40, y: 100 },
          { x: 40, y: 160 },
        ],
        shape: "elbow",
        kind: "influence",
        fromId: "b",
        toId: "c",
      },
    ];
    separateLinkLanes(routes, cards);
    for (const route of routes) {
      for (let i = 0; i < route.points.length - 1; i += 1) {
        const dx = Math.abs(route.points[i + 1].x - route.points[i].x);
        const dy = Math.abs(route.points[i + 1].y - route.points[i].y);
        expect(dx < 0.6 || dy < 0.6).toBe(true);
      }
    }
    expect(Math.abs(routes[0].points[1].y - routes[1].points[1].y)).toBeGreaterThanOrEqual(10);
  });

  it("полки не лежат на границах рамки команды", () => {
    const cards: LaneCard[] = [
      { id: "a", x: 40, y: 40, width: 80, height: 60 },
      { id: "b", x: 240, y: 200, width: 80, height: 60 },
    ];
    const frames: LaneCard[] = [{ id: "t", x: 20, y: 20, width: 320, height: 260 }];
    const routes: LaneRoute[] = [
      {
        points: [
          { x: 80, y: 100 },
          { x: 80, y: 20 },
          { x: 280, y: 20 },
          { x: 280, y: 200 },
        ],
        shape: "elbow",
        kind: "influence",
        fromId: "a",
        toId: "b",
      },
      {
        points: [
          { x: 100, y: 100 },
          { x: 100, y: 30 },
          { x: 260, y: 30 },
          { x: 260, y: 200 },
        ],
        shape: "elbow",
        kind: "influence",
        fromId: "a",
        toId: "b",
      },
    ];
    separateLinkLanes(routes, cards, frames);
    for (const route of routes) {
      for (let i = 1; i < route.points.length - 2; i += 1) {
        const a = route.points[i];
        const b = route.points[i + 1];
        if (Math.abs(a.y - b.y) > 0.6) continue;
        const x0 = Math.min(a.x, b.x);
        const x1 = Math.max(a.x, b.x);
        if (!(x1 > frames[0].x && x0 < frames[0].x + frames[0].width)) continue;
        expect(Math.abs(a.y - frames[0].y)).toBeGreaterThanOrEqual(10);
        expect(Math.abs(a.y - (frames[0].y + frames[0].height))).toBeGreaterThanOrEqual(10);
      }
    }
  });
});
