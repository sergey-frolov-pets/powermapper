import { describe, expect, it } from "vitest";
import { computeLayout, linkColor } from "@/core/layout/layout";
import { parseMermaid } from "@/core/parse/adapter";
import { applyTheme, monoGray, resolveTheme, THEMES, THEME_NAMES, themeCssVars } from "@/core/theme";
import { SAMPLE_TEAMS } from "@/samples";

const COLOR_KEYS = [
  "surface",
  "grid",
  "cardFill",
  "cardStroke",
  "cardShadow",
  "ink",
  "inkMuted",
  "avatarFill",
  "edge",
  "linkFallback",
  "frameFill",
  "frameStroke",
  "selection",
  "marquee",
  "halo",
] as const;

describe("палитры", () => {
  it("все темы заполнены по одному набору ключей", () => {
    for (const name of THEME_NAMES) {
      const theme = THEMES[name];
      expect(theme.name).toBe(name);
      expect(theme.label.length).toBeGreaterThan(0);
      for (const key of COLOR_KEYS) {
        expect(theme[key], `${name}.${key}`).toMatch(/^(#[0-9a-f]{6}|rgb\(|color-mix\()/i);
      }
    }
  });

  it("у каждой темы пять уровней отношения, включая нейтральный", () => {
    const attitudes = ["++", "+", "0", "-", "--"];
    for (const name of THEME_NAMES) {
      for (const attitude of attitudes) {
        expect(THEMES[name].attitude[attitude], `${name} ${attitude}`).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
  });

  it("фон и текст различаются во всех темах", () => {
    for (const name of THEME_NAMES) {
      expect(THEMES[name].surface.toLowerCase()).not.toBe(THEMES[name].ink.toLowerCase());
    }
  });

  it("неизвестное имя откатывается на светлую", () => {
    expect(resolveTheme("neon").name).toBe("light");
    expect(resolveTheme(null).name).toBe("light");
    expect(resolveTheme("dark").name).toBe("dark");
  });
});

describe("CSS-переменные", () => {
  it("имена отношений превращаются в plus/minus-ключи", () => {
    const vars = themeCssVars(THEMES.dark);
    expect(vars["--pm-attitude-plusplus"]).toBe(THEMES.dark.attitude["++"]);
    expect(vars["--pm-attitude-0"]).toBeDefined();
    expect(vars["--pm-attitude-minusminus"]).toBe(THEMES.dark.attitude["--"]);
  });

  it("applyTheme проставляет переменные и data-theme", () => {
    const values: Record<string, string> = {};
    const fake = {
      style: { setProperty: (name: string, value: string) => void (values[name] = value) },
      dataset: {} as Record<string, string>,
    } as unknown as HTMLElement;

    applyTheme(THEMES.mono, fake);

    expect(values["--pm-surface"]).toBe(THEMES.mono.surface);
    expect(values["--pm-card-stroke"]).toBe(THEMES.mono.cardStroke);
    expect(fake.dataset.theme).toBe("mono");
  });
});

describe("раскладка под тему", () => {
  const parsed = parseMermaid(SAMPLE_TEAMS);
  const parsedDoc = parsed.doc;
  if (!parsed.ok || !parsedDoc) throw new Error("фикстура не разобралась");

  it("рамки команд берут цвета темы, если в документе не заданы", () => {
    const doc = {
      ...parsedDoc,
      teams: parsedDoc.teams.map((t) => ({ ...t, fill: undefined, stroke: undefined })),
    };
    const light = computeLayout(doc, THEMES.light).frames[0];
    const dark = computeLayout(doc, THEMES.dark).frames[0];
    expect(light.fill).toBe(THEMES.light.frameFill);
    expect(dark.fill).toBe(THEMES.dark.frameFill);
    expect(dark.stroke).toBe(THEMES.dark.frameStroke);
  });

  it("цвет команды из документа важнее темы", () => {
    const doc = {
      ...parsedDoc,
      teams: parsedDoc.teams.map((t) => ({ ...t, fill: "#ffeeaa", stroke: "#aa8800" })),
    };
    const frame = computeLayout(doc, THEMES.dark).frames[0];
    expect(frame.fill).toBe("#ffeeaa");
    expect(frame.stroke).toBe("#aa8800");
  });

  it("запасной цвет связи берётся из темы", () => {
    expect(linkColor(parsedDoc, "unknown", THEMES.dark)).toBe(THEMES.dark.linkFallback);
    expect(linkColor(parsedDoc, "supporter", THEMES.dark)).toBe(THEMES.dark.linkColors.supporter);
  });

  it("в mono цвета документа игнорируются — карта остаётся серой", () => {
    const doc = {
      ...parsedDoc,
      teams: parsedDoc.teams.map((t) => ({ ...t, fill: "#fef6e7", stroke: "#bf8700" })),
      linkStyles: [{ name: "supporter", color: "#1a7f37", style: "solid" as const, width: 1.4, label: "" }],
    };
    const mono = computeLayout(doc, THEMES.mono);
    expect(mono.frames[0].fill).toBe(THEMES.mono.frameFill);
    expect(mono.frames[0].stroke).toBe(THEMES.mono.frameStroke);
    expect(linkColor(doc, "supporter", THEMES.mono)).toBe(THEMES.mono.linkColors.supporter);
    expect(linkColor(doc, "supporter", THEMES.light)).toBe("#1a7f37");
  });

  it("тёмная тема даёт свои цвета связей по умолчанию", () => {
    expect(linkColor(parsedDoc, "blocker", THEMES.dark)).toBe(THEMES.dark.linkColors.blocker);
    expect(linkColor(parsedDoc, "supporter", THEMES.light)).toBe("#1a7f37");
  });

  it("смена темы не двигает геометрию", () => {
    const light = computeLayout(parsedDoc, THEMES.light);
    const dark = computeLayout(parsedDoc, THEMES.dark);
    expect(dark.cards).toEqual(light.cards);
    expect(dark.width).toBe(light.width);
    expect(dark.height).toBe(light.height);
  });

  it("monoGray даёт серый ряд без вендора", () => {
    expect(monoGray(0, 6)).toMatch(/^#[0-9a-f]{6}$/i);
    expect(monoGray(0, 6)).not.toBe(monoGray(5, 6));
    expect(monoGray(0, 1, true)).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
