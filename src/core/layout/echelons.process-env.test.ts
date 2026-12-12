import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fixLinkOverlaps } from "./echelons";

// Регресс: в доводке разноса остался дебаг-выключатель process.env.LANE_OFF —
// в браузере process не определён, ReferenceError ронял страницу (белый экран)
// при драге связи. Проверяем, что доводка вызывается и работает без process.
describe("fixResidualOverlaps regression", () => {
  it("не обращается к process.env (браузер без process)", () => {
    const src = readFileSync(__filename.replace(/[^/]+$/, "") + "echelons.ts", "utf8");
    expect(src).not.toMatch(/process\.env/);
  });

  it("раскладка не читает process.env — иначе белый холст и экспорт 800×600", () => {
    const src = readFileSync(__filename.replace(/[^/]+$/, "") + "layout.ts", "utf8");
    expect(src).not.toMatch(/process\.env/);
  });

  it("разносит полки на одной оси без process", () => {
    const paths = fixLinkOverlaps(
      [
        { id: "a", fromNode: "f", toNode: "t", points: [{ x: 0, y: 100 }, { x: 400, y: 100 }] },
        { id: "b", fromNode: "f2", toNode: "t2", points: [{ x: 0, y: 100 }, { x: 400, y: 100 }] },
      ],
      [],
    );
    expect(paths.size).toBe(2);
  });
});
