import { describe, expect, it } from "vitest";
import { newDoc } from "@/core/model/doc";
import type { PowerMapDoc } from "@/core/model/doc";
import { expandTeamLevel, setTeamLevels } from "@/core/edit/ops";
import { levelState, subtreeIds, teamDepths } from "@/core/layout/levels";
import { computeLayout } from "@/core/layout/layout";

/** Продажи: s1 → s2 → s3 и вторая структура s4 с подчинённым s5. */
function base(): PowerMapDoc {
  return {
    ...newDoc("Уровни"),
    teams: [{ id: "sales", label: "Продажи" }],
    people: [
      { id: "s1", name: "Иван", team: "sales" },
      { id: "s2", name: "Анна", team: "sales" },
      { id: "s3", name: "Пётр", team: "sales" },
      { id: "s4", name: "Ольга", team: "sales" },
      { id: "s5", name: "Максим", team: "sales" },
      { id: "other", name: "Вне группы" },
    ],
    relations: [
      { id: "r1", from: "s1", to: "s2", kind: "reports" },
      { id: "r2", from: "s2", to: "s3", kind: "reports" },
      { id: "r3", from: "s4", to: "s5", kind: "reports" },
    ],
  };
}

describe("уровни групп", () => {
  it("глубина считается от корня каждой структуры группы", () => {
    const d = base();
    const depth = teamDepths(d, "sales");
    expect(depth.get("s1")).toBe(0);
    expect(depth.get("s2")).toBe(1);
    expect(depth.get("s3")).toBe(2);
    expect(depth.get("s4")).toBe(0);
    expect(depth.get("s5")).toBe(1);
    expect(depth.has("other")).toBe(false);
  });

  it("без среза ничего не скрыто", () => {
    const state = levelState(base());
    expect(state.hidden.size).toBe(0);
    expect(state.collapsed.size).toBe(0);
  });

  it("срез 1 оставляет корни двух структур и прячет остальных", () => {
    const state = levelState(setTeamLevels(base(), "sales", 0));
    expect([...state.hidden].sort()).toEqual(["s2", "s3", "s5"]);
    expect(state.collapsed.get("sales")).toEqual({ hidden: 3, level: 0 });
  });

  it("плашка стоит внизу рамки группы и считает скрытых", () => {
    const layout = computeLayout(setTeamLevels(base(), "sales", 0));
    const marker = layout.markers?.find((m) => m.teamId === "sales");
    const frame = layout.frames.find((f) => f.id === "sales");
    expect(marker?.hidden).toBe(3);
    expect(frame).toBeTruthy();
    expect(marker!.y).toBeLessThan(frame!.y + frame!.height);
    expect(layout.cards.map((c) => c.id).sort()).toEqual(["other", "s1", "s4"]);
  });

  it("expandTeamLevel раскрывает ровно на один уровень", () => {
    let d = setTeamLevels(base(), "sales", 0);
    d = expandTeamLevel(d, "sales");
    expect(d.teams[0].levels).toBe(1);
    expect(levelState(d).hidden.has("s3")).toBe(true);
    d = expandTeamLevel(d, "sales");
    expect(levelState(d).hidden.size).toBe(0);
  });

  it("поддерево ограничено своей группой", () => {
    const d: PowerMapDoc = {
      ...base(),
      people: [...base().people, { id: "x", name: "Чужой", team: "it" }],
      relations: [...base().relations, { id: "r4", from: "s2", to: "x", kind: "reports" }],
    };
    expect(subtreeIds(d, "s1", "sales")).toEqual(["s2", "s3"]);
    expect(subtreeIds(d, "s1")).toContain("x");
  });
});
