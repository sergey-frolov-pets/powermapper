import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout } from "@/core/layout/layout";
import { renderSvg } from "@/core/render/svg";
import { THEMES } from "@/core/theme";

/** Синтетическая карта: 200 человек, 8 команд, дерево подчинения и связи влияния. */
function bigSource(people = 200): string {
  const lines = ["powermap", "title Перф 200", "company 200 персон", "legend on"];
  lines.push("link supporter color=#1a7f37 style=solid label=сторонник");
  lines.push("link blocker color=#cf222e style=dash label=блокер");
  for (let t = 0; t < 8; t += 1) lines.push(`team t${t} "Команда ${t}"`);
  for (let i = 1; i <= people; i += 1) {
    const role = ["E", "D", "A", "U", "C"][i % 5];
    const influence = ["L", "M", "S"][i % 3];
    const action = ["U", "S", "M"][i % 3];
    const attitude = ["++", "+", "0", "-", "--"][i % 5];
    const gender = ["m", "f", "?"][i % 3];
    lines.push(
      `n${i} [Человек ${i}|Должность ${i}] role=${role} influence=${influence} action=${action} attitude=${attitude} gender=${gender} team=t${i % 8}`,
    );
  }
  for (let i = 2; i <= people; i += 1) {
    lines.push(`n${Math.floor((i - 1) / 4) || 1} -> n${i}`);
  }
  for (let i = 2; i <= people; i += 3) {
    lines.push(`n${i - 1} -supporter-> n${i} label="влияет"`);
  }
  return lines.join("\n");
}

describe("перф-бюджет: 200 карточек", () => {
  it("парсинг, раскладка и SVG-рендер укладываются в бюджет", () => {
    const source = bigSource(200);
    const t0 = performance.now();
    const doc = parseMermaid(source).doc!;
    const tParse = performance.now() - t0;
    const t1 = performance.now();
    const layout = computeLayout(doc, THEMES.light);
    const tLayout = performance.now() - t1;
    const t2 = performance.now();
    const svg = renderSvg(doc, layout, { theme: THEMES.light, padding: 16 });
    const tRender = performance.now() - t2;
    const total = tParse + tLayout + tRender;
    console.log(
      `200 карточек: парсинг ${tParse.toFixed(1)} мс, раскладка ${tLayout.toFixed(1)} мс, рендер ${tRender.toFixed(1)} мс, SVG ${(svg.length / 1024).toFixed(1)} КБ`,
    );
    expect(doc.people).toHaveLength(200);
    expect(layout.cards).toHaveLength(200);
    expect(svg.length).toBeGreaterThan(100_000);
    // Бюджет с запасом на медленный CI: ~2 мс на карточку раскладки и 0,6 мс на рендер.
    expect(total).toBeLessThan(900);
    expect(tLayout).toBeLessThan(500);
    expect(tRender).toBeLessThan(250);
  });
});
