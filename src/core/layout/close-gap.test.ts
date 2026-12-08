import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeLayout } from "@/core/layout/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import { findCloseSegments, summarizeGaps, worstGap, type LinkPoly } from "./close-gap";

const MIN_GAP = 10;

function load(name: string): PowerMapDoc {
  return JSON.parse(readFileSync(`tests/fixtures/${name}`, "utf8")) as PowerMapDoc;
}

function polys(doc: PowerMapDoc): LinkPoly[] {
  const layout = computeLayout(doc);
  return layout.links.map((l) => ({
    id: l.id,
    from: l.relation.from,
    to: l.relation.to,
    points: l.points,
  }));
}

describe("метрика «каши»: близкие параллельные связи", () => {
  it("карта влияния (47): параллельные связи не ближе 10 px", () => {
    const doc = load("influence-47.powermap.json");
    const pairs = findCloseSegments(polys(doc), MIN_GAP);
    const worst = worstGap(pairs);
    console.log(`[influence-47] ${summarizeGaps(pairs)}`);
    if (worst) {
        console.log(
        `[influence-47] худшая: ${worst.linkA} × ${worst.linkB} — зазор ${worst.gap.toFixed(1)} px на ${worst.length.toFixed(0)} px`,
      );
    }
    expect(pairs).toHaveLength(0);
  });

  it("две встречные связи между одной парой карточек не слипаются", () => {
    const doc: PowerMapDoc = {
      schemaVersion: 1,
      meta: { id: "t", title: "t", company: "c", locale: "ru", theme: "light" },
      people: [
        { id: "a", name: "A", team: "t1" },
        { id: "b", name: "B", team: "t1" },
      ],
      relations: [
        { id: "r1", from: "a", to: "b", kind: "reports", style: "solid" },
        { id: "r2", from: "b", to: "a", kind: "influence", linkType: "blocker" },
      ],
      teams: [{ id: "t1", label: "T1" }],
      linkStyles: [{ name: "supporter", color: "#1a7f37", style: "solid", label: "сторонник", width: 1.4 }],
      legend: { on: false },
      positions: {},
    } as PowerMapDoc;
    const pairs = findCloseSegments(polys(doc), MIN_GAP);
    expect(pairs).toHaveLength(0);
  });
});
