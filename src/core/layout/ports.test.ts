import { describe, expect, it } from "vitest";
import { assignPorts, portAt, preferredSidePair, PORT_GAP } from "./ports";
import { cornerInset } from "./link";

describe("preferredSidePair", () => {
  it("подчинение — низ → верх", () => {
    const from = { x: 0, y: 0, width: 160, height: 56 };
    const to = { x: 40, y: 200, width: 160, height: 56 };
    expect(preferredSidePair(from, to, "reports")).toEqual(["bottom", "top"]);
  });

  it("соседи в ряду — боковые грани", () => {
    const from = { x: 0, y: 0, width: 160, height: 56 };
    const to = { x: 300, y: 4, width: 160, height: 56 };
    expect(preferredSidePair(from, to, "influence")).toEqual(["right", "left"]);
  });
});

describe("portAt", () => {
  it("жёстко держит якорь вне углов", () => {
    const box = { x: 10, y: 20, width: 180, height: 60 };
    const insetX = cornerInset(box.width);
    const insetY = cornerInset(box.height);
    const top = portAt(box, "top", box.x); // пытаемся в угол
    expect(top.point.x).toBe(box.x + insetX);
    expect(top.point.y).toBe(box.y);
    const left = portAt(box, "left", box.y + box.height);
    expect(left.point.x).toBe(box.x);
    expect(left.point.y).toBe(box.y + box.height - insetY);
  });
});

describe("assignPorts", () => {
  it("разносит несколько якорей на одной кромке и не садит на углы", () => {
    const cards = new Map([
      ["a", { id: "a", x: 0, y: 0, width: 220, height: 56 }],
      ["b", { id: "b", x: 20, y: 180, width: 100, height: 56 }],
      ["c", { id: "c", x: 120, y: 180, width: 100, height: 56 }],
      ["d", { id: "d", x: 220, y: 180, width: 100, height: 56 }],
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
    for (const id of ["r1", "r2", "r3"]) {
      const end = ports.get(id)!;
      expect(end.fromSide).toBe("bottom");
      expect(end.toSide).toBe("top");
      expect(end.from.point.y).toBe(a.y + a.height);
    }
  });

  it("при перекрытии по X выравнивает порты — без S-дрожи", () => {
    const cards = new Map([
      ["p", { id: "p", x: 40, y: 0, width: 160, height: 80 }],
      ["c", { id: "c", x: 60, y: 200, width: 160, height: 80 }],
    ]);
    const ports = assignPorts([{ id: "r", fromId: "p", toId: "c", kind: "reports" }], cards);
    const ends = ports.get("r")!;
    expect(ends.from.point.x).toBe(ends.to.point.x);
    expect(ends.from.point.x).toBeGreaterThan(40 + cornerInset(160) - 0.1);
    expect(ends.from.point.x).toBeLessThan(40 + 160 - cornerInset(160) + 0.1);
  });
});
