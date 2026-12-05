import type { PlacedCard } from "./layout";

export const SNAP_THRESHOLD = 6;
export const SNAP_GRID = 8;

/** Направляющая: вертикальная (axis "x") или горизонтальная (axis "y") линия на карте. */
export interface Guide {
  axis: "x" | "y";
  /** Координата линии: x для вертикальной, y для горизонтальной. */
  at: number;
  from: number;
  to: number;
}

export interface SnapResult {
  x: number;
  y: number;
  guides: Guide[];
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function snapAxis(
  own: [number, number, number],
  others: { box: Box; edges: [number, number, number]; along: [number, number] }[],
  threshold: number,
): { delta: number; at: number; partner: number } | null {
  let best: { delta: number; at: number; partner: number } | null = null;
  for (const other of others) {
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        const delta = other.edges[j] - own[i];
        if (Math.abs(delta) > threshold) continue;
        if (!best || Math.abs(delta) < Math.abs(best.delta)) {
          best = { delta, at: other.edges[j], partner: other.along[0] };
        }
      }
    }
  }
  return best;
}

/**
 * Притянуть движимую карточку к краям и центрам соседей, иначе — к сетке.
 * Направляющие возвращаются в мировых координатах, чтобы нарисовать линии.
 */
export function snapCard(
  cards: readonly PlacedCard[],
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  threshold = SNAP_THRESHOLD,
  grid = SNAP_GRID,
): SnapResult {
  const others = cards
    .filter((c) => c.id !== id)
    .map((c) => ({
      box: c,
      edges: [c.x, c.x + c.width / 2, c.x + c.width] as [number, number, number],
      along: [c.y, c.y + c.height] as [number, number],
    }));
  const ownX: [number, number, number] = [x, x + width / 2, x + width];
  const snapX = snapAxis(ownX, others, threshold);
  const finalX = snapX ? x + snapX.delta : Math.round(x / grid) * grid;

  const othersY = cards
    .filter((c) => c.id !== id)
    .map((c) => ({
      box: c,
      edges: [c.y, c.y + c.height / 2, c.y + c.height] as [number, number, number],
      along: [c.x, c.x + c.width] as [number, number],
    }));
  const ownY: [number, number, number] = [y, y + height / 2, y + height];
  const snapY = snapAxis(ownY, othersY, threshold);
  const finalY = snapY ? y + snapY.delta : Math.round(y / grid) * grid;

  const guides: Guide[] = [];
  if (snapX) {
    const partner = others.find((o) => o.edges.includes(snapX.at));
    const from = Math.min(finalY, partner?.along[0] ?? finalY);
    const to = Math.max(finalY + height, partner ? partner.along[1] : finalY + height);
    guides.push({ axis: "x", at: snapX.at, from, to });
  }
  if (snapY) {
    const partner = cards.find((c) => c.id !== id && [c.y, c.y + c.height / 2, c.y + c.height].includes(snapY.at));
    const from = Math.min(finalX, partner?.x ?? finalX);
    const to = Math.max(finalX + width, partner ? partner.x + partner.width : finalX + width);
    guides.push({ axis: "y", at: snapY.at, from, to });
  }
  return { x: finalX, y: finalY, guides };
}
