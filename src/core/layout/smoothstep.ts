/**
 * Ортогональная трасса «smooth step» (как React Flow / xyflow getSmoothStepPath).
 *
 * Для драга на маленьком экране: предсказуемая ломаная с короткими пятачками
 * по нормали якоря, без A* и без «далекого U» вокруг всей карты.
 *
 * - opposite (низ→верх): Z или L через середину;
 * - same-side (низ→низ): компактный U наружу на offset, не шина за всеми карточками;
 * - mixed (низ→лево): L с выбором излома без разворота в карточку.
 */

import type { Pt } from "./ortho";
import type { Side } from "./ports";

export interface SmoothStepInput {
  source: Pt;
  target: Pt;
  sourceSide: Side;
  targetSide: Side;
  /** Длина пятачка по нормали (React Flow default 20). */
  offset?: number;
  /** Где ломать primary-ось при opposite: 0=у source, 1=у target. */
  stepPosition?: number;
}

const DIR: Record<Side, Pt> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
};

function dist(a: Pt, b: Pt): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** b лежит на отрезке a–c (включая b===c). */
function isBetween(a: Pt, b: Pt, c: Pt): boolean {
  const colX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
  const colY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
  if (colX) return (b.y - a.y) * (c.y - b.y) >= -0.5;
  if (colY) return (b.x - a.x) * (c.x - b.x) >= -0.5;
  return false;
}

function primaryDir(source: Pt, sourceSide: Side, target: Pt): Pt {
  if (sourceSide === "left" || sourceSide === "right") {
    return source.x < target.x ? { x: 1, y: 0 } : { x: -1, y: 0 };
  }
  return source.y < target.y ? { x: 0, y: 1 } : { x: 0, y: -1 };
}

function cleanPath(points: readonly Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const point of points) {
    const a = out[out.length - 2];
    const b = out[out.length - 1];
    if (b && Math.abs(b.x - point.x) < 0.5 && Math.abs(b.y - point.y) < 0.5) continue;
    if (a && b && isBetween(a, b, point)) out.pop();
    out.push({ x: point.x, y: point.y });
  }
  return out;
}

/**
 * Точки ортогональной трассы source→target с учётом сторон якорей.
 * Без препятствий — для live-preview при драге; полный обход — на drop.
 */
export function smoothStepPoints(input: SmoothStepInput): Pt[] {
  const offset = input.offset ?? 20;
  const stepPosition = input.stepPosition ?? 0.5;
  const sourceDir = DIR[input.sourceSide];
  const targetDir = DIR[input.targetSide];
  const source = input.source;
  const target = input.target;

  const sourceGapped: Pt = {
    x: source.x + sourceDir.x * offset,
    y: source.y + sourceDir.y * offset,
  };
  const targetGapped: Pt = {
    x: target.x + targetDir.x * offset,
    y: target.y + targetDir.y * offset,
  };

  const dir = primaryDir(sourceGapped, input.sourceSide, targetGapped);
  const axis: "x" | "y" = dir.x !== 0 ? "x" : "y";
  const curr = dir[axis];

  const sourceGapOffset = { x: 0, y: 0 };
  const targetGapOffset = { x: 0, y: 0 };
  let mid: Pt[];

  // Opposite normals (низ↔верх, лево↔право).
  if (sourceDir[axis] * targetDir[axis] === -1) {
    const centerX =
      axis === "x"
        ? sourceGapped.x + (targetGapped.x - sourceGapped.x) * stepPosition
        : (sourceGapped.x + targetGapped.x) / 2;
    const centerY =
      axis === "y"
        ? sourceGapped.y + (targetGapped.y - sourceGapped.y) * stepPosition
        : (sourceGapped.y + targetGapped.y) / 2;
    const verticalSplit: Pt[] = [
      { x: centerX, y: sourceGapped.y },
      { x: centerX, y: targetGapped.y },
    ];
    const horizontalSplit: Pt[] = [
      { x: sourceGapped.x, y: centerY },
      { x: targetGapped.x, y: centerY },
    ];
    mid =
      sourceDir[axis] === curr
        ? axis === "x"
          ? verticalSplit
          : horizontalSplit
        : axis === "x"
          ? horizontalSplit
          : verticalSplit;
  } else {
    // Same-side или mixed.
    const sourceTarget: Pt[] = [{ x: sourceGapped.x, y: targetGapped.y }];
    const targetSource: Pt[] = [{ x: targetGapped.x, y: sourceGapped.y }];
    if (axis === "x") {
      mid = sourceDir.x === curr ? targetSource : sourceTarget;
    } else {
      mid = sourceDir.y === curr ? sourceTarget : targetSource;
    }

    if (input.sourceSide === input.targetSide) {
      const diff = Math.abs(source[axis] - target[axis]);
      if (diff <= offset) {
        const gapOffset = Math.min(offset - 1, offset - diff);
        if (sourceDir[axis] === curr) {
          sourceGapOffset[axis] = (sourceGapped[axis] > source[axis] ? -1 : 1) * gapOffset;
        } else {
          targetGapOffset[axis] = (targetGapped[axis] > target[axis] ? -1 : 1) * gapOffset;
        }
      }
    }

    if (input.sourceSide !== input.targetSide) {
      const opposite: "x" | "y" = axis === "x" ? "y" : "x";
      const isSameDir = sourceDir[axis] === targetDir[opposite];
      const sourceGt = sourceGapped[opposite] > targetGapped[opposite];
      const sourceLt = sourceGapped[opposite] < targetGapped[opposite];
      const flip =
        (sourceDir[axis] === 1 && ((!isSameDir && sourceGt) || (isSameDir && sourceLt))) ||
        (sourceDir[axis] !== 1 && ((!isSameDir && sourceLt) || (isSameDir && sourceGt)));
      if (flip) {
        mid = axis === "x" ? sourceTarget : targetSource;
      }
    }
  }

  const gappedSource: Pt = {
    x: sourceGapped.x + sourceGapOffset.x,
    y: sourceGapped.y + sourceGapOffset.y,
  };
  const gappedTarget: Pt = {
    x: targetGapped.x + targetGapOffset.x,
    y: targetGapped.y + targetGapOffset.y,
  };

  return cleanPath([source, gappedSource, ...mid, gappedTarget, target]);
}

/** Длина ломаной — для выбора компактного варианта. */
export function polylineLen(points: readonly Pt[]): number {
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) total += dist(points[i], points[i + 1]);
  return total;
}
