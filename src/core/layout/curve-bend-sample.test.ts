import { describe, it, expect } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout } from "./layout";
import { SAMPLE_TEAMS } from "@/samples";
import { startEdgeDrag, stepEdgeDrag } from "./edge-drag";
import { edgePanelAt, EDGE_PANEL_W } from "@/core/edit/panel";

describe("budget/release after fix", () => {
  it("релиз гнётся влево; панель не накрывает", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    const link = layout.links.find((l) => l.relation.label === "релиз")!;
    const fromCard = layout.cards.find((c) => c.id === link.relation.from)!;
    const toCard = layout.cards.find((c) => c.id === link.relation.to)!;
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
    const left = stepEdgeDrag(
      start,
      { from: fromCard, to: toCard },
      { x: mid.x - 40, y: mid.y },
    );
    expect(left.via[0].x).toBeLessThan(mid.x - 10);

    const panel = edgePanelAt(link, layout.cards, 4);
    const panelH = 4 * 42 + 12;
    for (const p of link.points) {
      const inside =
        p.x >= panel.x &&
        p.x <= panel.x + EDGE_PANEL_W &&
        p.y >= panel.y &&
        p.y <= panel.y + panelH;
      expect(inside).toBe(false);
    }
  });

  it("бюджет гнётся влево", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    const link = layout.links.find((l) => l.relation.label === "бюджет")!;
    const fromCard = layout.cards.find((c) => c.id === link.relation.from)!;
    const toCard = layout.cards.find((c) => c.id === link.relation.to)!;
    const mid = {
      x: (link.from.x + link.to.x) / 2,
      y: (link.from.y + link.to.y) / 2,
    };
    const start = startEdgeDrag({
      pointer: mid,
      from: link.from,
      to: link.to,
      via: [],
      fromSide: link.relation.fromSide ?? "top",
      toSide: link.relation.toSide ?? "bottom",
      straight: false,
    });
    const left = stepEdgeDrag(
      start.phase === "via" ? start : start,
      { from: fromCard, to: toCard },
      { x: mid.x - 50, y: mid.y },
    );
    // После шага влево via слева от хорды.
    const via = left.phase === "via" ? left.via[0] : null;
    expect(via).toBeTruthy();
    expect(via!.x).toBeLessThan(mid.x);
  });
});
