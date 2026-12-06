import { describe, it, expect } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout } from "./layout";
import { SAMPLE_TEAMS } from "@/samples";
import { linkGeometry } from "./link";
import { portAt } from "./ports";
import { bendCount } from "./ortho";

/** Ортогональна ли ломаная (все сегменты по осям). */
function isOrtho(points: { x: number; y: number }[]): boolean {
  for (let i = 0; i < points.length - 1; i += 1) {
    const dx = Math.abs(points[i + 1].x - points[i].x);
    const dy = Math.abs(points[i + 1].y - points[i].y);
    if (dx > 0.6 && dy > 0.6) return false;
  }
  return true;
}

describe("кривые влияния без ломаных зигзагов", () => {
  it("бюджет и релиз — плавные дуги, не Z-полки", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    for (const label of ["бюджет", "релиз"]) {
      const link = layout.links.find((l) => l.relation.label === label)!;
      expect(link.shape).toBe("curve");
      // softOrtho давал 4 точки с 2 изгибами; дуга — много сэмплов Безье.
      expect(link.points.length).toBeGreaterThan(8);
      expect(isOrtho(link.points)).toBe(false);
    }
  });

  it("локоть на боковой грани — ≤3 изгиба, без горба", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    const ceo = layout.cards.find((c) => c.id === "ceo")!;
    const cfo = layout.cards.find((c) => c.id === "cfo")!;
    const fromPort = portAt(ceo, "bottom", ceo.x + ceo.width / 2);
    const toPort = portAt(cfo, "left", cfo.y + cfo.height / 2);
    const geo = linkGeometry({
      from: ceo,
      to: cfo,
      shape: "elbow",
      via: [],
      obstacles: layout.obstacles,
      gap: 16,
      fromPort,
      toPort,
    });
    expect(bendCount(geo.points)).toBeLessThanOrEqual(3);
    // Нет «горба»: вертикальный ход туда-обратно на соседних сегментах.
    for (let i = 1; i < geo.points.length - 2; i += 1) {
      const a = geo.points[i - 1];
      const b = geo.points[i];
      const c = geo.points[i + 1];
      const d = geo.points[i + 2];
      const upDown =
        Math.abs(a.x - b.x) < 0.5 &&
        Math.abs(c.x - d.x) < 0.5 &&
        Math.abs(b.y - c.y) < 0.5 &&
        Math.sign(b.y - a.y) === -Math.sign(d.y - c.y) &&
        Math.sign(b.y - a.y) !== 0;
      expect(upDown).toBe(false);
    }
  });
});
