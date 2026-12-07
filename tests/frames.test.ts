import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import {
  FRAME_HEADER,
  FRAME_PAD,
  computeLayout,
  computeTeamFrames,
  frameLabelBaseline,
  separateTeamBlocks,
  type PlacedCard,
  type TeamFrame,
} from "@/core/layout/layout";
import { assignTeam, updateTeam } from "@/core/edit/ops";
import type { PowerMapDoc } from "@/core/model/doc";

function card(id: string, team: string, x: number, y: number): PlacedCard {
  return {
    id,
    person: { id, name: id, team } as PlacedCard["person"],
    x,
    y,
    width: 100,
    height: 50,
    depth: 0,
    pinned: false,
  };
}

function makeDoc(teams: string[]): PowerMapDoc {
  return {
    title: "t",
    people: [],
    teams: teams.map((id) => ({ id, label: id })),
    relations: [],
    linkStyles: [],
    positions: {},
  } as unknown as PowerMapDoc;
}

function intersects(a: TeamFrame, b: TeamFrame): boolean {
  const dx = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const dy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return dx > 0 && dy > 0;
}

function anyOverlap(frames: TeamFrame[]): boolean {
  for (let i = 0; i < frames.length; i += 1) {
    for (let j = i + 1; j < frames.length; j += 1) {
      if (intersects(frames[i], frames[j])) return true;
    }
  }
  return false;
}

const teamsDoc = parseMermaid(
  readFileSync(join(__dirname, "fixtures", "03-teams.powermap"), "utf8"),
).doc!;

describe("BL-160: разнос рамок команд", () => {
  it("пересекающиеся рамки разъезжаются", () => {
    const d = makeDoc(["front", "back"]);
    const cards = [
      card("a", "front", 0, 0),
      card("b", "front", 200, 0),
      card("d", "front", 0, 200),
      card("e", "front", 200, 200),
      card("c", "back", 50, 20),
    ];
    expect(anyOverlap(computeTeamFrames(d, cards))).toBe(true);

    const { cards: moved, frames } = separateTeamBlocks(d, cards);
    expect(frames).toHaveLength(2);
    expect(anyOverlap(frames)).toBe(false);
    expect(moved.find((c) => c.id === "c")!.y).not.toBe(20);
    // сдвигается меньшая команда, крупная структура остаётся на месте
    expect(moved.find((c) => c.id === "a")!.y).toBe(0);
  });

  it("разнос не раздувает карту: при росте площади больше порога всё остаётся как было", () => {
    const teams = ["t1", "t2", "t3", "t4", "t5", "t6"];
    const d = makeDoc(teams);
    const cards = teams.map((t, i) => card(`p${i}`, t, 0, 0));
    const { cards: moved } = separateTeamBlocks(d, cards);
    expect(moved.map((c) => [c.x, c.y])).toEqual(cards.map((c) => [c.x, c.y]));
  });

  it("фикстура 03-teams: неродственные команды не пересекаются", () => {
    const layout = computeLayout(teamsDoc);
    expect(layout.frames.length).toBeGreaterThan(1);
    const parentOf = new Map(teamsDoc.teams.map((t) => [t.id, t.parent ?? null]));
    const nested = (a: string, b: string): boolean => {
      for (let cur = parentOf.get(a) ?? null; cur; cur = parentOf.get(cur) ?? null) if (cur === b) return true;
      return false;
    };
    const frames = layout.frames;
    for (let i = 0; i < frames.length; i += 1) {
      for (let j = i + 1; j < frames.length; j += 1) {
        const a = frames[i].id;
        const b = frames[j].id;
        if (nested(a, b) || nested(b, a)) continue; // вложенные команды накрывают друг друга намеренно
        expect(intersects(frames[i], frames[j]), `${a} ∩ ${b}`).toBe(false);
      }
    }
  });

  it("BL-151: подпись рамки в запасной полосе, не пересекает карточки команды", () => {
    const layout = computeLayout(teamsDoc);
    expect(layout.frames.length).toBeGreaterThan(0);
    for (const frame of layout.frames) {
      const baseline = frameLabelBaseline(frame.y);
      expect(baseline).toBeGreaterThan(frame.y);
      expect(baseline).toBeLessThanOrEqual(frame.y + FRAME_HEADER);
      const members = layout.cards.filter((c) => c.person.team === frame.id);
      // Рамка только из вложенных групп — прямых карточек нет, полосу не проверяем.
      if (members.length === 0) continue;
      const topCard = Math.min(...members.map((c) => c.y));
      // карточки ниже полосы заголовка; baseline + ascent не залезает в них
      expect(topCard).toBeGreaterThanOrEqual(frame.y + FRAME_PAD + FRAME_HEADER);
      expect(baseline + 2).toBeLessThanOrEqual(topCard);
    }
  });

  it("BL-213: родительская рамка охватывает вложенную группу", () => {
    const layout = computeLayout(teamsDoc);
    const back = layout.frames.find((f) => f.id === "back")!;
    const core = layout.frames.find((f) => f.id === "core")!;
    expect(core.x).toBeGreaterThanOrEqual(back.x);
    expect(core.y).toBeGreaterThanOrEqual(back.y);
    expect(core.x + core.width).toBeLessThanOrEqual(back.x + back.width);
    expect(core.y + core.height).toBeLessThanOrEqual(back.y + back.height);
  });

  it("BL-213: смена parent с пинами перерисовывает старую и новую группу", () => {
    const base = computeLayout(teamsDoc);
    const pinned = {
      ...teamsDoc,
      positions: Object.fromEntries(
        base.cards.map((c) => [c.id, { x: c.x, y: c.y, pinned: true as const }]),
      ),
    };
    const before = computeLayout(pinned);
    const next = updateTeam(pinned, "core", { parent: "front" });
    const after = computeLayout(next);

    const frontBefore = before.frames.find((f) => f.id === "front")!;
    const frontAfter = after.frames.find((f) => f.id === "front")!;
    const backBefore = before.frames.find((f) => f.id === "back")!;
    const backAfter = after.frames.find((f) => f.id === "back")!;

    // Новая группа выросла вокруг вложенной; старая сжалась без неё.
    expect(frontAfter.width * frontAfter.height).toBeGreaterThan(frontBefore.width * frontBefore.height);
    expect(backAfter.width * backAfter.height).toBeLessThan(backBefore.width * backBefore.height);

    const core = after.frames.find((f) => f.id === "core")!;
    expect(core.x).toBeGreaterThanOrEqual(frontAfter.x);
    expect(core.y).toBeGreaterThanOrEqual(frontAfter.y);
    expect(core.x + core.width).toBeLessThanOrEqual(frontAfter.x + frontAfter.width);
    expect(core.y + core.height).toBeLessThanOrEqual(frontAfter.y + frontAfter.height);
  });

  it("BL-213: смена team у карточки перерисовывает обе группы", () => {
    const base = computeLayout(teamsDoc);
    const pinned = {
      ...teamsDoc,
      positions: Object.fromEntries(
        base.cards.map((c) => [c.id, { x: c.x, y: c.y, pinned: true as const }]),
      ),
    };
    const before = computeLayout(pinned);
    const next = assignTeam(pinned, ["sales"], "back");
    const after = computeLayout(next);

    const frontBefore = before.frames.find((f) => f.id === "front")!;
    const frontAfter = after.frames.find((f) => f.id === "front")!;
    const backBefore = before.frames.find((f) => f.id === "back")!;
    const backAfter = after.frames.find((f) => f.id === "back")!;

    expect(frontAfter.width * frontAfter.height).toBeLessThan(frontBefore.width * frontBefore.height);
    expect(backAfter.width * backAfter.height).toBeGreaterThan(backBefore.width * backBefore.height);
  });

  it("ручной пин отключает авто-разнос", () => {
    const free = computeLayout(teamsDoc).cards.find((c) => c.id === "cfo")!;
    const pinned = computeLayout({
      ...teamsDoc,
      positions: { cfo: { x: 40, y: 420, pinned: true } },
    }).cards.find((c) => c.id === "cfo")!;
    // без пина раскладка сдвинула команду, с пином карточка стоит там, куда её поставили
    expect(free.y).not.toBe(420);
    expect(pinned.y).toBe(420);
    expect(pinned.x).toBe(40);
  });
});
