import { describe, expect, it } from "vitest";
import {
  allowedSidesForStraight,
  inVisibilitySector,
  nearestSide,
  projectToPerimeter,
  startEdgeDrag,
  stepEdgeDrag,
} from "./edge-drag";
import { evenEdgeSlots, portAt } from "./ports";

describe("evenEdgeSlots", () => {
  it("1 связь — середина грани", () => {
    expect(evenEdgeSlots(1, 0, 100)).toEqual([50]);
  });

  it("2 связи — концы центральной трети", () => {
    expect(evenEdgeSlots(2, 0, 90)).toEqual([30, 60]);
  });

  it("3 связи — четверти", () => {
    expect(evenEdgeSlots(3, 10, 50)).toEqual([20, 30, 40]);
  });
});

describe("сектор видимости прямой", () => {
  const box = { x: 0, y: 0, width: 100, height: 80 };

  it("точка справа от правой грани — в секторе", () => {
    expect(inVisibilitySector(box, "right", { x: 160, y: 40 })).toBe(true);
  });

  it("точка слева от правой грани — вне сектора", () => {
    expect(inVisibilitySector(box, "right", { x: -20, y: 40 })).toBe(false);
  });

  it("allowedSidesForStraight не отдаёт тыл", () => {
    const peer = { x: 200, y: 0, width: 100, height: 80 };
    const allowed = allowedSidesForStraight(box, peer, "left");
    expect(allowed).toContain("right");
    expect(allowed).not.toContain("left");
  });
});

describe("edge-drag: якорь до via", () => {
  const from = { id: "a", x: 0, y: 0, width: 120, height: 80 };
  const to = { id: "b", x: 300, y: 0, width: 120, height: 80 };

  it("forceEnd — якорь, не mid-grab", () => {
    const model = startEdgeDrag({
      pointer: { x: 150, y: 40 },
      from: { x: 0, y: 40 },
      to: { x: 300, y: 40 },
      via: [],
      fromSide: "right",
      toSide: "left",
      straight: false,
      forceEnd: "to",
    });
    expect(model.phase).toBe("anchor");
    expect(model.end).toBe("to");
    expect(model.via).toEqual([]);
  });

  it("старт без via — фаза anchor", () => {
    const model = startEdgeDrag({
      pointer: { x: 60, y: 40 },
      from: { x: 120, y: 40 },
      to: { x: 300, y: 40 },
      via: [],
      fromSide: "right",
      toSide: "left",
      straight: false,
    });
    expect(model.phase).toBe("anchor");
    expect(model.end).toBe("from");
    expect(model.via).toEqual([]);
  });

  it("существующий via — сразу фаза via", () => {
    const model = startEdgeDrag({
      pointer: { x: 200, y: 100 },
      from: { x: 120, y: 40 },
      to: { x: 300, y: 40 },
      via: [{ x: 200, y: 80 }],
      fromSide: "right",
      toSide: "left",
      straight: false,
      existingViaIndex: 0,
    });
    expect(model.phase).toBe("via");
    expect(model.viaIndex).toBe(0);
  });

  it("в фазе anchor меняет грань, via не вставляет рядом с карточкой", () => {
    const start = startEdgeDrag({
      pointer: { x: 60, y: 40 },
      from: { x: 120, y: 40 },
      to: { x: 300, y: 40 },
      via: [],
      fromSide: "right",
      toSide: "left",
      straight: false,
    });
    const next = stepEdgeDrag(start, { from, to }, { x: 60, y: -10 });
    expect(next.phase).toBe("anchor");
    expect(next.fromSide).toBe("top");
    expect(next.via).toEqual([]);
  });

  it("хват середины — сразу via", () => {
    const model = startEdgeDrag({
      pointer: { x: 210, y: 40 },
      from: { x: 120, y: 40 },
      to: { x: 300, y: 40 },
      via: [],
      fromSide: "right",
      toSide: "left",
      straight: false,
    });
    expect(model.phase).toBe("via");
    expect(model.via).toEqual([{ x: 210, y: 40 }]);
  });

  it("хват ближе к концу (~40px) — якорь по грани, не mid-grab", () => {
    const model = startEdgeDrag({
      pointer: { x: 160, y: 40 },
      from: { x: 120, y: 40 },
      to: { x: 300, y: 40 },
      via: [],
      fromSide: "right",
      toSide: "left",
      straight: false,
    });
    expect(model.phase).toBe("anchor");
    expect(model.end).toBe("from");
  });

  it("короткий релиз: mid-grab и увод влево дают via", () => {
    const tall = { id: "ops", x: 144, y: 208, width: 137, height: 144 };
    const low = { id: "dev", x: 135, y: 416, width: 148, height: 144 };
    const fromPt = { x: 190, y: 416 };
    const toPt = { x: 194, y: 352 };
    const mid = { x: 192, y: 384 };
    const start = startEdgeDrag({
      pointer: mid,
      from: fromPt,
      to: toPt,
      via: [],
      fromSide: "top",
      toSide: "bottom",
      straight: false,
    });
    expect(start.phase).toBe("via");
    const left = stepEdgeDrag(start, { from: low, to: tall }, { x: mid.x - 40, y: mid.y });
    expect(left.phase).toBe("via");
    expect(left.via[0].x).toBeLessThan(mid.x);
  });

  it("увод от хорды вставляет via — кривая выгибается вслед", () => {
    // Старт у конца (якорь), затем поперечный увод на теле связи.
    const start = startEdgeDrag({
      pointer: { x: 125, y: 40 },
      from: { x: 120, y: 40 },
      to: { x: 300, y: 40 },
      via: [],
      fromSide: "right",
      toSide: "left",
      straight: false,
    });
    expect(start.phase).toBe("anchor");
    const next = stepEdgeDrag(start, { from, to }, { x: 210, y: 160 });
    expect(next.phase).toBe("via");
    expect(next.via).toEqual([{ x: 210, y: 160 }]);
  });

  it("via перетягивается на обратную сторону хорды", () => {
    const start = startEdgeDrag({
      pointer: { x: 210, y: 40 },
      from: { x: 120, y: 40 },
      to: { x: 300, y: 40 },
      via: [],
      fromSide: "right",
      toSide: "left",
      straight: false,
    });
    const down = stepEdgeDrag(start, { from, to }, { x: 210, y: 160 });
    expect(down.via[0].y).toBe(160);
    const up = stepEdgeDrag(down, { from, to }, { x: 210, y: -40 });
    expect(up.phase).toBe("via");
    expect(up.via).toEqual([{ x: 210, y: -40 }]);
  });

  it("существующий via двигается в фазе via", () => {
    const start = startEdgeDrag({
      pointer: { x: 200, y: 100 },
      from: { x: 120, y: 40 },
      to: { x: 300, y: 40 },
      via: [{ x: 200, y: 80 }],
      fromSide: "right",
      toSide: "left",
      straight: false,
      existingViaIndex: 0,
    });
    const next = stepEdgeDrag(start, { from, to }, { x: 210, y: 160 });
    expect(next.phase).toBe("via");
    expect(next.via).toEqual([{ x: 210, y: 160 }]);
  });

  it("прямая не добавляет via и не меняет грань вне сектора", () => {
    const start = startEdgeDrag({
      pointer: { x: 60, y: 40 },
      from: { x: 120, y: 40 },
      to: { x: 300, y: 40 },
      via: [],
      fromSide: "right",
      toSide: "left",
      straight: true,
    });
    const next = stepEdgeDrag(start, { from, to }, { x: 60, y: -40 });
    expect(next.phase).toBe("anchor");
    expect(next.via).toEqual([]);
    // Ближайшая «верх», но peer справа — сектор правой грани; остаёмся на right.
    expect(next.fromSide).toBe("right");
  });

  it("nearestSide — конусы от центра (обход без прыжка низ→верх)", () => {
    expect(nearestSide(from, { x: 60, y: -5 })).toBe("top");
    expect(nearestSide(from, { x: 130, y: 40 })).toBe("right");
    expect(nearestSide(from, { x: 60, y: 100 })).toBe("bottom");
    // Через середину карточки вверх — сначала бок, не сразу top.
    expect(nearestSide(from, { x: 60, y: 90 }, "bottom")).toBe("bottom");
    expect(nearestSide(from, { x: 140, y: 40 }, "bottom")).toBe("right");
    // Ещё на правом конусе (не у верха).
    expect(nearestSide(from, { x: 160, y: 20 }, "right")).toBe("right");
    expect(nearestSide(from, { x: 60, y: -20 }, "right")).toBe("top");
  });

  it("драг с низа на бок не прыгает на верх", () => {
    const tall = { id: "a", x: 0, y: 0, width: 120, height: 144 };
    const peer = { id: "b", x: 0, y: 200, width: 120, height: 80 };
    const start = startEdgeDrag({
      pointer: { x: 60, y: 144 },
      from: { x: 60, y: 144 },
      to: { x: 60, y: 200 },
      via: [],
      fromSide: "bottom",
      toSide: "top",
      straight: false,
    });
    const onRight = stepEdgeDrag(start, { from: tall, to: peer }, { x: 150, y: 72 });
    expect(onRight.fromSide).toBe("right");
    expect(onRight.fromAlong).toBeDefined();
  });

  it("драг одного конца не двигает якорь на другой карточке", () => {
    const start = startEdgeDrag({
      pointer: { x: 120, y: 40 },
      from: { x: 120, y: 40 },
      to: { x: 200, y: 40 },
      via: [],
      fromSide: "right",
      toSide: "left",
      fromAlong: 40,
      toAlong: 40,
      straight: true,
      forceEnd: "from",
    });
    const next = stepEdgeDrag(start, { from, to }, { x: 60, y: -20 });
    expect(next.toSide).toBe("left");
    expect(next.toAlong).toBe(40);
    expect(next.fromSide).toBeDefined();
  });

  it("якорь едет непрерывно по грани и переходит на соседнюю", () => {
    const box = { id: "a", x: 0, y: 0, width: 120, height: 80 };
    const peer = { id: "b", x: 200, y: 0, width: 120, height: 80 };
    let model = startEdgeDrag({
      pointer: { x: 40, y: 80 },
      from: { x: 40, y: 80 },
      to: { x: 200, y: 40 },
      via: [],
      fromSide: "bottom",
      toSide: "left",
      straight: false,
    });
    // BL-208: along с maxStep 14 — ползем мелкими шагами, не одним прыжком.
    for (const x of [50, 60, 70, 80, 90]) {
      model = stepEdgeDrag(model, { from: box, to: peer }, { x, y: 95 });
    }
    expect(model.fromSide).toBe("bottom");
    expect(model.fromAlong).toBeCloseTo(90, 0);
    const corner = stepEdgeDrag(model, { from: box, to: peer }, { x: 140, y: 70 });
    expect(corner.fromSide).toBe("right");
    expect(corner.fromAlong).toBeGreaterThan(40);
  });

  it("projectToPerimeter обходит углы снаружи", () => {
    const box = { x: 0, y: 0, width: 100, height: 80 };
    expect(projectToPerimeter(box, { x: 50, y: 100 }).side).toBe("bottom");
    expect(projectToPerimeter(box, { x: 120, y: 40 }).side).toBe("right");
    expect(projectToPerimeter(box, { x: 120, y: -10 }).side).toBe("right");
    expect(projectToPerimeter(box, { x: 50, y: -10 }).side).toBe("top");
  });

  it("у угла гистерезис не щёлкает грань от микродрожания", () => {
    const box = { id: "a", x: 0, y: 0, width: 120, height: 80 };
    const peer = { id: "b", x: 200, y: 0, width: 120, height: 80 };
    const start = startEdgeDrag({
      pointer: { x: 110, y: 80 },
      from: { x: 110, y: 80 },
      to: { x: 200, y: 40 },
      via: [],
      fromSide: "bottom",
      toSide: "left",
      straight: false,
    });
    // Чуть за углом — остаёмся на низу, не прыгаем на right.
    const jitter = stepEdgeDrag(start, { from: box, to: peer }, { x: 122, y: 78 });
    expect(jitter.fromSide).toBe("bottom");
    // Явный уход вправо — переключаемся.
    const clear = stepEdgeDrag(jitter, { from: box, to: peer }, { x: 150, y: 40 });
    expect(clear.fromSide).toBe("right");
  });

  it("обход угла: порт не прыгает на ~19px", () => {
    const box = { id: "a", x: 0, y: 0, width: 120, height: 144 };
    const peer = { id: "b", x: 0, y: 200, width: 120, height: 80 };
    let model = startEdgeDrag({
      pointer: { x: 116, y: 144 },
      from: { x: 116, y: 144 },
      to: { x: 60, y: 200 },
      via: [],
      fromSide: "bottom",
      fromAlong: 116,
      toSide: "top",
      straight: false,
    });
    // Мелкие шаги вокруг угла.
    const steps = [
      { x: 118, y: 148 },
      { x: 122, y: 144 },
      { x: 128, y: 136 },
      { x: 132, y: 120 },
      { x: 136, y: 100 },
      { x: 140, y: 80 },
    ];
    let prev = portAt(box, model.fromSide, model.fromAlong ?? 116).point;
    let sawRight = false;
    for (const p of steps) {
      model = stepEdgeDrag(model, { from: box, to: peer }, p);
      const next = portAt(box, model.fromSide, model.fromAlong ?? 0).point;
      expect(Math.hypot(next.x - prev.x, next.y - prev.y)).toBeLessThanOrEqual(14);
      if (model.fromSide === "right") sawRight = true;
      prev = next;
    }
    expect(sawRight).toBe(true);
  });
});
