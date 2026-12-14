import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { measureScoreLegend } from "@/core/render/legend";
import { SAMPLE_TEAMS, sampleSource } from "@/samples";

describe("пример на языке оболочки", () => {
  it("русский текст совпадает с исходной схемой", () => {
    expect(sampleSource("ru")).toBe(SAMPLE_TEAMS);
  });

  it("английский пример разбирается и подписывает карту и легенду", () => {
    const parsed = parseMermaid(sampleSource("en"));
    expect(parsed.ok).toBe(true);
    const doc = parsed.doc!;
    doc.meta.locale = "en";
    expect(doc.meta.title).toBe("Influence map");
    expect(doc.people.find((p) => p.id === "ceo")?.name).toBe("Ivan Petrov");
    expect(doc.teams.find((t) => t.id === "front")?.label).toBe("Front Office");
    expect(doc.relations.some((r) => r.label === "budget")).toBe(true);
    const legend = measureScoreLegend(doc);
    expect(legend?.columns[0]?.title).toBe("Roles");
    expect(legend?.columns[0]?.rows[0]?.name).toBe("Endorser");
  });

  it("немецкий пример не оставляет русские подписи связей", () => {
    const parsed = parseMermaid(sampleSource("de"));
    expect(parsed.ok).toBe(true);
    expect(parsed.doc?.meta.title).toBe("Einflusskarte");
    expect(parsed.doc?.linkStyles.map((s) => s.label)).toEqual(["Unterstützer", "Blockierer"]);
  });
});
