import { describe, expect, it } from "vitest";
import { EDGE_PANEL_GAP, edgePanelAt } from "./panel";

describe("edgePanelAt", () => {
  it("ставит панель сбоку от горизонтальной связи, не на mid", () => {
    const link = {
      from: { x: 0, y: 40 },
      to: { x: 200, y: 40 },
      points: [
        { x: 0, y: 40 },
        { x: 200, y: 40 },
      ],
    };
    const at = edgePanelAt(link, [], 3);
    // Смещение по нормали ≈ ±GAP от середины сегмента.
    expect(Math.abs(at.x - 100)).toBeLessThan(1);
    expect(Math.abs(Math.abs(at.y + (3 * 38 + 10) / 2 - 40) - EDGE_PANEL_GAP)).toBeLessThan(0.5);
  });

  it("выбирает сторону дальше от карточки", () => {
    const link = {
      from: { x: 100, y: 0 },
      to: { x: 100, y: 120 },
      points: [
        { x: 100, y: 0 },
        { x: 100, y: 120 },
      ],
    };
    // Карточка слева от вертикали — панель уходит вправо (x > 100).
    const at = edgePanelAt(link, [{ x: 0, y: 20, width: 80, height: 80 }], 2);
    expect(at.x).toBeGreaterThan(100 + EDGE_PANEL_GAP - 1);
  });
});
