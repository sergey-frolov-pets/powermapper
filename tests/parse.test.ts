import { describe, expect, it } from "vitest";
import { parseMermaid } from "@/core/parse/adapter";
import { exportMermaid, exportSceneMermaid } from "@/core/parse/mermaid-export";
import { needsSceneCoordinates } from "@/core/files/mmd-profile";
import { computeLayout } from "@/core/layout";
import { docSchema } from "@/core/model/doc";

const SAMPLE = `powermap
title Карта влияния
company Север
legend on
avatar 48
link supporter color=#1a7f37 style=solid label=сторонник
Директор [Иван Петров|Генеральный директор] role=D influence=L action=U attitude=++ counterpart=да gender=m
Финансы [Ольга Орлова|Финансовый директор] role=A influence=M action=S attitude=+ counterpart=- gender=f
Совет [Пётр Иванов|Член совета] role=E influence=S action=M attitude=0 gender=?
Директор -> Финансы
Директор -> Совет
Финансы -supporter-> Директор label=бюджет
Совет -enemy-> Финансы
`;

const TEAMS = `powermap
title Команды
team front "Front Office" fill=#f6f8fa stroke=#0969da
team back "Back Office"
teams row gap 28
ceo [Анна|Директор] role=D team=front
cfo [Илья|Финансы] role=A team=front
cto [Пётр|Технологии] role=D team=back
dev [Мария|Разработка] role=U team=back
ceo -> cfo
cto -> dev
ceo -> cto
cfo -supporter-> cto label=бюджет
`;

describe("parseMermaid → PowerMapDoc", () => {
  it("разбирает базовую карту", () => {
    const res = parseMermaid(SAMPLE);
    expect(res.ok, res.errors.map((e) => e.message).join("; ")).toBe(true);
    const doc = res.doc!;
    expect(doc.people).toHaveLength(3);
    expect(doc.relations).toHaveLength(4);
    expect(doc.meta.title).toBe("Карта влияния");
    expect(doc.meta.company).toBe("Север");
    expect(doc.linkStyles[0]?.name).toBe("supporter");
  });

  it("переносит шкалы и полосу контрагента", () => {
    const doc = parseMermaid(SAMPLE).doc!;
    const dir = doc.people.find((p) => p.id === "Директор")!;
    expect(dir.role).toBe("D");
    expect(dir.influence).toBe("L");
    expect(dir.action).toBe("U");
    expect(dir.attitude).toBe("++");
    expect(dir.counterpart).toBe("да");
    const fin = doc.people.find((p) => p.id === "Финансы")!;
    expect(fin.counterpart).toBeUndefined();
  });

  it("подчинение без стиля на связи, стиль живёт в reportsStyle", () => {
    const doc = parseMermaid(SAMPLE).doc!;
    const solid = doc.relations.find((r) => r.from === "Директор" && r.to === "Финансы")!;
    expect(solid.kind).toBe("reports");
    expect(solid.style).toBeUndefined();
    const toBoard = doc.relations.find((r) => r.from === "Директор" && r.to === "Совет")!;
    expect(toBoard.kind).toBe("reports");
    expect(doc.relations.every((r) => r.style === undefined)).toBe(true);
    expect(doc.reportsStyle).toBeDefined();
    const inf = doc.relations.find((r) => r.kind === "influence" && r.linkType === "supporter")!;
    expect(inf.label).toBe("бюджет");
  });

  it("разбирает команды и вложенность", () => {
    const res = parseMermaid(TEAMS);
    expect(res.ok).toBe(true);
    const doc = res.doc!;
    expect(doc.teams.map((t) => t.id)).toEqual(["front", "back"]);
    expect(doc.people.filter((p) => p.team === "front")).toHaveLength(2);
  });

  it("документ проходит схему", () => {
    const doc = parseMermaid(SAMPLE).doc!;
    expect(() => docSchema.parse(doc)).not.toThrow();
  });

  it("возвращает ошибки с координатами", () => {
    const res = parseMermaid("powermap\nДиректор -unknown-> Финансы\n");
    expect(res.ok).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
    expect(res.errors[0]!.line).toBeGreaterThan(0);
  });
});

describe("exportMermaid", () => {
  it("делает round-trip по людям и связям", () => {
    const doc = parseMermaid(SAMPLE).doc!;
    const text = exportMermaid(doc);
    const again = parseMermaid(text);
    expect(again.ok, again.errors.map((e) => e.message).join("; ")).toBe(true);
    expect(again.doc!.people.map((p) => p.id)).toEqual(doc.people.map((p) => p.id));
    expect(again.doc!.relations).toHaveLength(doc.relations.length);
  });

  it("пишет стиль подчинения в reports-директиве", () => {
    const doc = parseMermaid(SAMPLE).doc!;
    const text = exportMermaid(doc);
    expect(text).toContain("Директор -> Совет");
    if (doc.reportsStyle && doc.reportsStyle !== "solid") {
      expect(text).toMatch(/reports style=\w+/);
    }
  });

  it("пишет ручные позиции карточек", () => {
    const doc = parseMermaid(SAMPLE).doc!;
    const withPos = {
      ...doc,
      positions: {
        "Директор": { x: 120, y: 40 },
        "Совет": { x: 640.5, y: 980, pinned: false },
      },
    };
    const text = exportMermaid(withPos, { coordinates: true });
    expect(text).toContain(
      "Директор [Иван Петров|Генеральный директор] role=D influence=L action=U attitude=++ counterpart=да gender=m x=120 y=40",
    );
    expect(text).toContain("x=640.5 y=980 pin=0");
    const again = parseMermaid(text);
    expect(again.ok, again.errors.map((e) => e.message).join("; ")).toBe(true);
    expect(again.doc!.positions).toEqual({
      "Директор": { x: 120, y: 40 },
      "Совет": { x: 640.5, y: 980, pinned: false },
    });
  });


  it("сцена с якорем связи пишет координаты всех карточек с холста", () => {
    const doc = parseMermaid(SAMPLE).doc!;
    const routed = {
      ...doc,
      relations: doc.relations.map((relation, index) =>
        index === 0 ? { ...relation, fromSide: "bottom" as const, fromAlong: 40 } : relation,
      ),
    };
    expect(needsSceneCoordinates(routed)).toBe(true);
    expect(needsSceneCoordinates(doc)).toBe(false);
    const cards = [
      { id: "Директор", x: 80, y: 10, pinned: true },
      { id: "Финансы", x: 80, y: 220, pinned: false },
      { id: "Совет", x: 320, y: 10, pinned: false },
    ];
    const text = exportSceneMermaid(routed, cards);
    expect(text).toContain("Директор [Иван Петров|Генеральный директор]");
    expect(text).toMatch(/Директор \[.*\][^\n]* x=80 y=10(?! pin=0)/);
    expect(text).toContain("x=80 y=220 pin=0");
    expect(text).toContain("x=320 y=10 pin=0");
    expect(text).toContain("fromSide=bottom fromAlong=40");
    const again = parseMermaid(text);
    expect(again.ok, again.errors.map((e) => e.message).join("; ")).toBe(true);
    expect(again.doc!.positions["Директор"]).toMatchObject({ x: 80, y: 10 });
    expect(again.doc!.positions["Финансы"]).toEqual({ x: 80, y: 220, pinned: false });
    const layout = computeLayout(again.doc!);
    expect(layout.cards.find((card) => card.id === "Директор")).toMatchObject({ x: 80, y: 10 });
    expect(layout.cards.find((card) => card.id === "Финансы")).toMatchObject({ x: 80, y: 220 });
    expect(layout.cards.find((card) => card.id === "Совет")).toMatchObject({ x: 320, y: 10 });
  });

  it("по умолчанию координаты не пишет — файл совместим со старыми движками", () => {
    const doc = parseMermaid(SAMPLE).doc!;
    const withPos = { ...doc, positions: { "Директор": { x: 120, y: 40 } } };
    expect(exportMermaid(withPos)).not.toMatch(/\bx=/);
    expect(exportMermaid(doc)).not.toMatch(/\bx=/);
  });

  it("пишет line и via только когда они заданы", () => {
    const doc = parseMermaid(SAMPLE).doc!;
    expect(exportMermaid(doc)).not.toMatch(/\bline=|\bvia=/);

    const routed = {
      ...doc,
      relations: doc.relations.map((r) =>
        r.from === "Совет" && r.to === "Финансы"
          ? { ...r, line: "elbow" as const, via: [{ x: 120.456, y: 340 }, { x: 210, y: 340 }] }
          : r,
      ),
    };
    const text = exportMermaid(routed);
    expect(text).toContain("Совет -enemy-> Финансы line=elbow via=120.46,340;210,340");
    expect(text).toContain("Финансы -supporter-> Директор label=бюджет");
  });

  it("пишет и читает сдвинутую вручную подпись labelAt", () => {
    const doc = parseMermaid(SAMPLE).doc!;
    const moved = {
      ...doc,
      relations: doc.relations.map((r) =>
        r.label === "бюджет" ? { ...r, labelAt: { x: 180.5, y: -12 } } : r,
      ),
    };
    const text = exportMermaid(moved);
    expect(text).toContain("label=бюджет labelAt=180.5,-12");
    const again = parseMermaid(text);
    expect(again.ok, again.errors.map((e) => e.message).join("; ")).toBe(true);
    const rel = again.doc!.relations.find((r) => r.label === "бюджет")!;
    expect(rel.labelAt).toEqual({ x: 180.5, y: -12 });
    expect(exportMermaid(doc)).not.toMatch(/\blabelAt=/);
  });

  it("делает round-trip по line и via", () => {
    const doc = parseMermaid(SAMPLE).doc!;
    const routed = {
      ...doc,
      relations: doc.relations.map((r) =>
        r.from === "Совет" && r.to === "Финансы"
          ? { ...r, line: "curve" as const, via: [{ x: 120.5, y: -40 }, { x: 0, y: 0 }] }
          : r,
      ),
    };
    const again = parseMermaid(exportMermaid(routed));
    expect(again.ok, again.errors.map((e) => e.message).join("; ")).toBe(true);
    const rel = again.doc!.relations.find((r) => r.from === "Совет" && r.to === "Финансы")!;
    expect(rel.line).toBe("curve");
    expect(rel.via).toEqual([{ x: 120.5, y: -40 }, { x: 0, y: 0 }]);
    expect(again.doc!.people.map((p) => p.id)).toEqual(doc.people.map((p) => p.id));
  });

  it("разбирает line и via вместе с подписью связи", () => {
    const res = parseMermaid(
      `powermap\nДиректор [Иван]\nФинансы [Ольга]\nДиректор -enemy-> Финансы label="бюджет и сроки" line=elbow via=10,20;30,40\n`,
    );
    expect(res.ok, res.errors.map((e) => e.message).join("; ")).toBe(true);
    const rel = res.doc!.relations[0]!;
    expect(rel.label).toBe("бюджет и сроки");
    expect(rel.line).toBe("elbow");
    expect(rel.via).toEqual([{ x: 10, y: 20 }, { x: 30, y: 40 }]);
  });

  it("подчинение с якорями не становится карточкой", () => {
    const res = parseMermaid(`powermap
title Карта влияния
company Север
legend off
team front "Front Office" fill=#f6f8fa stroke=#0969da
team back "Back Office" fill=#fef6e7 stroke=#bf8700
link supporter color=#1a7f37 style=solid label=сторонник width=1.4
link blocker color=#cf222e style=dash label=блокер width=1.4
ceo [Иван Петров|Генеральный директор] role=D influence=L action=U attitude=++ gender=m team=front
cfo [Ольга Орлова|Финансовый директор] role=A influence=M action=S attitude=+ gender=f team=front
ops [Пётр Сидоров|Операционный директор] role=D influence=M action=S attitude=0 gender=m team=back
dev [Мария Ким|Руководитель разработки] role=U influence=S action=M attitude=+ gender=f team=back
hr [Анна Белова|HR-директор] role=A influence=S action=U attitude=0 gender=f team=back
ceo -> cfo
ceo -> ops fromSide=bottom toSide=left fromAlong=42 toAlong=269.58
ceo -> hr
ops -> dev
cfo -supporter-> ceo label=бюджет labelAt=-94,166
dev -blocker-> ops label=релиз labelAt=213,386
hr -supporter-> ceo label=найм fromSide=top toSide=right fromAlong=360.29 toAlong=93.71 labelAt=205,91
`);
    expect(res.ok, res.errors.map((e) => e.message).join("; ")).toBe(true);
    const doc = res.doc!;
    expect(doc.people.map((p) => p.id)).toEqual(["ceo", "cfo", "ops", "dev", "hr"]);
    const ops = doc.relations.find((r) => r.from === "ceo" && r.to === "ops" && r.kind === "reports")!;
    expect(ops.fromSide).toBe("bottom");
    expect(ops.toSide).toBe("left");
    expect(ops.fromAlong).toBe(42);
    expect(ops.toAlong).toBe(269.58);
    const hire = doc.relations.find((r) => r.label === "найм")!;
    expect(hire.linkType).toBe("supporter");
    expect(hire.fromSide).toBe("top");
    expect(hire.toSide).toBe("right");
    expect(hire.fromAlong).toBe(360.29);
    expect(hire.toAlong).toBe(93.71);
    expect(hire.labelAt).toEqual({ x: 205, y: 91 });
    const budget = doc.relations.find((r) => r.label === "бюджет")!;
    expect(budget.labelAt).toEqual({ x: -94, y: 166 });
    const release = doc.relations.find((r) => r.label === "релиз")!;
    expect(release.linkType).toBe("blocker");
    expect(release.labelAt).toEqual({ x: 213, y: 386 });
    const again = parseMermaid(exportMermaid(doc));
    expect(again.ok).toBe(true);
    expect(again.doc!.people.map((p) => p.id)).toEqual(doc.people.map((p) => p.id));
    const opsAgain = again.doc!.relations.find((r) => r.from === "ceo" && r.to === "ops")!;
    expect(opsAgain.fromSide).toBe("bottom");
    expect(opsAgain.fromAlong).toBe(42);
  });

  it("битый via не ломает разбор связи", () => {
    const res = parseMermaid(
      "powermap\nДиректор [Иван]\nФинансы [Ольга]\nДиректор -enemy-> Финансы via=abc,10;5,5\n",
    );
    expect(res.ok, res.errors.map((e) => e.message).join("; ")).toBe(true);
    expect(res.doc!.relations[0]!.via).toEqual([{ x: 5, y: 5 }]);
  });
});
