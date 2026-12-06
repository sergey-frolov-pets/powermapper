import { describe, it, expect } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout } from "./layout";
import { SAMPLE_TEAMS } from "@/samples";
import { startEdgeDrag, stepEdgeDrag } from "./edge-drag";

describe("якорь кривой на боковую грань", () => {
  it("бюджет: с верха карточки на правый бок (не via)", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    const link = layout.links.find((l) => l.relation.label === "бюджет")!;
    const cfo = layout.cards.find((c) => c.id === "cfo")!;
    const ceo = layout.cards.find((c) => c.id === "ceo")!;
    const start = startEdgeDrag({
      pointer: { ...link.from },
      from: link.from,
      to: link.to,
      via: [],
      fromSide: link.relation.fromSide ?? "top",
      toSide: link.relation.toSide ?? "bottom",
      straight: false,
    });
    expect(start.phase).toBe("anchor");
    expect(start.end).toBe("from");
    const side = stepEdgeDrag(
      start,
      { from: cfo, to: ceo },
      { x: cfo.x + cfo.width + 30, y: cfo.y + 40 },
    );
    expect(side.phase).toBe("anchor");
    expect(side.fromSide).toBe("right");
    expect(side.via).toEqual([]);
  });

  it("релиз: с низа ops на правый бок", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    const link = layout.links.find((l) => l.relation.label === "релиз")!;
    const ops = layout.cards.find((c) => c.id === "ops")!;
    const dev = layout.cards.find((c) => c.id === "dev")!;
    const start = startEdgeDrag({
      pointer: { ...link.to },
      from: link.from,
      to: link.to,
      via: [],
      fromSide: "top",
      toSide: "bottom",
      straight: false,
    });
    const onSide = stepEdgeDrag(
      start,
      { from: dev, to: ops },
      { x: ops.x + ops.width + 25, y: ops.y + ops.height / 2 },
    );
    expect(onSide.phase).toBe("anchor");
    expect(onSide.toSide).toBe("right");
  });

  it("середина по-прежнему даёт via влево", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    const link = layout.links.find((l) => l.relation.label === "релиз")!;
    const ops = layout.cards.find((c) => c.id === "ops")!;
    const dev = layout.cards.find((c) => c.id === "dev")!;
    const mid = {
      x: (link.from.x + link.to.x) / 2,
      y: (link.from.y + link.to.y) / 2,
    };
    const start = startEdgeDrag({
      pointer: mid,
      from: link.from,
      to: link.to,
      via: [],
      fromSide: "top",
      toSide: "bottom",
      straight: false,
    });
    expect(start.phase).toBe("via");
    const left = stepEdgeDrag(start, { from: dev, to: ops }, { x: mid.x - 40, y: mid.y });
    expect(left.via[0].x).toBeLessThan(mid.x);
  });
});
