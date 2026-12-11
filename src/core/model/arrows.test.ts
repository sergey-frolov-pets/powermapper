import { describe, expect, it } from "vitest";
import { relationArrows, relationBothWays } from "./arrows";
import type { PowerMapDoc, Relation } from "./doc";

function rel(partial: Partial<Relation> = {}): Relation {
  return {
    id: "r1",
    from: "a",
    to: "b",
    kind: "influence",
    ...partial,
  };
}

function doc(linkStyles: PowerMapDoc["linkStyles"] = []): PowerMapDoc {
  return {
    schemaVersion: 2,
    meta: { id: "doc1", title: "Тест" },
    people: [],
    relations: [],
    teams: [],
    linkStyles,
    positions: {},
    assets: {},
    strip: undefined,
    legend: undefined,
    comms: undefined,
    reportsStyle: undefined,
  } as unknown as PowerMapDoc;
}

describe("relationArrows", () => {
  it("по умолчанию — стрелка только в конце", () => {
    expect(relationArrows(rel())).toEqual({ fromArrow: "none", toArrow: "arrow" });
    expect(relationBothWays(rel())).toBe(false);
  });

  it("both: true → стрелки с обеих сторон", () => {
    expect(relationArrows(rel({ both: true }))).toEqual({ fromArrow: "arrow", toArrow: "arrow" });
    expect(relationBothWays(rel({ both: true }))).toBe(true);
  });

  it("явные fromArrow/toArrow перекрывают both и умолчания", () => {
    expect(relationArrows(rel({ fromArrow: "arrow", toArrow: "none" }))).toEqual({
      fromArrow: "arrow",
      toArrow: "none",
    });
    expect(relationArrows(rel({ both: true, fromArrow: "none" }))).toEqual({
      fromArrow: "none",
      toArrow: "arrow",
    });
    expect(relationBothWays(rel({ fromArrow: "arrow", toArrow: "arrow" }))).toBe(true);
  });

  it("arrows типа связи: end — умолчание, both — с обеих сторон, none — без стрелок", () => {
    const d = doc([{ name: "mentor", color: "#000", style: "solid", label: "", width: 1.4, arrows: "both" }]);
    expect(relationArrows(rel({ linkType: "mentor" }), d)).toEqual({
      fromArrow: "arrow",
      toArrow: "arrow",
    });
    expect(relationBothWays(rel({ linkType: "mentor" }), d)).toBe(true);

    const dNone = doc([{ name: "rival", color: "#000", style: "solid", label: "", width: 1.4, arrows: "none" }]);
    expect(relationArrows(rel({ linkType: "rival" }), dNone)).toEqual({
      fromArrow: "none",
      toArrow: "none",
    });

    const dEnd = doc([{ name: "partner", color: "#000", style: "solid", label: "", width: 1.4 }]);
    expect(relationArrows(rel({ linkType: "partner" }), dEnd)).toEqual({
      fromArrow: "none",
      toArrow: "arrow",
    });
  });

  it("явные поля связи сильнее arrows типа связи; reports не читает типы", () => {
    const d = doc([{ name: "mentor", color: "#000", style: "solid", label: "", width: 1.4, arrows: "both" }]);
    expect(relationArrows(rel({ linkType: "mentor", toArrow: "none" }), d)).toEqual({
      fromArrow: "none",
      toArrow: "none",
    });
    expect(relationArrows(rel({ kind: "reports", linkType: "mentor" }), d)).toEqual({
      fromArrow: "none",
      toArrow: "arrow",
    });
  });

  it("нет типа в doc.linkStyles — умолчания", () => {
    const d = doc([{ name: "other", color: "#000", style: "solid", label: "", width: 1.4, arrows: "none" }]);
    expect(relationArrows(rel({ linkType: "missing" }), d)).toEqual({
      fromArrow: "none",
      toArrow: "arrow",
    });
    expect(relationArrows(rel({ linkType: "mentor" }), doc())).toEqual({
      fromArrow: "none",
      toArrow: "arrow",
    });
  });
});
