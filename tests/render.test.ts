import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout } from "@/core/layout/layout";
import { FULL_NAME_FONT, FULL_TITLE_FONT, NAME_FONT, TITLE_FONT } from "@/core/layout/card";
import { measureExportSize, renderParts, renderSvg } from "@/core/render/svg";
import { THEMES, type ThemeName } from "@/core/theme";
import { emptySelection, type Selection } from "@/core/selection";

const FIX = join(__dirname, "fixtures");
const GOLD = join(__dirname, "golden", "svg");
const update = process.env.UPDATE_GOLDEN === "1";

const THEME_NAMES: ThemeName[] = ["light", "dark", "mono"];
const fixtures = readdirSync(FIX)
  .filter((f) => f.endsWith(".powermap"))
  .sort();

function docOf(name: string) {
  return parseMermaid(readFileSync(join(FIX, name), "utf8")).doc!;
}

describe("SVG-рендер: golden-слои", () => {
  mkdirSync(GOLD, { recursive: true });
  for (const fixture of fixtures) {
    const base = fixture.replace(/\.powermap$/, "");
    for (const themeName of THEME_NAMES) {
      it(`${base} · ${themeName}`, () => {
        const doc = docOf(fixture);
        const theme = THEMES[themeName];
        const svg = renderSvg(doc, computeLayout(doc, theme), { theme, padding: 16, background: true });
        const file = join(GOLD, `${base}.${themeName}.svg`);
        if (update || !existsSync(file)) {
          writeFileSync(file, svg);
        }
        expect(svg).toBe(readFileSync(file, "utf8"));
      });
    }
  }
});

describe("SVG-рендер: свойства", () => {
  const doc = docOf("03-teams.powermap");
  const layout = computeLayout(doc, THEMES.light);

  it("рендер детерминирован", () => {
    const a = renderSvg(doc, layout, { theme: THEMES.light });
    const b = renderSvg(doc, layout, { theme: THEMES.light });
    expect(a).toBe(b);
  });

  it("цвет подписи связи не перебивается заливкой всего текста", () => {
    const svg = renderSvg(doc, layout, { theme: THEMES.light });
    expect(svg).toContain("text:not(.edge-label){fill:#1f2328}");
    expect(svg).not.toMatch(/text\{[^}]*fill:/);
    const label = svg.match(/<text class="edge-label"[^>]*fill="(#[0-9a-fA-F]+)"/);
    expect(label?.[1]?.toLowerCase()).not.toBe(THEMES.light.ink.toLowerCase());
  });

  it("полная карточка в SVG берёт свой кегль, а не компактный 14/12", () => {
    const svg = renderSvg(doc, layout, { theme: THEMES.light });
    expect(svg).toContain(`.card-full .name{font-size:${FULL_NAME_FONT}px;font-weight:700}`);
    expect(svg).toContain(`.card-full .title{font-size:${FULL_TITLE_FONT}px;fill:${THEMES.light.inkMuted}}`);
    expect(svg).toContain(`.card-compact .name{font-size:${NAME_FONT}px;font-weight:600}`);
    expect(svg).toContain(`.card-compact .title{font-size:${TITLE_FONT}px;fill:${THEMES.light.inkMuted}}`);
    expect(svg).not.toMatch(/(^|})\.name\{font-size/);
  });

  it("размер экспорта совпадает с width/height SVG, не с заглушкой 800×600", () => {
    const options = { theme: THEMES.light, padding: 16, legend: true as const };
    const size = measureExportSize(doc, layout, options);
    const svg = renderSvg(doc, layout, options);
    expect(svg).toContain(`width="${size.width}"`);
    expect(svg).toContain(`height="${size.height}"`);
    expect(size.width).not.toBe(800);
    expect(size.height).not.toBe(600);
  });

  it("слои независимы и в правильном порядке", () => {
    const parts = renderParts(doc, layout, { theme: THEMES.dark });
    expect(parts.frames.startsWith('<g class="frames">')).toBe(true);
    expect(parts.edges.startsWith('<g class="edges">')).toBe(true);
    expect(parts.cards.startsWith('<g class="cards">')).toBe(true);
    const svg = renderSvg(doc, layout, { theme: THEMES.dark });
    expect(svg.indexOf('class="frames"')).toBeLessThan(svg.indexOf('class="edges"'));
    expect(svg.indexOf('class="edges"')).toBeLessThan(svg.indexOf('class="cards"'));
    expect(svg.indexOf('class="cards"')).toBeLessThan(svg.indexOf('class="edge-labels"'));
    expect(svg.indexOf('class="edge-labels"')).toBeLessThan(svg.indexOf('class="frame-labels"'));
  });

  it("выделение перекрашивает в цвет темы и не двигает геометрию", () => {
    const target = layout.cards[0];
    const selection: Selection = { ...emptySelection(), cards: [target.id] };
    const plain = renderSvg(doc, layout, { theme: THEMES.light });
    const marked = renderSvg(doc, layout, { theme: THEMES.light, selection });
    expect(marked).toContain(THEMES.light.selection);
    expect(marked).toContain(`data-id="${target.id}"`);
    const shapes = (svg: string) =>
      svg
        .replace(/class="([^"]*) selected"/g, 'class="$1"')
        .replace(/stroke="[^"]*"/g, 'stroke=""')
        .replace(/stroke-width="[^"]*"/g, 'stroke-width=""');
    expect(shapes(marked)).toBe(shapes(plain));
  });

  it("имена экранируются", () => {
    const evil = {
      ...doc,
      people: doc.people.map((p, i) => (i === 0 ? { ...p, name: 'Анна <b>"Тест"</b> & Co' } : p)),
    };
    const svg = renderSvg(evil, computeLayout(evil, THEMES.light), { theme: THEMES.light });
    expect(svg).toContain("&lt;b&gt;&quot;Тест&quot;&lt;/b&gt; &amp; Co");
    expect(svg).not.toContain("<b>");
  });

  it("mono остаётся серым даже при цветах в документе", () => {
    const svg = renderSvg(doc, computeLayout(doc, THEMES.mono), { theme: THEMES.mono });
    for (const color of Object.values(THEMES.light.linkColors)) {
      expect(svg).not.toContain(color);
    }
  });
});
