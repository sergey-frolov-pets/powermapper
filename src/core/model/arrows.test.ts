import { describe, expect, it } from "vitest";
import { relationArrows, relationBothWays } from "./arrows";
import type { Relation } from "./doc";

function rel(partial: Partial<Relation> = {}): Relation {
  return {
    id: "r1",
    from: "a",
    to: "b",
    kind: "influence",
    ...partial,
  };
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
});
