import { describe, expect, it } from "vitest";
import {
  EDGE_PANEL_GAP,
  EDGE_PANEL_W,
  edgePanelAt,
  edgePanelHeight,
  emptySpotActions,
} from "./panel";

describe("emptySpotActions", () => {
  it("без буфера — три кнопки создания", () => {
    expect(emptySpotActions(false).map((a) => a.id)).toEqual([
      "new",
      "new-group",
      "group-import",
    ]);
  });

  it("с буфером — «Вставить» первой", () => {
    expect(emptySpotActions(true).map((a) => a.id)).toEqual([
      "paste",
      "new",
      "new-group",
      "group-import",
    ]);
  });
});

describe("edgePanelAt", () => {
  it("не накрывает горизонтальную связь: зазор ≥ половины высоты панели", () => {
    const link = {
      from: { x: 0, y: 40 },
      to: { x: 200, y: 40 },
      points: [
        { x: 0, y: 40 },
        { x: 200, y: 40 },
      ],
    };
    const at = edgePanelAt(link, [], 4);
    const panelH = edgePanelHeight(4);
    const cx = at.x + EDGE_PANEL_W / 2;
    const cy = at.y + panelH / 2;
    // Центр дальше половины колонки — иначе кнопки лежат на линии.
    expect(Math.abs(cy - 40)).toBeGreaterThanOrEqual(panelH / 2 + 20);
    expect(Math.abs(cx - 100)).toBeLessThan(EDGE_PANEL_GAP + 80);
  });

  it("не садится на параллельную чужую связь в том же коридоре", () => {
    const link = {
      from: { x: 0, y: 40 },
      to: { x: 300, y: 40 },
      points: [
        { x: 0, y: 40 },
        { x: 300, y: 40 },
      ],
    };
    const neighbor = [
      { x: 0, y: 52 },
      { x: 300, y: 52 },
    ];
    const at = edgePanelAt(link, [], 4, { otherPaths: [neighbor] });
    const panelH = edgePanelHeight(4);
    const rect = { x: at.x, y: at.y, w: EDGE_PANEL_W, h: panelH };
    // Чужая полка y=52 не внутри панели.
    const hitsNeighbor =
      52 >= rect.y && 52 <= rect.y + rect.h && rect.x < 300 && rect.x + rect.w > 0;
    expect(hitsNeighbor).toBe(false);
    // Своя y=40 тоже не внутри.
    const hitsOwn = 40 >= rect.y && 40 <= rect.y + rect.h && rect.x < 300 && rect.x + rect.w > 0;
    expect(hitsOwn).toBe(false);
  });

  it("на U-образной связи панель не садится на горизонтальную полку", () => {
    const link = {
      from: { x: 100, y: 120 },
      to: { x: 280, y: 260 },
      points: [
        { x: 100, y: 120 },
        { x: 100, y: 310 },
        { x: 280, y: 310 },
        { x: 280, y: 260 },
      ],
    };
    const at = edgePanelAt(link, [], 4);
    const panelH = edgePanelHeight(4);
    const rect = { x: at.x, y: at.y, w: EDGE_PANEL_W, h: panelH };
    // Ни одна точка трассы не внутри панели.
    for (const p of link.points) {
      const inside =
        p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h;
      expect(inside).toBe(false);
    }
    // Центр не на полке y=310.
    const cy = at.y + panelH / 2;
    expect(Math.abs(cy - 310)).toBeGreaterThanOrEqual(EDGE_PANEL_W * 0.5);
  });

  it("у вертикального «релиз» панель не пересекает трассу", () => {
    const link = {
      from: { x: 190, y: 416 },
      to: { x: 194, y: 352 },
      // Лёгкая дуга вправо, как авто-bow.
      points: [
        { x: 190, y: 416 },
        { x: 210, y: 400 },
        { x: 213, y: 384 },
        { x: 210, y: 368 },
        { x: 194, y: 352 },
      ],
    };
    const ops = { x: 144, y: 208, width: 137, height: 144 };
    const dev = { x: 135, y: 416, width: 148, height: 144 };
    const at = edgePanelAt(link, [ops, dev], 4);
    const panelH = edgePanelHeight(4);
    const rect = { x: at.x, y: at.y, w: EDGE_PANEL_W, h: panelH };
    // Ни одна точка трассы не внутри панели.
    for (const p of link.points) {
      const inside =
        p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h;
      expect(inside).toBe(false);
    }
    // Центр не внутри карточек.
    const cx = at.x + EDGE_PANEL_W / 2;
    const cy = at.y + panelH / 2;
    for (const c of [ops, dev]) {
      const inside = cx >= c.x && cx <= c.x + c.width && cy >= c.y && cy <= c.y + c.height;
      expect(inside).toBe(false);
    }
  });

  it("выбирает сторону дальше от карточки слева", () => {
    const link = {
      from: { x: 100, y: 0 },
      to: { x: 100, y: 120 },
      points: [
        { x: 100, y: 0 },
        { x: 100, y: 120 },
      ],
    };
    const at = edgePanelAt(link, [{ x: 0, y: 20, width: 80, height: 80 }], 2);
    expect(at.x + EDGE_PANEL_W / 2).toBeGreaterThan(100);
  });
});
