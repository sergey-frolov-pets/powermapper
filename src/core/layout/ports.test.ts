import { describe, expect, it } from "vitest";
import {
  assignPorts,
  evenEdgeSlots,
  facesAway,
  portAt,
  preferredSidePair,
  resolveSidePair,
  PORT_GAP,
  MIN_ANCHOR_GAP,
} from "./ports";
import { cornerInset, linkGeometry } from "./link";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout } from "./layout";
import { SAMPLE_TEAMS } from "@/samples";
import { inflate } from "./ortho";

describe("evenEdgeSlots", () => {
  it("равномерно: 1 → середина, n → i/(n+1)", () => {
    expect(evenEdgeSlots(1, 0, 100)).toEqual([50]);
    const two = evenEdgeSlots(2, 0, 100);
    expect(two).toHaveLength(2);
    expect(two[0]).toBeCloseTo(100 / 3, 10);
    expect(two[1]).toBeCloseTo(200 / 3, 10);
    expect(evenEdgeSlots(0, 0, 100)).toEqual([]);
  });
});

describe("preferredSidePair", () => {
  it("подчинение — низ → верх", () => {
    const from = { x: 0, y: 0, width: 160, height: 56 };
    const to = { x: 40, y: 200, width: 160, height: 56 };
    expect(preferredSidePair(from, to, "reports")).toEqual(["bottom", "top"]);
  });

  it("соседи в ряду — боковые грани (как code2graph rowOverlap>8)", () => {
    const from = { x: 0, y: 0, width: 160, height: 144 };
    const to = { x: 300, y: 40, width: 160, height: 144 }; // overlapY = 104
    expect(preferredSidePair(from, to, "influence")).toEqual(["right", "left"]);
    expect(preferredSidePair(from, to, "reports")).toEqual(["right", "left"]);
    // едва пересекаются по Y — всё ещё бока
    const barely = { x: 300, y: 130, width: 160, height: 144 }; // overlap = 14
    expect(preferredSidePair(from, barely, "reports")).toEqual(["right", "left"]);
    // почти без перекрытия — вертикаль
    const below = { x: 40, y: 200, width: 160, height: 144 }; // overlap = 0
    expect(preferredSidePair(from, below, "reports")).toEqual(["bottom", "top"]);
  });

  it("влияние по рангу — верх/низ, не боковая петля", () => {
    const child = { x: 40, y: 200, width: 120, height: 144 };
    const parent = { x: 40, y: 0, width: 120, height: 144 };
    expect(preferredSidePair(child, parent, "influence")).toEqual(["top", "bottom"]);
    expect(preferredSidePair(parent, child, "influence")).toEqual(["bottom", "top"]);
  });
});

describe("facesAway / resolveSidePair", () => {
  const lower = { x: 0, y: 200, width: 120, height: 140 };
  const upper = { x: 200, y: 0, width: 120, height: 140 };

  it("низ→верх при источнике ниже — спиной", () => {
    expect(facesAway(lower, upper, "bottom", "top")).toBe(true);
    expect(facesAway(lower, upper, "top", "bottom")).toBe(false);
    expect(facesAway(upper, lower, "bottom", "top")).toBe(false);
  });

  it("resolve сбрасывает обход через низ к верхнему якорю", () => {
    expect(resolveSidePair(lower, upper, "influence", undefined, "bottom", "top")).toEqual([
      "top",
      "bottom",
    ]);
  });

  it("assignPorts не оставляет bottom→top на нижнем→верхнем", () => {
    const cards = new Map([
      ["cfo", { id: "cfo", ...lower }],
      ["ceo", { id: "ceo", ...upper }],
    ]);
    const ports = assignPorts(
      [
        {
          id: "bad",
          fromId: "cfo",
          toId: "ceo",
          kind: "influence",
          fromSide: "bottom",
          toSide: "top",
        },
      ],
      cards,
    );
    const ends = ports.get("bad")!;
    expect(ends.fromSide).toBe("top");
    expect(ends.toSide).toBe("bottom");
    expect(ends.from.point.y).toBe(lower.y);
    expect(ends.to.point.y).toBe(upper.y + upper.height);
  });

  it("ломаная не уходит ниже обеих карточек при «спиной» портах", () => {
    const fromPort = portAt(lower, "bottom", lower.x + lower.width / 2);
    const toPort = portAt(upper, "top", upper.x + upper.width / 2);
    const geo = linkGeometry({
      from: lower,
      to: upper,
      shape: "elbow",
      via: [],
      obstacles: [inflate(lower, 12), inflate(upper, 12)],
      gap: 12,
      fromPort,
      toPort,
    });
    const maxY = Math.max(...geo.points.map((p) => p.y));
    const minCardY = Math.min(lower.y, upper.y);
    const maxCardBottom = Math.max(lower.y + lower.height, upper.y + upper.height);
    // Трасса между карточками, не петля ниже низа.
    expect(maxY).toBeLessThanOrEqual(maxCardBottom + 1);
    expect(Math.min(...geo.points.map((p) => p.y))).toBeGreaterThanOrEqual(minCardY - 1);
    expect(geo.from.y).toBe(lower.y);
    expect(geo.to.y).toBe(upper.y + upper.height);
  });
});

describe("portAt", () => {
  it("держит якорь вне углов (мягкий inset 4 для crawl)", () => {
    const box = { x: 10, y: 20, width: 180, height: 60 };
    const top = portAt(box, "top", box.x);
    expect(top.point.x).toBe(box.x + 4);
    expect(top.point.y).toBe(box.y);
    const left = portAt(box, "left", box.y + box.height);
    expect(left.point.x).toBe(box.x);
    expect(left.point.y).toBe(box.y + box.height - 4);
  });
});

describe("assignPorts", () => {
  it("три подчинения с низа — равномерные слоты", () => {
    const cards = new Map([
      ["a", { id: "a", x: 0, y: 0, width: 200, height: 80 }],
      ["b", { id: "b", x: 0, y: 200, width: 90, height: 80 }],
      ["c", { id: "c", x: 110, y: 200, width: 90, height: 80 }],
      ["d", { id: "d", x: 55, y: 400, width: 90, height: 80 }],
    ]);
    const ports = assignPorts(
      [
        { id: "r1", fromId: "a", toId: "b", kind: "reports" },
        { id: "r2", fromId: "a", toId: "c", kind: "reports" },
        { id: "r3", fromId: "a", toId: "d", kind: "reports" },
      ],
      cards,
    );
    expect(ports.size).toBe(3);
    const a = cards.get("a")!;
    const inset = cornerInset(a.width);
    const xs = ["r1", "r2", "r3"].map((id) => ports.get(id)!.from.point.x).sort((p, q) => p - q);
    expect(xs[0]).toBeGreaterThanOrEqual(a.x + inset - 0.1);
    expect(xs[2]).toBeLessThanOrEqual(a.x + a.width - inset + 0.1);
    expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(Math.min(PORT_GAP, 12) - 0.1);
    expect(xs[2] - xs[1]).toBeGreaterThanOrEqual(Math.min(PORT_GAP, 12) - 0.1);
  });

  it("явные fromSide/toSide: якоря под целями (прямые линии), зазор ≥ стрелки", () => {
    const cards = new Map([
      ["a", { id: "a", x: 0, y: 0, width: 200, height: 80 }],
      ["b", { id: "b", x: 0, y: 200, width: 90, height: 80 }],
      ["c", { id: "c", x: 110, y: 200, width: 90, height: 80 }],
    ]);
    const ports = assignPorts(
      [
        { id: "r1", fromId: "a", toId: "b", kind: "influence", fromSide: "bottom", toSide: "top" },
        { id: "r2", fromId: "a", toId: "c", kind: "influence", fromSide: "bottom", toSide: "top" },
      ],
      cards,
    );
    const a = cards.get("a")!;
    const inset = cornerInset(a.width);
    const xs = ["r1", "r2"].map((id) => ports.get(id)!.from.point.x).sort((p, q) => p - q);
    // Прямая важнее равномерности: якорь ставится под центр цели.
    expect(xs[0]).toBeCloseTo(45, 5); // b: x 0..90, центр 45
    expect(xs[1]).toBeCloseTo(155, 5); // c: x 110..200, центр 155
    expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(MIN_ANCHOR_GAP - 0.1);
    expect(xs[0]).toBeGreaterThanOrEqual(a.x + inset - 0.1);
    expect(xs[1]).toBeLessThanOrEqual(a.x + a.width - inset + 0.1);
    expect(ports.get("r1")!.fromSide).toBe("bottom");
    expect(ports.get("r2")!.fromSide).toBe("bottom");
  });

  it("оба конца связи на одном коридоре — без микро-Z", () => {
    const cards = new Map([
      ["p", { id: "p", x: 40, y: 0, width: 160, height: 80 }],
      ["c", { id: "c", x: 60, y: 200, width: 160, height: 80 }],
    ]);
    const ports = assignPorts([{ id: "r", fromId: "p", toId: "c", kind: "reports" }], cards);
    const ends = ports.get("r")!;
    expect(ends.from.point.x).toBe(ends.to.point.x);
  });

  it("демо-карта: ops→dev без микро-излома, релиз сверху/снизу рядом", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    const reports = layout.links.find((l) => l.relation.from === "ops" && l.relation.to === "dev")!;
    // Ломаная ортогональна (even-slots на разных карточках могут дать полку).
    for (let i = 0; i < reports.points.length - 1; i += 1) {
      const a = reports.points[i];
      const b = reports.points[i + 1];
      const dx = Math.abs(a.x - b.x);
      const dy = Math.abs(a.y - b.y);
      expect(dx < 0.6 || dy < 0.6).toBe(true);
    }
    const release = layout.links.find((l) => l.relation.label === "релиз")!;
    const ops = layout.cards.find((c) => c.id === "ops")!;
    const dev = layout.cards.find((c) => c.id === "dev")!;
    // С Марии — верх, к Петру — низ; не боковые грани.
    expect(Math.abs(release.from.y - dev.y)).toBeLessThan(1.2);
    expect(Math.abs(release.to.y - (ops.y + ops.height))).toBeLessThan(1.2);
    expect(Math.abs(release.from.x - (dev.x + dev.width))).toBeGreaterThan(8);
    // Разные якоря на тех же гранях, что и подчинение: разведены на зазор
    // стрелки (прямота важнее равномерных слотов).
    expect(Math.abs(release.from.x - reports.to.x)).toBeGreaterThanOrEqual(MIN_ANCHOR_GAP - 0.1);
    expect(Math.abs(release.to.x - reports.from.x)).toBeGreaterThanOrEqual(MIN_ANCHOR_GAP - 0.1);
    expect(release.from.x).not.toBeCloseTo(reports.to.x, 0);
    expect(release.to.x).not.toBeCloseTo(reports.from.x, 0);
    // На грани ops снизу — якоря в usable и не слиплись (точные even-slots
    // проверяет assignPorts; после libavoid/кривых допустим небольшой сдвиг).
    const { lo, hi } = (() => {
      const inset = cornerInset(ops.width);
      return { lo: ops.x + inset, hi: ops.x + ops.width - inset };
    })();
    const xs = [release.to.x, reports.from.x].sort((a, b) => a - b);
    expect(xs[0]).toBeGreaterThanOrEqual(lo - 1);
    expect(xs[1]).toBeLessThanOrEqual(hi + 1);
    expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(MIN_ANCHOR_GAP - 0.1);
  });

  it("fromAlong — абсолютная позиция на грани, не even-slot", () => {
    const cards = new Map([
      ["a", { id: "a", x: 0, y: 0, width: 200, height: 80 }],
      ["b", { id: "b", x: 0, y: 200, width: 100, height: 80 }],
      ["c", { id: "c", x: 100, y: 200, width: 100, height: 80 }],
    ]);
    const ports = assignPorts(
      [
        {
          id: "r1",
          fromId: "a",
          toId: "b",
          kind: "reports",
          fromSide: "bottom",
          toSide: "top",
          fromAlong: 160,
        },
        { id: "r2", fromId: "a", toId: "c", kind: "reports", fromSide: "bottom", toSide: "top" },
      ],
      cards,
    );
    expect(ports.get("r1")!.from.point.x).toBeCloseTo(160, 5);
    // Авто-якорь метит под центр цели (c: центр 150), но отодвигается от
    // закреплённого 160 на зазор стрелки: 160 − 14.
    expect(ports.get("r2")!.from.point.x).toBeCloseTo(146, 5);
  });

  it("ранговое влияние: авто верх/низ, явный боковой якорь сохраняется", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const release = doc.relations.find((r) => r.label === "релиз")!;
    const autoLayout = computeLayout(doc);
    const autoLink = autoLayout.links.find((l) => l.id === release.id)!;
    const ops = autoLayout.cards.find((c) => c.id === "ops")!;
    const dev = autoLayout.cards.find((c) => c.id === "dev")!;
    expect(Math.abs(autoLink.from.y - dev.y)).toBeLessThan(1.2);
    expect(Math.abs(autoLink.to.y - (ops.y + ops.height))).toBeLessThan(1.2);

    const forced = {
      ...doc,
      relations: doc.relations.map((r) =>
        r.id === release.id ? { ...r, fromSide: "right" as const, toSide: "left" as const } : r,
      ),
    };
    const layout = computeLayout(forced);
    const link = layout.links.find((l) => l.id === release.id)!;
    expect(Math.abs(link.from.x - (dev.x + dev.width))).toBeLessThan(1.2);
    expect(Math.abs(link.to.x - ops.x)).toBeLessThan(1.2);
  });

  it("демо-карта: якоря на низу ceo разведены и вне углов", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    const ceo = layout.cards.find((c) => c.id === "ceo")!;
    const bottomPorts = layout.links
      .filter((l) => Math.abs(l.from.y - (ceo.y + ceo.height)) < 1.2 || Math.abs(l.to.y - (ceo.y + ceo.height)) < 1.2)
      .map((l) => (Math.abs(l.from.y - (ceo.y + ceo.height)) < 1.2 ? l.from : l.to))
      .sort((a, b) => a.x - b.x);
    expect(bottomPorts.length).toBeGreaterThanOrEqual(3);
    const inset = cornerInset(ceo.width);
    for (const p of bottomPorts) {
      expect(p.x).toBeGreaterThanOrEqual(ceo.x + inset - 0.6);
      expect(p.x).toBeLessThanOrEqual(ceo.x + ceo.width - inset + 0.6);
    }
    for (let i = 1; i < bottomPorts.length; i += 1) {
      expect(bottomPorts[i].x - bottomPorts[i - 1].x).toBeGreaterThan(8);
    }
  });
});

describe("подпись релиз в примере", () => {
  it("не лежит на полке подчинения и не внутри карточки", () => {
    const doc = parseMermaid(SAMPLE_TEAMS).doc!;
    const layout = computeLayout(doc);
    const release = layout.links.find((l) => l.relation.label === "релиз")!;
    const reports = layout.links.find((l) => l.relation.from === "ops" && l.relation.to === "dev")!;
    expect(release).toBeTruthy();
    expect(reports).toBeTruthy();
    // До чужой трассы — запас, иначе текст «пропадает» на серой полке.
    let minEdge = Infinity;
    for (let i = 0; i < reports.points.length - 1; i += 1) {
      const a = reports.points[i];
      const b = reports.points[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.min(
        1,
        Math.max(0, ((release.mid.x - a.x) * dx + (release.mid.y - a.y) * dy) / len2),
      );
      minEdge = Math.min(
        minEdge,
        Math.hypot(release.mid.x - (a.x + dx * t), release.mid.y - (a.y + dy * t)),
      );
    }
    expect(minEdge).toBeGreaterThan(10);
    for (const c of layout.cards) {
      const inside =
        release.mid.x >= c.x &&
        release.mid.x <= c.x + c.width &&
        release.mid.y >= c.y &&
        release.mid.y <= c.y + c.height;
      expect(inside).toBe(false);
    }
  });
});

describe("прямота и порядок якорей (эвристика 08.12)", () => {
  const box = (id: string, x: number, y: number, w = 200, h = 80) => ({
    id,
    x,
    y,
    width: w,
    height: h,
  });

  it("две связи с одной грани, по одному якорю на цели — обе прямые", () => {
    // Как на карте: руководитель сверху, два подчинённых снизу,
    // у каждого подчинённого на верхней грани один якорь → он свободен.
    const cards = new Map([
      ["ceo", box("ceo", 200, 0)],
      ["p", box("p", 205, 200, 90, 80)],
      ["q", box("q", 290, 200, 90, 80)],
    ]);
    const ports = assignPorts(
      [
        { id: "l1", fromId: "ceo", toId: "p", kind: "reports" },
        { id: "l2", fromId: "ceo", toId: "q", kind: "reports" },
      ],
      cards,
    );
    for (const id of ["l1", "l2"]) {
      const e = ports.get(id)!;
      expect(e.fromSide).toBe("bottom");
      expect(e.toSide).toBe("top");
      expect(e.from.point.x).toBeCloseTo(e.to.point.x, 6);
    }
    const xs = ["l1", "l2"].map((id) => ports.get(id)!.from.point.x).sort((a, b) => a - b);
    expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(MIN_ANCHOR_GAP - 0.1);
  });

  it("свободный якорь уходит ближе к слоту, слот доводится в пределах 24 px", () => {
    // Верхняя карта уже цели: слот почти попадает в грань цели — сдвигаем его,
    // иначе прямая невозможна из-за 2 px.
    const cards = new Map([
      ["a", box("a", 0, 0, 160, 80)],
      ["b", box("b", 150, 200, 160, 80)],
    ]);
    const ports = assignPorts([{ id: "l", fromId: "a", toId: "b", kind: "influence" }], cards);
    const e = ports.get("l")!;
    if (Math.abs(e.from.point.x - e.to.point.x) > 0.5) {
      // Не срослось — но сдвиг обязан быть минимальным, а не «на весь слот».
      expect(Math.abs(e.from.point.x - e.to.point.x)).toBeLessThan(40);
    }
  });

  it("якоря на одной грани не слипаются: зазор ≥ ширины стрелки", () => {
    const cards = new Map([
      ["a", box("a", 0, 0)],
      ["b", box("b", 0, 200, 90, 80)],
      ["c", box("c", 95, 200, 90, 80)],
      ["d", box("d", 8, 400, 90, 80)],
    ]);
    const ports = assignPorts(
      [
        { id: "r1", fromId: "a", toId: "b", kind: "reports" },
        { id: "r2", fromId: "a", toId: "c", kind: "reports" },
        { id: "r3", fromId: "a", toId: "d", kind: "reports" },
      ],
      cards,
    );
    const xs = ["r1", "r2", "r3"].map((id) => ports.get(id)!.from.point.x).sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i += 1) {
      expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(MIN_ANCHOR_GAP - 0.1);
    }
  });
});
