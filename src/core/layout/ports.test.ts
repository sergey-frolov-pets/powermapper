import { describe, expect, it } from "vitest";
import { assignPorts, evenEdgeSlots, portAt, preferredSidePair, PORT_GAP } from "./ports";
import { cornerInset } from "./link";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout } from "./layout";
import { SAMPLE_TEAMS } from "@/samples";

describe("evenEdgeSlots", () => {
  it("равномерно: 1 → середина, n → i/(n+1)", () => {
    expect(evenEdgeSlots(1, 0, 100)).toEqual([50]);
    const two = evenEdgeSlots(2, 0, 100);
    expect(two).toHaveLength(2);
    expect(two[0]).toBeCloseTo(100 / 3, 10);
    expect(two[1]).toBeCloseTo(200 / 3, 10);
    expect(evenEdgeSlots(0, 0, 100)).toEqual([]);
  });
});

describe("preferredSidePair", () => {
  it("подчинение — низ → верх", () => {
    const from = { x: 0, y: 0, width: 160, height: 56 };
    const to = { x: 40, y: 200, width: 160, height: 56 };
    expect(preferredSidePair(from, to, "reports")).toEqual(["bottom", "top"]);
  });

  it("соседи в ряду — боковые грани", () => {
    const from = { x: 0, y: 0, width: 160, height: 56 };
    const to = { x: 300, y: 4, width: 160, height: 56 };
    expect(preferredSidePair(from, to, "influence")).toEqual(["right", "left"]);
  });

  it("влияние по рангу — сбоку, не по шине подчинения", () => {
    const child = { x: 200, y: 200, width: 120, height: 144 };
    const parent = { x: 0, y: 0, width: 120, height: 144 };
    expect(preferredSidePair(child, parent, "influence")).toEqual(["left", "right"]);
  });
});

describe("portAt", () => {
  it("жёстко держит якорь вне углов", () => {
    const box = { x: 10, y: 20, width: 180, height: 60 };
    const insetX = cornerInset(box.width);
    const insetY = cornerInset(box.height);
    const top = portAt(box, "top", box.x);
    expect(top.point.x).toBe(box.x + insetX);
    expect(top.point.y).toBe(box.y);
    const left = portAt(box, "left", box.y + box.height);
    expect(left.point.x).toBe(box.x);
    expect(left.point.y).toBe(box.y + box.height - insetY);
  });
});

describe("assignPorts", () => {
  it("разносит несколько якорей на одной кромке и не садит на углы", () => {
    const cards = new Map([
      ["a", { id: "a", x: 0, y: 0, width: 220, height: 56 }],
      ["b", { id: "b", x: 20, y: 180, width: 100, height: 56 }],
      ["c", { id: "c", x: 120, y: 180, width: 100, height: 56 }],
      ["d", { id: "d", x: 220, y: 180, width: 100, height: 56 }],
    ]);
    const ports = assignPorts(
      [
        { id: "r1", fromId: "a", toId: "b", kind: "reports" },
        { id: "r2", fromId: "a", toId: "c", kind: "reports" },
        { id: "r3", fromId: "a", toId: "d", kind: "reports" },
      ],
      cards,
    );
    expect(ports.size).toBe(3);
    const a = cards.get("a")!;
    const inset = cornerInset(a.width);
    const xs = ["r1", "r2", "r3"].map((id) => ports.get(id)!.from.point.x).sort((p, q) => p - q);
    expect(xs[0]).toBeGreaterThanOrEqual(a.x + inset - 0.1);
    expect(xs[2]).toBeLessThanOrEqual(a.x + a.width - inset + 0.1);
    expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(Math.min(PORT_GAP, 12) - 0.1);
    expect(xs[2] - xs[1]).toBeGreaterThanOrEqual(Math.min(PORT_GAP, 12) - 0.1);
  });

  it("явные fromSide/toSide соблюдаются и слоты равномерны", () => {
    const cards = new Map([
      ["a", { id: "a", x: 0, y: 0, width: 200, height: 80 }],
      ["b", { id: "b", x: 0, y: 200, width: 90, height: 80 }],
      ["c", { id: "c", x: 110, y: 200, width: 90, height: 80 }],
    ]);
    const ports = assignPorts(
      [
        { id: "r1", fromId: "a", toId: "b", kind: "influence", fromSide: "bottom", toSide: "top" },
        { id: "r2", fromId: "a", toId: "c", kind: "influence", fromSide: "bottom", toSide: "top" },
      ],
      cards,
    );
    const a = cards.get("a")!;
    const inset = cornerInset(a.width);
    const xs = ["r1", "r2"].map((id) => ports.get(id)!.from.point.x).sort((p, q) => p - q);
    const expected = evenEdgeSlots(2, a.x + inset, a.x + a.width - inset);
    expect(xs[0]).toBeCloseTo(expected[0], 5);
    expect(xs[1]).toBeCloseTo(expected[1], 5);
    expect(ports.get("r1")!.fromSide).toBe("bottom");
    expect(ports.get("r2")!.fromSide).toBe("bottom");
  });

  it("оба конца связи на одном коридоре — без микро-Z", () => {
    const cards = new Map([
      ["p", { id: "p", x: 40, y: 0, width: 160, height: 80 }],
      ["c", { id: "c", x: 60, y: 200, width: 160, height: 80 }],
    ]);
    const ports = assignPorts([{ id: "r", fromId: "p", toId: "c", kind: "reports" }], cards);
    const ends = ports.get("r")!;
    expect(ends.from.point.x).toBe(ends.to.point.x);
  });

  it("демо-карта: ops→dev без микро-излома, влияние сбоку", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    const reports = layout.links.find((l) => l.relation.from === "ops" && l.relation.to === "dev")!;
    expect(Math.abs(reports.from.x - reports.to.x)).toBeLessThan(1);
    for (let i = 0; i < reports.points.length - 1; i += 1) {
      const a = reports.points[i];
      const b = reports.points[i + 1];
      const dx = Math.abs(a.x - b.x);
      const dy = Math.abs(a.y - b.y);
      if (dy < 0.6) expect(dx).toBeGreaterThanOrEqual(16);
    }
    const release = layout.links.find((l) => l.relation.label === "релиз")!;
    const ops = layout.cards.find((c) => c.id === "ops")!;
    const onBottom = Math.abs(release.to.y - (ops.y + ops.height)) < 1.2;
    const onTop = Math.abs(release.to.y - ops.y) < 1.2;
    expect(onBottom || onTop).toBe(false);
  });

  it("демо-карта: якоря равномерно i/(n+1) по всей грани, полки не слипаются", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    const ceo = layout.cards.find((c) => c.id === "ceo")!;
    const bottomPorts = layout.links
      .filter((l) => l.relation.from === "ceo" && l.relation.kind === "reports")
      .map((l) => l.from)
      .sort((a, b) => a.x - b.x);
    expect(bottomPorts.length).toBe(3);
    for (const p of bottomPorts) {
      expect(Math.abs(p.y - (ceo.y + ceo.height))).toBeLessThan(1.2);
    }
    const inset = cornerInset(ceo.width);
    const lo = ceo.x + inset;
    const hi = ceo.x + ceo.width - inset;
    const expected = evenEdgeSlots(3, lo, hi);
    for (let i = 0; i < bottomPorts.length; i += 1) {
      expect(bottomPorts[i].x).toBeCloseTo(expected[i], 0);
    }
    // Якоря реально занимают грань, а не узкую середину.
    expect(bottomPorts[2].x - bottomPorts[0].x).toBeGreaterThanOrEqual(ceo.width * 0.35);
    const shelves = layout.links
      .filter((l) => l.relation.from === "ceo" && l.relation.kind === "reports")
      .map((l) => {
        for (let i = 0; i < l.points.length - 1; i += 1) {
          const a = l.points[i];
          const b = l.points[i + 1];
          if (Math.abs(a.y - b.y) < 0.6 && Math.abs(a.x - b.x) > 8) return a.y;
        }
        return null;
      })
      .filter((y): y is number => y !== null)
      .sort((a, b) => a - b);
    expect(shelves.length).toBe(3);
    expect(shelves[1] - shelves[0]).toBeGreaterThanOrEqual(16);
    expect(shelves[2] - shelves[1]).toBeGreaterThanOrEqual(16);
  });
});
