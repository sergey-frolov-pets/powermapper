/**
 * Ортогональный роутинг связей через libavoid (WASM).
 *
 * Готовый алгоритм Adaptagrams/libavoid вместо самописного A-star / smoothstep:
 * обходит карточки, разводит параллельные полки, минимум изгибов.
 *
 * После `ensureLibavoid()` API синхронный — `routeOrthogonalBatch` можно звать
 * из `computeLayout`. Пока WASM не загружен, возвращаем null → старый путь.
 */

import { AvoidLib, type ConnDirFlags, type Router } from "libavoid-js";
import type { Pt } from "./ortho";
import type { Port } from "./link";

export interface AvoidCard {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AvoidObstacle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AvoidEdge {
  id: string;
  fromId: string;
  toId: string;
  from: Port;
  to: Port;
  via?: readonly Pt[];
}

export interface AvoidBatchInput {
  cards: readonly AvoidCard[];
  /** Подписи рамок и прочие прямоугольники (без pin). */
  obstacles?: readonly AvoidObstacle[];
  edges: readonly AvoidEdge[];
  /** Зазор вокруг карточек (shapeBufferDistance). */
  gap?: number;
  /** Разнос параллельных сегментов. */
  nudge?: number;
  /**
   * fast — черновой проход (crossingPenalty 0): 13 мс на 60 связях, больше
   * пересечений; final — 100: 31 пересечение, ~102 мс. Замер 07.12.
   */
  quality?: "fast" | "final";
}

let loadPromise: Promise<boolean> | null = null;
let ready = false;

/** Браузер: `/libavoid.wasm` из public; Node/тесты — файл из пакета. */
function resolveWasmUrl(explicit?: string): string {
  if (explicit) return explicit;
  // Vitest может подставить window — смотрим на process.versions.node.
  const isNode = typeof process !== "undefined" && Boolean(process.versions?.node);
  if (!isNode) return "/libavoid.wasm";
  return new URL(
    "../../../node_modules/libavoid-js/dist/libavoid.wasm",
    import.meta.url,
  ).pathname;
}

/** Загрузить WASM один раз. Повторные вызовы ждут тот же промис. */
export function ensureLibavoid(wasmUrl?: string): Promise<boolean> {
  if (ready) return Promise.resolve(true);
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const url = resolveWasmUrl(wasmUrl);
      await AvoidLib.load(url);
      ready = true;
      return true;
    } catch (err) {
      console.warn("[libavoid] не загрузился, остаётся запасной роутер", err);
      ready = false;
      loadPromise = null;
      return false;
    }
  })();
  return loadPromise;
}

export function libavoidReady(): boolean {
  return ready;
}

/** Сброс для тестов. */
export function resetLibavoidForTests(): void {
  ready = false;
  loadPromise = null;
}

function dirFromNormal(n: Pt, Avoid: ReturnType<typeof AvoidLib.getInstance>): ConnDirFlags {
  if (n.y < -0.5) return Avoid.ConnDirFlag.ConnDirUp;
  if (n.y > 0.5) return Avoid.ConnDirFlag.ConnDirDown;
  if (n.x < -0.5) return Avoid.ConnDirFlag.ConnDirLeft;
  return Avoid.ConnDirFlag.ConnDirRight;
}

/** Доля вдоль стороны → pin x/y в координатах фигуры (0…1 или px). */
function pinOnCard(
  card: AvoidCard,
  port: Port,
): { x: number; y: number; proportional: boolean } {
  const { point } = port;
  // Правая/левая грань: x на кромке, y вдоль.
  if (Math.abs(port.normal.x) > 0.5) {
    return {
      x: port.normal.x > 0 ? card.width : 0,
      y: point.y - card.y,
      proportional: false,
    };
  }
  return {
    x: point.x - card.x,
    y: port.normal.y > 0 ? card.height : 0,
    proportional: false,
  };
}

/**
 * Направление пина имеет смысл, только если цель действительно лежит с той
 * стороны. Иначе пин «смотрит в стену» и libavoid не находит маршрут вовсе
 * (замер 08.12: 0 из 120 на плотной синтетике) — такому пину даём ConnDirAll.
 */
function dirFor(
  card: AvoidCard,
  other: AvoidCard,
  port: Port,
  Avoid: ReturnType<typeof AvoidLib.getInstance>,
): ConnDirFlags {
  const base = dirFromNormal(port.normal, Avoid);
  const eps = 1;
  const ok =
    (port.normal.x > 0.5 && other.x >= card.x + card.width - eps) ||
    (port.normal.x < -0.5 && other.x + other.width <= card.x + eps) ||
    (port.normal.y > 0.5 && other.y >= card.y + card.height - eps) ||
    (port.normal.y < -0.5 && other.y + other.height <= card.y + eps);
  return ok ? base : Avoid.ConnDirFlag.ConnDirAll;
}

function compressOrtho(points: readonly Pt[]): Pt[] {
  if (points.length <= 2) return points.map((p) => ({ x: p.x, y: p.y }));
  const out: Pt[] = [{ x: points[0].x, y: points[0].y }];
  for (let i = 1; i < points.length; i += 1) {
    const p = points[i];
    const last = out[out.length - 1];
    if (Math.abs(last.x - p.x) < 0.5 && Math.abs(last.y - p.y) < 0.5) continue;
    out.push({ x: p.x, y: p.y });
  }
  let changed = true;
  while (changed && out.length > 2) {
    changed = false;
    for (let i = 1; i < out.length - 1; i += 1) {
      const a = out[i - 1];
      const b = out[i];
      const c = out[i + 1];
      const colX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
      const colY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
      if (!colX && !colY) continue;
      const between = colX
        ? b.y > Math.min(a.y, c.y) - 0.5 && b.y < Math.max(a.y, c.y) + 0.5
        : b.x > Math.min(a.x, c.x) - 0.5 && b.x < Math.max(a.x, c.x) + 0.5;
      if (!between) continue;
      out.splice(i, 1);
      changed = true;
      break;
    }
  }
  return out;
}

/** Закрепить концы на якорях (libavoid может чуть сдвинуть pin при nudge). */
function pinEnds(points: Pt[], from: Pt, to: Pt): Pt[] {
  if (points.length < 2) return [{ ...from }, { ...to }];
  const out = points.map((p) => ({ x: p.x, y: p.y }));
  out[0] = { x: from.x, y: from.y };
  out[out.length - 1] = { x: to.x, y: to.y };
  // Если после пина сегмент стал диагональным — вставим ортогональный угол.
  const orthoFix = (i: number, j: number, insertAt: number): void => {
    const a = out[i];
    const b = out[j];
    if (Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5) return;
    const mid =
      Math.abs(a.x - b.x) >= Math.abs(a.y - b.y)
        ? { x: b.x, y: a.y }
        : { x: a.x, y: b.y };
    out.splice(insertAt, 0, mid);
  };
  orthoFix(0, 1, 1);
  orthoFix(out.length - 2, out.length - 1, out.length - 1);
  return compressOrtho(out);
}

function configureRouter(
  router: Router,
  gap: number,
  nudge: number,
  quality: "fast" | "final",
): void {
  const Avoid = AvoidLib.getInstance();
  router.setRoutingParameter(Avoid.RoutingParameter.shapeBufferDistance, gap);
  router.setRoutingParameter(Avoid.RoutingParameter.idealNudgingDistance, nudge);
  // Штраф за изгиб >> длина: предпочитаем простые L/Z/U.
  router.setRoutingParameter(Avoid.RoutingParameter.segmentPenalty, 50);
  // fast — без борьбы с пересечениями (в драге важнее отзывчивость),
  // final — умеренный штраф: 31 пересечение вместо 82 при +90 мс.
  router.setRoutingParameter(
    Avoid.RoutingParameter.crossingPenalty,
    quality === "fast" ? 0 : 100,
  );
  router.setRoutingParameter(Avoid.RoutingParameter.fixedSharedPathPenalty, 400);
  router.setRoutingParameter(Avoid.RoutingParameter.portDirectionPenalty, 100);
  router.setRoutingOption(Avoid.RoutingOption.nudgeOrthogonalSegmentsConnectedToShapes, true);
  router.setRoutingOption(Avoid.RoutingOption.nudgeSharedPathsWithCommonEndPoint, true);
  router.setRoutingOption(Avoid.RoutingOption.nudgeOrthogonalTouchingColinearSegments, true);
  // Замер 08.12: включает разнос параллельных путей, но на 06-big60
  // наложений всё равно 17 против 23 без него при +680 мс — выключено.
  router.setRoutingOption(Avoid.RoutingOption.performUnifyingNudgingPreprocessingStep, false);
}

/**
 * Развести партию связей. Возвращает только достоверные маршруты:
 * связи без валидного пути в Map не попадают (вызывающий откатывается).
 *
 * Два прохода: сначала пин выходит строго в свою сторону (красиво и
 * предсказуемо), затем невалидные переразводятся с ConnDirAll — жёсткое
 * направление на противоположных сторонах libavoid не всегда пробивает
 * (замер 08.12: 18 из 80 связей на 06-big60 без второго прохода).
 */
export function routeOrthogonalBatch(input: AvoidBatchInput): Map<string, Pt[]> | null {
  if (!ready || input.edges.length === 0) return null;
  const Avoid = AvoidLib.getInstance();
  const gap = input.gap ?? 6;
  const nudge = input.nudge ?? 14;
  const quality = input.quality ?? "final";
  const byId = new Map(input.cards.map((c) => [c.id, c]));
  const usable = input.edges.filter((e) => byId.has(e.fromId) && byId.has(e.toId));

  type Conn = {
    id: string;
    from: Pt;
    to: Pt;
    edge: AvoidEdge;
    conn: ReturnType<Router["addConnector"]>;
  };

  const pass = (
    edges: readonly AvoidEdge[],
    allDir: boolean,
  ): { ok: Map<string, Pt[]>; failed: AvoidEdge[] } => {
    const router = new Avoid.Router(Avoid.RouterFlag.OrthogonalRouting);
    configureRouter(router, gap, nudge, quality);

    const shapes = new Map<string, ReturnType<Router["addShape"]>>();
    for (const card of input.cards) {
      if (card.width < 1 || card.height < 1) continue;
      shapes.set(
        card.id,
        router.addShape({ x: card.x, y: card.y, width: card.width, height: card.height }),
      );
    }
    for (const obs of input.obstacles ?? []) {
      if (obs.width < 1 || obs.height < 1) continue;
      router.addShape({ x: obs.x, y: obs.y, width: obs.width, height: obs.height });
    }

    const connectors: Conn[] = [];
    for (let i = 0; i < edges.length; i += 1) {
      const edge = edges[i];
      const fromCard = byId.get(edge.fromId);
      const toCard = byId.get(edge.toId);
      const fromShape = shapes.get(edge.fromId);
      const toShape = shapes.get(edge.toId);
      if (!fromCard || !toCard || !fromShape || !toShape) continue;

      const classId = i + 1;
      const fromPin = pinOnCard(fromCard, edge.from);
      const toPin = pinOnCard(toCard, edge.to);
      fromShape.addPin({
        classId,
        x: fromPin.x,
        y: fromPin.y,
        proportional: fromPin.proportional,
        directions: allDir ? Avoid.ConnDirFlag.ConnDirAll : dirFor(fromCard, toCard, edge.from, Avoid),
      });
      toShape.addPin({
        classId,
        x: toPin.x,
        y: toPin.y,
        proportional: toPin.proportional,
        directions: allDir ? Avoid.ConnDirFlag.ConnDirAll : dirFor(toCard, fromCard, edge.to, Avoid),
      });

      const conn = router.addConnector(
        { shape: fromShape, pin: classId },
        { shape: toShape, pin: classId },
      );
      conn.setRoutingType(Avoid.ConnType.ConnType_Orthogonal);
      if (edge.via && edge.via.length) {
        conn.setRoutingCheckpoints(edge.via.map((p) => ({ x: p.x, y: p.y })));
      }
      connectors.push({ id: edge.id, from: edge.from.point, to: edge.to.point, edge, conn });
    }

    router.processTransaction();

    const ok = new Map<string, Pt[]>();
    const failed: AvoidEdge[] = [];
    for (const item of connectors) {
      const raw = item.conn.displayRoute().map((p) => ({ x: p.x, y: p.y }));
      // Нет валидного маршрута — не подставляем «прямую сквозь»: пусть решает fallback.
      if (!item.conn.hasValidRoute() || raw.length < 2) {
        failed.push(item.edge);
        continue;
      }
      ok.set(item.id, pinEnds(raw, item.from, item.to));
    }
    router.delete();
    return { ok, failed };
  };

  const first = pass(usable, false);
  const out = new Map(first.ok);
  if (first.failed.length) {
    const second = pass(first.failed, true);
    for (const [id, pts] of second.ok) out.set(id, pts);
  }
  return out;
}
