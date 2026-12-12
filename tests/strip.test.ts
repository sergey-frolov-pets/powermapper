import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { exportMermaid } from "@/core/parse/mermaid-export";
import { computeLayout } from "@/core/layout/layout";
import { chipBoxes, personChips } from "@/core/layout/card";
import { renderSvg } from "@/core/render/svg";
import { THEMES } from "@/core/theme";
import {
  DEFAULT_STRIP,
  DEFAULT_STOPS,
  blankSection,
  defaultStripSections,
  scaleColor,
  codesForField,
  stripChip,
  stripLegend,
  type Strip,
} from "@/core/model/strip";
import type { PowerMapDoc } from "@/core/model/doc";

const DIR = join(__dirname, "fixtures");
const docOf = (name: string): PowerMapDoc =>
  parseMermaid(readFileSync(join(DIR, name), "utf8")).doc!;

const numberStrip = (): Strip => ({
  counterpart: true,
  sections: [
    {
      id: "score",
      kind: "number",
      label: "Влияние, 0–100",
      field: "influenceScore",
      codes: [],
      min: 0,
      max: 100,
      stops: DEFAULT_STOPS.map((s) => ({ ...s })),
    },
  ],
});

describe("полоса свойств", () => {
  const base = docOf("03-teams.powermap");
  const ceo = base.people.find((p) => p.id === "ceo")!;

  it("по умолчанию повторяет code2graph: роль, влияние, действие, отношение", () => {
    expect(defaultStripSections().map((s) => s.id)).toEqual([
      "role",
      "influence",
      "action",
      "attitude",
    ]);
    expect(personChips(ceo, DEFAULT_STRIP).filter(Boolean)).toHaveLength(4);
    const svg = renderSvg(base, computeLayout(base, THEMES.light, "full"), { theme: THEMES.light });
    expect(svg).toContain('class="chip"');
    expect(svg).toContain('class="counterpart"');
  });

  it("выключенная полоса визави убирает counterpart и уменьшает высоту", () => {
    const off: PowerMapDoc = { ...base, strip: { ...base.strip, counterpart: false } };
    const layout = computeLayout(off, THEMES.light, "full");
    const svg = renderSvg(off, layout, { theme: THEMES.light });
    expect(svg).not.toContain('class="counterpart"');
    const on = computeLayout(base, THEMES.light, "full");
    const hOn = on.cards.find((c) => c.id === "ceo")!.height;
    const hOff = layout.cards.find((c) => c.id === "ceo")!.height;
    expect(hOff).toBeLessThan(hOn);
  });

  it("числовая секция: значение, цвет по шкале и легенда", () => {
    const doc: PowerMapDoc = {
      ...base,
      strip: numberStrip(),
      people: base.people.map((p) =>
        p.id === "ceo" ? { ...p, fields: { ...(p.fields ?? {}), influenceScore: "80" } } : p,
      ),
    };
    const person = doc.people.find((p) => p.id === "ceo")!;
    const chip = stripChip(person, doc.strip.sections[0]!);
    expect(chip?.code).toBe("80");
    // 80 между 50 и 100: жёлтый → зелёный, цвет не крайний.
    expect(chip?.color).not.toBe(DEFAULT_STOPS[1]!.color);
    expect(chip?.color).not.toBe(DEFAULT_STOPS[2]!.color);
    expect(chip?.color).toMatch(/^#[0-9a-f]{6}$/);

    const legend = stripLegend(doc.strip.sections);
    expect(legend[0]!.scale).toEqual({ min: 0, max: 100, stops: DEFAULT_STOPS });

    const layout = computeLayout(doc, THEMES.light, "full");
    const boxes = chipBoxes(person, doc.strip, 200);
    expect(boxes).toHaveLength(1);
    // Чипы не вылезают за внутреннюю ширину карточки.
    const card = layout.cards.find((c) => c.id === "ceo")!;
    const inner = card.width - 20;
    const multi = chipBoxes(person, doc.strip, inner);
    expect(Math.max(...multi.map((b) => b.x + b.w))).toBeLessThanOrEqual(inner + 0.001);
    expect(renderSvg(doc, layout, { theme: THEMES.light })).toContain(">80<");
  });

  it("свой список кодов: расшифровка в легенде, неизвестный код — пустой чип", () => {
    const section = blankSection([]);
    section.kind = "codes";
    section.field = "team";
    section.label = "Команда";
    section.codes = [
      { code: "sales", label: "Продажи", color: "#2da44e" },
      { code: "ops", label: "Операции", color: "#5b8def" },
    ];
    const strip: Strip = { counterpart: true, sections: [section] };
    const doc: PowerMapDoc = {
      ...base,
      strip,
      people: base.people.map((p) =>
        p.id === "ceo"
          ? { ...p, team: "ops" }
          : p.id === "sales"
            ? { ...p, team: "sales" }
            : { ...p, team: undefined },
      ),
    };
    expect(personChips(doc.people.find((p) => p.id === "ceo")!, strip)[0]?.code).toBe("ops");
    expect(personChips(doc.people.find((p) => p.id === "sales")!, strip)[0]?.label).toBe("Продажи");
    const unknown = doc.people.find((p) => p.id !== "ceo" && p.id !== "sales")!;
    expect(personChips(unknown, strip)[0]).toBeNull();

    const legend = stripLegend(strip.sections);
    expect(legend[0]!.items.map((i) => i.text)).toEqual(["sales", "ops"]);
    expect(legend[0]!.items[1]!.label).toBe("Операции");
  });

  it("шкала: крайние цвета и середина", () => {
    const stops = [
      { at: 0, color: "#000000" },
      { at: 100, color: "#ffffff" },
    ];
    expect(scaleColor(stops, -5)).toBe("#000000");
    expect(scaleColor(stops, 120)).toBe("#ffffff");
    expect(scaleColor(stops, 50)).toBe("#808080");
  });

  it("экспорт и разбор .mmd сохраняют полосу; полоса по умолчанию не пишется", () => {
    const plain = exportMermaid(base);
    expect(plain).not.toMatch(/^strip /m);

    const custom: PowerMapDoc = { ...base, strip: { ...numberStrip(), counterpart: false } };
    const text = exportMermaid(custom);
    expect(text).toMatch(/^strip counterpart off$/m);
    expect(text).toMatch(/^strip section /m);

    const back = parseMermaid(text);
    expect(back.ok).toBe(true);
    expect(back.doc!.strip.counterpart).toBe(false);
    expect(back.doc!.strip.sections).toHaveLength(1);
    expect(back.doc!.strip.sections[0]!.kind).toBe("number");
    expect(back.doc!.strip.sections[0]!.field).toBe("influenceScore");

    // Старый файл без директив получает состав code2graph.
    const legacy = parseMermaid(exportMermaid(base));
    expect(legacy.doc!.strip.sections.map((s) => s.id)).toEqual([
      "role",
      "influence",
      "action",
      "attitude",
    ]);
  });

  it("печать/экспорт: легенда оценок в SVG, выключена в тестах по умолчанию", () => {
    const doc: PowerMapDoc = {
      ...base,
      strip: numberStrip(),
      people: base.people.map((p) =>
        p.id === "ceo" ? { ...p, fields: { ...(p.fields ?? {}), influenceScore: "80" } } : p,
      ),
    };
    const layout = computeLayout(doc, THEMES.light, "full");
    const plain = renderSvg(doc, layout, { theme: THEMES.light });
    expect(plain).not.toContain('class="legend"');

    const svg = renderSvg(doc, layout, { theme: THEMES.light, legend: true });
    expect(svg).toContain('class="legend"');
    expect(svg).toContain('data-legend="powermap"');
    expect(svg).toContain("Роли");
    expect(svg).toContain("Влияние");
    expect(svg).toContain(">E<");
  });

  it("печать/экспорт: выключенная легенда документа не рисуется", () => {
    const doc: PowerMapDoc = { ...base, legend: { on: false } };
    const layout = computeLayout(doc, THEMES.light, "full");
    expect(renderSvg(doc, layout, { theme: THEMES.light, legend: true })).not.toContain('class="legend"');
  });

  it("коды поля берутся из полосы, иначе из палитры code2graph", () => {
    expect(codesForField(DEFAULT_STRIP, "role").map((code) => code.code)).toEqual(["E", "D", "A", "U", "C"]);
    expect(codesForField(DEFAULT_STRIP, "role").find((code) => code.code === "E")?.label).toBe("Endorser");
    const custom: Strip = {
      counterpart: true,
      sections: [
        {
          id: "role",
          kind: "codes",
          label: "Роль",
          field: "role",
          codes: [{ code: "E", label: "Заказчик", color: "#e5534b" }],
          min: 0,
          max: 100,
          stops: [],
        },
      ],
    };
    expect(codesForField(custom, "role")[0]?.label).toBe("Заказчик");
    expect(codesForField(custom, "role")[0]?.color).toBe("#e5534b");
  });

  it("битая строка strip не роняет разбор", () => {
    const text = `powermap\ntitle Тест\nlegend on\nstrip section {не json}\nemployee [Иван]\n`;
    const parsed = parseMermaid(text);
    expect(parsed.ok).toBe(true);
    expect(parsed.doc!.strip.sections.every((s) => s.id !== "")).toBe(true);
  });
});
