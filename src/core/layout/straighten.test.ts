import { describe, expect, it } from "vitest";
import { balanceDoglegs, straightenLinks, type StraightCard, type StraightRoute } from "./straighten";

/**
 * Регрессия 08.12: «середина пролёта» у многих связей — одна и та же точка,
 * и баланс клал все полки Z-ломаных на одну линию. На 120 карточках это дало
 * 1897 наложений. Полка не имеет права лечь на чужую линию.
 */

const card = (id: string, x: number, y: number): StraightCard => ({
  id,
  x,
  y,
  width: 120,
  height: 64,
});

const route = (
  id: string,
  points: { x: number; y: number }[],
  fromId: string,
  toId: string,
): StraightRoute => ({ id, kind: "reports", shape: "elbow", points, fromId, toId });

describe("balanceDoglegs", () => {
  it("не ставит полки разных связей на одну линию", () => {
    const cards = [card("a", 0, 0), card("b", 0, 400), card("c", 300, 0), card("d", 300, 400)];
    const routes = [
      route(
        "r1",
        [
          { x: 40, y: 64 },
          { x: 40, y: 200 },
          { x: 360, y: 200 },
          { x: 360, y: 400 },
        ],
        "a",
        "d",
      ),
      route(
        "r2",
        [
          { x: 80, y: 64 },
          { x: 80, y: 210 },
          { x: 340, y: 210 },
          { x: 340, y: 400 },
        ],
        "c",
        "b",
      ),
    ];
    balanceDoglegs(routes, cards);
    const shelf1 = routes[0].points[1].y;
    const shelf2 = routes[1].points[1].y;
    expect(Math.abs(shelf1 - shelf2)).toBeGreaterThanOrEqual(8);
  });

  it("балансирует, когда рядом чужих линий нет", () => {
    const cards = [card("a", 0, 0), card("b", 0, 400)];
    const routes = [
      route(
        "r1",
        [
          { x: 40, y: 64 },
          { x: 40, y: 90 },
          { x: 80, y: 90 },
          { x: 80, y: 400 },
        ],
        "a",
        "b",
      ),
    ];
    expect(balanceDoglegs(routes, cards)).toBe(1);
    expect(routes[0].points[1].y).toBe(232);
  });
});

describe("straightenLinks", () => {
  it("не выпрямляет связь по чужой параллельной линии", () => {
    const cards = [card("a", 0, 0), card("b", 0, 300), card("c", 200, 0), card("d", 200, 300)];
    const routes = [
      route(
        "r1",
        [
          { x: 40, y: 64 },
          { x: 40, y: 150 },
          { x: 240, y: 150 },
          { x: 240, y: 300 },
        ],
        "a",
        "d",
      ),
      // Соседняя связь уже идёт прямой по x=250.
      route(
        "r2",
        [
          { x: 250, y: 64 },
          { x: 250, y: 300 },
        ],
        "c",
        "b",
      ),
    ];
    straightenLinks(routes, cards);
    expect(routes[0].points).toHaveLength(4);
  });
});
