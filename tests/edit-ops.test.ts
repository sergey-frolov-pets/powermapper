import { describe, expect, it } from "vitest";
import { newDoc } from "@/core/model/doc";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  addLinkStyle,
  addPerson,
  addRelation,
  assignTeam,
  duplicatePeople,
  idFromName,
  relationsOf,
  removeLinkStyle,
  removePeople,
  removeRelations,
  routePatch,
  uniqueId,
  uniqueLinkStyleName,
  updateLinkStyle,
  updatePerson,
  updateRelation,
  validatePerson,
} from "@/core/edit/ops";

function docWith(): PowerMapDoc {
  const base = newDoc("Тест");
  return {
    ...base,
    people: [
      { id: "ceo", name: "Иван Петров" },
      { id: "cfo", name: "Ольга Орлова" },
      { id: "ops", name: "Пётр Сидоров" },
    ],
    relations: [
      { id: "r1", from: "ceo", to: "cfo", kind: "reports" },
      { id: "r2", from: "ceo", to: "ops", kind: "influence" },
      { id: "r3", from: "cfo", to: "ops", kind: "reports" },
    ],
    positions: { ceo: { x: 100, y: 40, pinned: true } },
  };
}

describe("idFromName / uniqueId", () => {
  it("транслитерирует и чистит", () => {
    expect(idFromName("Иван Петров")).toBe("ivan-petrov");
    expect(idFromName("  CFO (финансы) ")).toBe("cfo-finansy");
    expect(idFromName("...")).toBe("person");
  });

  it("не даёт занять занятый id", () => {
    const doc = docWith();
    expect(uniqueId(doc, "cfo")).toBe("cfo-2");
    expect(uniqueId(doc, "new")).toBe("new");
    expect(uniqueId(doc, "плохой id")).toBe("person");
  });
});

describe("updatePerson", () => {
  it("меняет только указанные поля", () => {
    const next = updatePerson(docWith(), "cfo", { title: "Финансовый директор" });
    expect(next.people[1]).toEqual({ id: "cfo", name: "Ольга Орлова", title: "Финансовый директор" });
    expect(next.people[0]).toEqual({ id: "ceo", name: "Иван Петров" });
  });

  it("неизвестный id — тот же документ", () => {
    const doc = docWith();
    expect(updatePerson(doc, "нет", { name: "X" })).toBe(doc);
  });
});

describe("addPerson", () => {
  it("создаёт с id из имени и позицией", () => {
    const { doc, id } = addPerson(docWith(), { name: "Мария Смирнова", at: { x: 10.4, y: 20.6 } });
    expect(id).toBe("mariya-smirnova");
    expect(doc.people.at(-1)).toEqual({ id, name: "Мария Смирнова" });
    expect(doc.positions[id]).toEqual({ x: 10, y: 21, pinned: true });
  });

  it("пустое имя не ломает документ", () => {
    const { doc, id } = addPerson(docWith(), { name: "   " });
    expect(doc.people.at(-1)?.name).toBe("Без имени");
    expect(id).toBe("person");
  });
});

describe("removePeople", () => {
  it("уносит связи и позиции", () => {
    const next = removePeople(docWith(), ["cfo"]);
    expect(next.people.map((p) => p.id)).toEqual(["ceo", "ops"]);
    expect(next.relations.map((r) => r.id)).toEqual(["r2"]);
    expect(next.positions.cfo).toBeUndefined();
  });

  it("пустой список — тот же документ", () => {
    const doc = docWith();
    expect(removePeople(doc, [])).toBe(doc);
  });
});

describe("duplicatePeople", () => {
  it("копирует с суффиксом и сдвигом", () => {
    const { doc, ids } = duplicatePeople(docWith(), ["ceo"]);
    expect(ids).toEqual(["ivan-petrov"]);
    expect(doc.people.at(-1)).toMatchObject({ id: "ivan-petrov", name: "Иван Петров (копия)" });
    expect(doc.positions["ivan-petrov"]).toEqual({ x: 128, y: 68, pinned: true });
  });

  it("без известной позиции копия остаётся на авто-раскладке", () => {
    const { doc, ids } = duplicatePeople(docWith(), ["cfo"]);
    expect(doc.positions[ids[0]]).toBeUndefined();
  });

  it("копия занятого id получает номер", () => {
    const first = duplicatePeople(docWith(), ["ceo"]);
    const second = duplicatePeople(first.doc, ["ceo"]);
    expect(second.ids[0]).toBe("ivan-petrov-2");
  });
});

describe("addRelation", () => {
  it("создаёт связь", () => {
    const res = addRelation(docWith(), { from: "ops", to: "cfo", kind: "influence" });
    expect(res?.id).toBe("ops-influence-cfo");
    expect(res?.doc.relations).toHaveLength(4);
  });

  it("не дублирует и не связывает саму с собой", () => {
    const doc = docWith();
    expect(addRelation(doc, { from: "ceo", to: "cfo", kind: "reports" })).toBeNull();
    expect(addRelation(doc, { from: "ceo", to: "ceo", kind: "reports" })).toBeNull();
    expect(addRelation(doc, { from: "ceo", to: "нет", kind: "reports" })).toBeNull();
  });

  it("одинаковые концы с другим типом — отдельная связь", () => {
    const res = addRelation(docWith(), { from: "ceo", to: "cfo", kind: "influence" });
    expect(res?.id).toBe("ceo-influence-cfo");
  });

  it("пишет linkType у влияния", () => {
    const res = addRelation(docWith(), {
      from: "ops",
      to: "cfo",
      kind: "influence",
      linkType: "mentor",
    });
    expect(res?.doc.relations.find((r) => r.id === res.id)?.linkType).toBe("mentor");
  });
});

describe("linkStyles", () => {
  it("создаёт тип и подбирает свободное имя", () => {
    const doc = docWith();
    const first = addLinkStyle(doc, { name: "mentor", label: "наставник", color: "#0969da" });
    expect(first?.name).toBe("mentor");
    expect(first?.doc.linkStyles).toHaveLength(1);
    expect(uniqueLinkStyleName(first!.doc, "mentor")).toBe("mentor-2");
    expect(addLinkStyle(first!.doc, { name: "mentor" })).toBeNull();
    expect(addLinkStyle(doc, { name: "плохой id" })).toBeNull();
  });

  it("переименовывает тип и обновляет linkType у рёбер", () => {
    const base = addLinkStyle(docWith(), { name: "mentor", label: "наставник" })!.doc;
    const withEdge = addRelation(base, {
      from: "ops",
      to: "cfo",
      kind: "influence",
      linkType: "mentor",
    })!.doc;
    const next = updateLinkStyle(withEdge, "mentor", { name: "coach", label: "коуч" });
    expect(next?.linkStyles[0]).toMatchObject({ name: "coach", label: "коуч" });
    expect(next?.relations.find((r) => r.from === "ops")?.linkType).toBe("coach");
  });

  it("удаляет тип и снимает linkType у рёбер", () => {
    const base = addLinkStyle(docWith(), { name: "blocker", color: "#cf222e", style: "dash" })!.doc;
    const withEdge = updateRelation(
      addRelation(base, { from: "ops", to: "cfo", kind: "influence", linkType: "blocker" })!.doc,
      "ops-influence-cfo",
      { linkType: "blocker" },
    );
    const next = removeLinkStyle(withEdge, "blocker");
    expect(next.linkStyles).toHaveLength(0);
    expect(next.relations.find((r) => r.id === "ops-influence-cfo")?.linkType).toBeUndefined();
  });
});

describe("updateRelation / removeRelations", () => {
  it("правит подпись и толщину", () => {
    const next = updateRelation(docWith(), "r1", { label: "прямая", width: 2.5 });
    expect(next.relations[0]).toMatchObject({ label: "прямая", width: 2.5 });
  });

  it("удаляет пачкой", () => {
    expect(removeRelations(docWith(), ["r1", "r3"]).relations.map((r) => r.id)).toEqual(["r2"]);
  });
});

describe("assignTeam", () => {
  it("ставит и снимает команду", () => {
    const set = assignTeam(docWith(), ["ceo", "cfo"], "front");
    expect(set.people.map((p) => p.team)).toEqual(["front", "front", undefined]);
    const cleared = assignTeam(set, ["ceo"]);
    expect(cleared.people[0].team).toBeUndefined();
  });
});

describe("validatePerson", () => {
  const doc = docWith();

  it("ловит пустое имя, плохой id и цвет", () => {
    const { errors } = validatePerson(doc, { id: "плохой id", name: " ", color: "red" });
    expect(errors.name).toBeTruthy();
    expect(errors.id).toBeTruthy();
    expect(errors.color).toBeTruthy();
  });

  it("не считает ошибкой свой же id", () => {
    expect(validatePerson(doc, { id: "ceo", name: "Иван" }, "ceo").errors.id).toBeUndefined();
  });

  it("занятый чужой id — ошибка", () => {
    expect(validatePerson(doc, { id: "cfo", name: "Новый" }, "ceo").errors.id).toBeTruthy();
  });

  it("мягкие замечания не блокируют", () => {
    const { errors, warnings } = validatePerson(doc, {
      id: "x",
      name: "Икс",
      counterpart: "нет такого",
      title: "я".repeat(130),
    });
    expect(Object.keys(errors)).toHaveLength(0);
    expect(warnings.counterpart).toBeTruthy();
    expect(warnings.title).toBeTruthy();
  });

  it("проверяет ссылку на фото", () => {
    expect(validatePerson(doc, { id: "a", name: "A", photoUrl: "ftp://x" }).errors.photoUrl).toBeTruthy();
    expect(validatePerson(doc, { id: "a", name: "A", photoUrl: "https://x/y.png" }).errors.photoUrl).toBeUndefined();
  });
});

describe("relationsOf", () => {
  it("находит входящие и исходящие", () => {
    expect(relationsOf(docWith(), "cfo").map((r) => r.id)).toEqual(["r1", "r3"]);
  });
});

describe("routePatch: изгибы связи", () => {
  const rel = { id: "r1", from: "ceo", to: "cfo", kind: "influence" as const, line: "straight" as const };
  const via = [
    { x: 10, y: 20 },
    { x: 30, y: 40 },
  ];

  it("прямая не меняет тип и не принимает via", () => {
    const patch = routePatch(rel, via);
    expect(patch.line).toBeUndefined();
    expect(patch.via).toBeUndefined();
  });

  it("прямая принимает грани якорей", () => {
    const patch = routePatch(rel, [], { fromSide: "right", toSide: "left" });
    expect(patch.fromSide).toBe("right");
    expect(patch.toSide).toBe("left");
    expect(patch.via).toBeUndefined();
  });

  it("кривую и ломаную не переключает", () => {
    expect(routePatch({ ...rel, line: "curve" }, via).line).toBeUndefined();
    expect(routePatch({ ...rel, line: "elbow" }, via).line).toBeUndefined();
    expect(routePatch({ ...rel, line: undefined }, via).line).toBeUndefined();
    expect(routePatch({ ...rel, line: "elbow" }, via).via).toEqual(via);
  });

  it("пустой список изгибов снимает via и не трогает тип", () => {
    const patch = routePatch({ ...rel, via }, []);
    expect(patch.via).toBeUndefined();
    expect(patch.line).toBeUndefined();
  });
});
