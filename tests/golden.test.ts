import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout } from "@/core/layout/layout";

const FIX = join(__dirname, "fixtures");
const GOLD = join(__dirname, "golden");
const update = process.env.UPDATE_GOLDEN === "1";

interface Golden {
  people: number;
  relations: number;
  influences: number;
  width: number;
  height: number;
  cards: Record<string, { depth: number; x: number; y: number; w: number; h: number }>;
}

function snapshot(name: string): Golden {
  const doc = parseMermaid(readFileSync(join(FIX, name), "utf8")).doc!;
  const layout = computeLayout(doc);
  const cards: Golden["cards"] = {};
  for (const c of [...layout.cards].sort((a, b) => a.id.localeCompare(b.id))) {
    cards[c.id] = { depth: c.depth, x: Math.round(c.x), y: Math.round(c.y), w: c.width, h: c.height };
  }
  return {
    people: doc.people.length,
    relations: doc.relations.length,
    influences: layout.influences.length,
    width: Math.round(layout.width),
    height: Math.round(layout.height),
    cards,
  };
}

describe("golden-раскладка фикстур", () => {
  mkdirSync(GOLD, { recursive: true });
  const fixtures = readdirSync(FIX).filter((f) => f.endsWith(".powermap")).sort();

  for (const file of fixtures) {
    it(`${file} совпадает с эталоном`, () => {
      const actual = snapshot(file);
      const path = join(GOLD, file.replace(/\.powermap$/, ".json"));
      if (!existsSync(path) || update) {
        writeFileSync(path, JSON.stringify(actual, null, 2) + "\n", "utf8");
        return;
      }
      const expected = JSON.parse(readFileSync(path, "utf8")) as Golden;
      expect(actual).toEqual(expected);
    });
  }
});
