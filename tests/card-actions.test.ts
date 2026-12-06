import { describe, expect, it } from "vitest";
import { newDoc } from "@/core/model/doc";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  addRelative,
  copySelection,
  createTeam,
  dissolveTeam,
  duplicateTeam,
  groupCards,
  importGroups,
  pasteClipboard,
  uniqueTeamId,
} from "@/core/edit/ops";
import { commonTeam, filterCardsByTeam, teamsCompatible } from "@/core/selection";

function base(): PowerMapDoc {
  return {
    ...newDoc("Команды"),
    teams: [
      { id: "top", label: "Топ" },
      { id: "sales", label: "Продажи", parent: "top" },
      { id: "it", label: "ИТ" },
    ],
    people: [
      { id: "ceo", name: "Иван" },
      { id: "cfo", name: "Ольга", team: "top" },
      { id: "s1", name: "Сергей", team: "sales" },
      { id: "s2", name: "Анна", team: "sales" },
      { id: "dev", name: "Пётр", team: "it" },
    ],
    relations: [
      { id: "r1", from: "ceo", to: "cfo", kind: "reports" },
      { id: "r2", from: "cfo", to: "s1", kind: "reports" },
      { id: "r3", from: "s1", to: "s2", kind: "influence" },
    ],
    positions: {
      s1: { x: 100, y: 100, pinned: true },
      s2: { x: 300, y: 100, pinned: true },
    },
  };
}

describe("addRelative", () => {
  it("начальник встаёт между прежним руководителем и карточкой", () => {
    const doc = base();
    const res = addRelative(doc, "s1", "boss", { x: 100, y: 100, width: 160, height: 80 });
    expect(res).not.toBeNull();
    const next = res!.doc;
    const id = res!.id;
    // Прежняя связь cfo → s1 переехала на новую карточку, добавлена новая → s1.
    expect(next.relations.find((r) => r.id === "r2")?.to).toBe(id);
    expect(next.relations.some((r) => r.from === id && r.to === "s1" && r.kind === "reports")).toBe(true);
    expect(next.people.find((p) => p.id === id)?.team).toBe("sales");
    expect(next.positions[id]).toMatchObject({ x: 100, pinned: true });
  });

  it("подчинённый получает связь reports от карточки", () => {
    const res = addRelative(base(), "s2", "subordinate", { x: 300, y: 100, width: 160, height: 80 });
    const next = res!.doc;
    expect(next.relations.some((r) => r.from === "s2" && r.to === res!.id && r.kind === "reports")).toBe(true);
    expect(next.positions[res!.id]?.y).toBeGreaterThan(180);
  });

  it("коллега привязывается к тому же руководителю, а без него — просто рядом", () => {
    const withManager = addRelative(base(), "s1", "colleague", { x: 100, y: 100, width: 160, height: 80 });
    expect(withManager!.doc.relations.some((r) => r.from === withManager!.id && r.to === "cfo")).toBe(true);

    const alone = addRelative(base(), "ceo", "colleague", { x: 0, y: 0, width: 160, height: 80 });
    expect(alone!.doc.relations.some((r) => r.from === alone!.id || r.to === alone!.id)).toBe(false);
  });
});

describe("группы", () => {
  it("свободный id команды не повторяется", () => {
    expect(uniqueTeamId(base(), "sales")).toBe("sales-2");
    expect(uniqueTeamId(base(), "new team")).toBe("new-team");
  });

  it("группа из выделенных вкладывается в их общую группу", () => {
    const doc = base();
    const parent = commonTeam(doc, ["s1", "s2"]);
    expect(parent).toBe("sales");
    const res = groupCards(doc, ["s1", "s2"], { parent });
    const team = res.doc.teams.find((t) => t.id === res.id);
    expect(team?.parent).toBe("sales");
    expect(res.doc.people.filter((p) => p.team === res.id).map((p) => p.id).sort()).toEqual(["s1", "s2"]);
  });

  it("дубль группы копирует поддерево, людей и связи внутри", () => {
    const res = duplicateTeam(base(), "sales");
    const next = res.doc;
    const copy = next.teams.find((t) => t.id === res.teamId);
    expect(copy?.label).toBe("Продажи (копия)");
    expect(copy?.parent).toBe("top");
    expect(res.ids.length).toBe(2);
    const copied = next.people.filter((p) => p.team === res.teamId);
    expect(copied.length).toBe(2);
    // Связь cfo → s1 наружу не копируется, связь s1 → s2 внутри — копируется.
    expect(next.relations.length).toBe(base().relations.length + 1);
    expect(copied.some((p) => p.name === "Сергей (копия)")).toBe(true);
  });

  it("роспуск: люди остаются или уходят вместе с группой", () => {
    const keep = dissolveTeam(base(), "sales", "keep");
    expect(keep.teams.some((t) => t.id === "sales")).toBe(false);
    expect(keep.people.filter((p) => p.team === "sales").length).toBe(0);
    expect(keep.people.length).toBe(base().people.length);

    const gone = dissolveTeam(base(), "sales", "people");
    expect(gone.people.length).toBe(base().people.length - 2);
    expect(gone.relations.some((r) => r.to === "s1" || r.from === "s1")).toBe(false);
  });

  it("вложенные группы поднимаются к родителю распущенной", () => {
    const doc = base();
    doc.teams.push({ id: "lead", label: "Лиды", parent: "sales" });
    const next = dissolveTeam(doc, "sales", "keep");
    expect(next.teams.find((t) => t.id === "lead")?.parent).toBe("top");
  });
});

describe("буфер обмена", () => {
  it("копирует только внутренние связи и вставляет со сдвигом", () => {
    const doc = base();
    const payload = copySelection(doc, ["s1", "s2"]);
    expect(payload.relations.map((r) => r.id)).toEqual(["r3"]);
    const res = pasteClipboard(doc, payload, { x: 500, y: 300 });
    expect(res.ids.length).toBe(2);
    expect(res.doc.relations.length).toBe(doc.relations.length + 1);
    const [first] = res.ids;
    expect(res.doc.positions[first]).toMatchObject({ x: 500, y: 300, pinned: true });
    expect(res.doc.people.find((p) => p.id === res.ids[1])?.team).toBe("sales");
  });
});

describe("правило одной группы", () => {
  it("команды совместимы только внутри одной ветки", () => {
    const doc = base();
    expect(teamsCompatible(doc, "sales", "top")).toBe(true);
    expect(teamsCompatible(doc, "sales", "it")).toBe(false);
    expect(teamsCompatible(doc, "it", undefined)).toBe(false);
  });

  it("чужие карточки не добавляются к выделению", () => {
    const res = filterCardsByTeam(base(), ["s1"], ["dev", "s2"]);
    expect(res.cards).toEqual(["s1", "s2"]);
    expect(res.dropped).toBe(1);
  });

  it("пустое выделение якорится за первую карточку", () => {
    const res = filterCardsByTeam(base(), [], ["s1", "dev"]);
    expect(res.cards).toEqual(["s1"]);
    expect(res.dropped).toBe(1);
  });
});

describe("импорт групп из .mmd", () => {
  const parsed: PowerMapDoc = {
    ...newDoc("Файл"),
    teams: [
      { id: "sales", label: "Продажи" },
      { id: "it", label: "ИТ" },
      { id: "empty", label: "Пустая" },
    ],
    people: [
      { id: "s1", name: "Сергей", team: "sales" },
      { id: "s2", name: "Анна", team: "sales" },
      { id: "dev", name: "Пётр", team: "it" },
    ],
    relations: [
      { id: "r1", from: "s1", to: "s2", kind: "reports" },
      { id: "r2", from: "s1", to: "dev", kind: "influence" },
    ],
    positions: {
      s1: { x: 0, y: 0, pinned: true },
      s2: { x: 200, y: 0, pinned: true },
    },
  };

  it("берёт только выбранные группы, связи — внутри", () => {
    const doc = base();
    const res = importGroups(doc, parsed, ["sales"], { x: 900, y: 400 });
    expect(res.teams).toBe(1);
    expect(res.ids.length).toBe(2);
    expect(res.doc.relations.length).toBe(doc.relations.length + 1); // только r1
    const placed = res.ids.map((id) => res.doc.positions[id]);
    expect(placed[0]?.x).toBe(900);
    expect(placed[1]?.x).toBe(1100);
  });

  it("при совпадении id получает суффикс", () => {
    const doc = base(); // уже есть команда sales и карточка s1
    const res = importGroups(doc, { ...parsed, people: [{ id: "s1", name: "Сергей", team: "sales" }] }, ["sales"], { x: 0, y: 0 });
    expect(res.teamId).not.toBe("sales");
    const imported = res.doc.people.find((p) => p.id === res.ids[0]);
    expect(imported?.id).not.toBe("s1");
    expect(imported?.team).toBe(res.teamId);
    expect(res.doc.people.find((p) => p.id === "s1")?.team).toBe("sales");
  });
});
