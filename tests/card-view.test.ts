import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { exportMermaid } from "@/core/parse/mermaid-export";
import { computeLayout } from "@/core/layout/layout";
import { counterpartLines, personChips, splitTitleLines } from "@/core/layout/card";
import { photoHref } from "@/core/render/avatar";
import { renderSvg } from "@/core/render/svg";
import { THEMES } from "@/core/theme";
import type { PowerMapDoc } from "@/core/model/doc";

const DIR = join(__dirname, "fixtures");
const load = (name: string) => readFileSync(join(DIR, name), "utf8");
const docOf = (name: string): PowerMapDoc => parseMermaid(load(name)).doc!;
const DATA_URL = "data:image/jpeg;base64,AAAA";

describe("вид карточки", () => {
  const doc = docOf("03-teams.powermap");

  it("полный вид выше компактного и содержит чипы", () => {
    const full = computeLayout(doc, THEMES.light, "full");
    const compact = computeLayout(doc, THEMES.light, "compact");
    const fullCeo = full.cards.find((c) => c.id === "ceo")!;
    const compactCeo = compact.cards.find((c) => c.id === "ceo")!;
    expect(fullCeo.height).toBeGreaterThan(compactCeo.height);
    const svg = renderSvg(doc, full, { theme: THEMES.light, view: "full" });
    expect(svg).toContain('data-view="full"');
    expect(svg).toContain('class="chip"');
    expect(svg).toContain('class="counterpart"');
  });

  it("компактный вид рисует прежнюю строку без чипов", () => {
    const layout = computeLayout(doc, THEMES.light, "compact");
    const svg = renderSvg(doc, layout, { theme: THEMES.light, view: "compact" });
    expect(svg).toContain('data-view="compact"');
    expect(svg).not.toContain('class="chip-code"');
  });

  it("avatar=off убирает блок аватара и силуэт", () => {
    const hidden: PowerMapDoc = {
      ...doc,
      people: doc.people.map((p) => (p.id === "ceo" ? { ...p, avatar: false } : p)),
    };
    const svg = renderSvg(hidden, computeLayout(hidden, THEMES.light, "full"), {
      theme: THEMES.light,
    });
    // Силуэты остаются у всех, кроме CEO: у него аватар выключен и высота меньше.
    expect(svg.split('data-avatar="').length - 1).toBe(hidden.people.length - 1);
    const ceoCard = svg.slice(svg.indexOf('data-id="ceo"'), svg.indexOf('data-id="sales"'));
    expect(ceoCard).not.toContain('data-avatar="');
  });

  it("mono заменяет палитру чипов серой шкалой", () => {
    const layout = computeLayout(doc, THEMES.mono, "full");
    const svg = renderSvg(doc, layout, { theme: THEMES.mono });
    expect(svg).not.toContain("#1a7f37");
    expect(svg).not.toContain("#e5534b");
  });

  it("чипы идут в порядке роль → влияние → действие → отношение", () => {
    const chips = personChips({
      id: "a",
      name: "А",
      role: "D",
      influence: "L",
      action: "U",
      attitude: "++",
    });
    expect(chips.map((c) => c?.code)).toEqual(["D", "L", "U", "++"]);
    expect(personChips({ id: "a", name: "А" }).every((c) => c === null)).toBe(true);
  });

  it("должность делится по явному переносу", () => {
    expect(splitTitleLines("Директор\nпо развитию")).toEqual(["Директор", "по развитию"]);
    expect(splitTitleLines(undefined)).toEqual([]);
  });

  it("визави переносится по запятым и точке с запятой", () => {
    const lines = counterpartLines("Иван, Мария; Пётр", 60);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toContain("Иван");
  });

  it("полоса counterpart одинакова у карточек одного ряда", () => {
    const layout = computeLayout(docOf("02-scales.powermap"), THEMES.light, "full");
    const rows = new Map<number, number[]>();
    for (const card of layout.cards) {
      const key = Math.round(card.y);
      rows.set(key, [...(rows.get(key) ?? []), card.height]);
    }
    for (const heights of rows.values()) {
      expect(new Set(heights).size).toBe(1);
    }
  });
});

describe("фото карточки", () => {
  const doc = docOf("01-minimal.powermap");

  it("photoUrl имеет приоритет над ассетом", () => {
    const person = {
      id: "ceo",
      name: "Анна",
      photoUrl: "https://example.com/anna.jpg",
      photo: { assetId: "a1", mode: "photo" as const },
    };
    const withAsset: PowerMapDoc = {
      ...doc,
      assets: { a1: { kind: "photo", width: 160, height: 160, dataUrl: DATA_URL } },
    };
    expect(photoHref(withAsset, person)).toBe("https://example.com/anna.jpg");
  });

  it("без photoUrl берётся dataUrl из документа", () => {
    const person = { id: "ceo", name: "Анна", photo: { assetId: "a1", mode: "photo" as const } };
    const withAsset: PowerMapDoc = {
      ...doc,
      assets: { a1: { kind: "photo", width: 160, height: 160, dataUrl: DATA_URL } },
    };
    expect(photoHref(withAsset, person)).toBe(DATA_URL);
  });

  it("небезопасная ссылка отбрасывается", () => {
    expect(photoHref(doc, { id: "a", name: "А", photoUrl: "javascript:alert(1)" })).toBeNull();
    expect(photoHref(doc, { id: "a", name: "А" })).toBeNull();
  });

  it("SVG рисует снимок в рамке аватара", () => {
    const withPhoto: PowerMapDoc = {
      ...doc,
      people: doc.people.map((p) =>
        p.id === "ceo" ? { ...p, photo: { assetId: "a1", mode: "photo" as const } } : p,
      ),
      assets: { a1: { kind: "photo", width: 160, height: 160, dataUrl: DATA_URL } },
    };
    const svg = renderSvg(withPhoto, computeLayout(withPhoto, THEMES.light, "full"), {
      theme: THEMES.light,
    });
    expect(svg).toContain('href="' + DATA_URL + '"');
    expect(svg).toContain("clip-path=");
  });
});

describe("экспорт фото и аватара в .mmd", () => {
  it("пишет photo= и avatar=off, разбор возвращает их обратно", () => {
    const doc = docOf("01-minimal.powermap");
    const id = doc.people[0]!.id;
    const custom: PowerMapDoc = {
      ...doc,
      people: doc.people.map((p) =>
        p.id === id ? { ...p, photo: { assetId: "a1", mode: "photo" as const }, avatar: false } : p,
      ),
      assets: { a1: { kind: "photo", width: 160, height: 160, dataUrl: DATA_URL } },
    };
    const text = exportMermaid(custom);
    const line = text.split("\n").find((l) => l.includes(id + " ["))!;
    expect(line).toContain('photo="' + DATA_URL + '"');
    expect(line).toContain("avatar=off");

    const parsed = parseMermaid(text);
    expect(parsed.ok).toBe(true);
    const person = parsed.doc!.people.find((p) => p.id === id)!;
    expect(person.photoUrl).toBe(DATA_URL);
    expect(person.avatar).toBe(false);
  });

  it("без фото строка остаётся прежней", () => {
    const text = exportMermaid(docOf("01-minimal.powermap"));
    expect(text).not.toContain("photo=");
    expect(text).not.toContain("avatar=");
  });
});
