import {
  layoutOrgTree,
  reportingElbowRoutes,
  type PlacedTreeNode,
  type ReportingElbow,
} from "@/vendor/code2graph/engines/orgchart";
import { levelState } from "@/core/layout/levels";
import type { Person, PowerMapDoc, Relation } from "@/core/model/doc";
import { relationArrows } from "@/core/model/arrows";
import type { Theme } from "@/core/theme";
import {
  geometryPath,
  elbowSkeleton,
  linkGeometry,
  linkShape,
  roundedPath,
  LINK_CORNER,
  type LinkShape,
  type Port,
} from "./link";
import { inflate, type Pt, type Rect as ObstacleRect } from "./ortho";
import { refreshRouteDrawing, separateLinkLanes, type LaneRoute } from "./lanes";
import { balanceDoglegs, collapseRuns, straightenLinks } from "./straighten";
import { assignPorts, type PortEnds } from "./ports";
import { shiftAlong } from "./anchor-sticky";
import { libavoidReady, routeOrthogonalBatch } from "./libavoid-route";
import { textWidth } from "./text";
import { measureCard, type CardMeasure, type CardView } from "./card";
import {
  fixCardCrossings,
  fixLinkOverlaps,
  routeEchelonBatch,
  type EchelonBatchEdge,
} from "./echelons";

export { textWidth } from "./text";
export { measureCard } from "./card";
export type { CardMeasure, CardView } from "./card";
export {
  CARD_MIN_W,
  CARD_MAX_W,
  CARD_PAD_X,
  CARD_PAD_Y,
  NAME_FONT,
  TITLE_FONT,
  AVATAR,
} from "./card";

export const ROW_GAP = 64;

export interface LevelMarker {
  teamId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hidden: number;
}

export interface PlacedCard {
  id: string;
  person: Person;
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  pinned: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface InfluencePath {
  /** id связи из документа — по нему выделяем ребро. */
  id: string;
  relation: Relation;
  d: string;
  from: Point;
  to: Point;
  mid: Point;
  color: string;
  dashed: boolean;
  /** Наконечник у from / to (`none` | `arrow`). */
  fromArrow: "none" | "arrow";
  toArrow: "none" | "arrow";
  /** Ломаная (17 сэмплов кривой) — для попадания курсором и выделения рамкой. */
  points: Point[];
}

/** Связь с готовой геометрией: надмножество InfluencePath плюс стиль линии. */
export interface LinkPath extends InfluencePath {
  shape: LinkShape;
  /** Толщина линии: с типа связи; подчинение — фиксированная. */
  width: number;
}

export interface TeamFrame {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  stroke: string;
}

export interface RenderedEdge {
  /** id связи из документа — по нему выделяем ребро. */
  id: string;
  d: string;
  points: Point[];
  dashed: boolean;
  width?: number;
  /** Концы ребра на кромках карточек — нужны для вставки изгиба и предпросмотра. */
  from?: Point;
  to?: Point;
  /** Ручные изгибы, если заданы: по ним рисуем предпросмотр при драге карточки. */
  via?: Point[];
  /** Карточки-концы: по ним предпросмотр находит, что именно движется. */
  fromId?: string;
  toId?: string;
  shape?: LinkShape;
}

export interface LayoutResult {
  cards: PlacedCard[];
  width: number;
  height: number;
  elbows: ReportingElbow[];
  influences: InfluencePath[];
  /** Все связи документа с готовой геометрией (три стиля линии). */
  links: LinkPath[];
  /** Препятствия трассировки: карточки и подписи, уже с зазором. */
  obstacles: ObstacleRect[];
  viaObstacles: ObstacleRect[];
  frames: TeamFrame[];
  /** Левый верхний угол содержимого: рамка команды может уходить в минус, viewBox начинается с него. */
  markers?: LevelMarker[];
  origin: { x: number; y: number };
}

const DEFAULT_LINK_COLORS: Record<string, string> = {
  supporter: "#1a7f37",
  blocker: "#cf222e",
  mentor: "#0969da",
  partner: "#8250df",
  rival: "#bf3989",
};

export function linkColor(doc: PowerMapDoc, name: string | undefined, theme?: Theme): string {
  const style = doc.linkStyles.find((l) => l.name === name);
  // mono — режим печати: цвет из документа игнорируем, иначе карта останется цветной.
  // Парсер кладёт в документ цвета палитры по умолчанию; такие считаем темой и в тёмной перекрашиваем.
  const palette = DEFAULT_LINK_COLORS[name ?? ""]?.toLowerCase();
  const isPaletteDefault = style !== undefined && palette !== undefined && style.color.toLowerCase() === palette;
  if (style && theme?.name !== "mono" && !isPaletteDefault) return style.color;
  return theme?.linkColors[name ?? ""] ?? DEFAULT_LINK_COLORS[name ?? ""] ?? theme?.linkFallback ?? "#6e7781";
}

export function linkDashed(doc: PowerMapDoc, name: string | undefined): boolean {
  const style = doc.linkStyles.find((l) => l.name === name);
  return style ? style.style !== "solid" : false;
}

/** Зазор между связью и карточкой (и подписью). */
export const LINK_GAP = 12;
/**
 * Когда звать libavoid вместо эшелонов. Замеры 08.12 (shapeBuffer 6):
 * 02-scales (9 связей) — 4 пересечения против 0 у эшелонов, то есть хуже;
 * 06-big60 (80 связей) — 16 против 64, вчетверо лучше, но 395 мс против 99.
 * Сверху ограничение по цене: 120 связей на 60 карточках считались 8 с.
 */
const AVOID_MIN_EDGES = 50;
const AVOID_MAX_EDGES = 100;
const AVOID_MAX_CARDS = 80;

/**
 * Главный выключатель libavoid. По умолчанию выключен: на 06-big60 роутер
 * даёт вчетверо меньше пересечений (16 против 64), но оставляет 17 наложений
 * коллинеарных сегментов — наш разнос полок рассчитан на эшелонную геометрию
 * и такие маршруты не трогает. Пока не сделано разноса под libavoid,
 * карта живёт на эшелонах. Включение — `setLibavoidEnabled(true)`.
 */
let libavoidEnabled = false;

/** Включить/выключить libavoid (тесты и будущая раскатка). */
export function setLibavoidEnabled(value: boolean): void {
  libavoidEnabled = value;
}

/** Зазор для трассы через ручные изгибы: они стоят вплотную к кромке карточки. */
const VIA_GAP = 2;

/** Препятствия трассировки: карточки с зазором и подписи рамок команд. */
export function linkObstacles(
  cards: PlacedCard[],
  frames: TeamFrame[],
  gap = LINK_GAP,
): ObstacleRect[] {
  const out: ObstacleRect[] = cards.map((c) =>
    inflate({ x: c.x, y: c.y, width: c.width, height: c.height }, gap),
  );
  for (const f of frames) {
    // Подпись в запасной полосе FRAME_HEADER (BL-151), не над кромкой.
    const label: ObstacleRect = {
      x: f.x + 10,
      y: f.y + 2,
      width: textWidth(f.label, 12) + 4,
      height: FRAME_HEADER - 4,
    };
    out.push(inflate(label, 4));
  }
  return out;
}

/** Глобальные якоря для всех связей документа по текущим карточкам. */
function portsForCards(
  doc: PowerMapDoc,
  cards: Map<string, PlacedCard>,
): Map<string, PortEnds> {
  return assignPorts(
    doc.relations.map((r) => ({
      id: r.id,
      fromId: r.from,
      toId: r.to,
      kind: r.kind,
      via: r.via,
      fromSide: r.fromSide,
      toSide: r.toSide,
      fromAlong: r.fromAlong,
      toAlong: r.toAlong,
    })),
    cards,
  );
}

/**
 * Геометрия одной связи: стиль линии (прямая/ломаная/кривая), якоря с глобальным
 * разносом по кромкам (вне углов), обязательные ручные изгибы.
 */
export function buildLinkPath(
  doc: PowerMapDoc,
  cards: Map<string, PlacedCard>,
  relation: Relation,
  obstacles: readonly ObstacleRect[],
  theme?: Theme,
  viaObstacles?: readonly ObstacleRect[],
  lane = 0,
  ports?: { from: Port; to: Port },
  /** Только скелет: точки пересчитает пакетный эшелонный проход. */
  cheap = false,
): LinkPath | null {
  const from = cards.get(relation.from);
  const to = cards.get(relation.to);
  if (!from || !to || relation.from === relation.to) return null;
  const shape = linkShape(relation);
  const input = {
    from,
    to,
    shape,
    via: relation.via ?? [],
    obstacles,
    viaObstacles,
    gap: LINK_GAP,
    lane,
    fromPort: ports?.from,
    toPort: ports?.to,
    cards: [...cards.values()].map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y,
      width: c.width,
      height: c.height,
    })),
    fromId: relation.from,
    toId: relation.to,
  };
  const geometry = cheap && shape !== "straight" ? elbowSkeleton(input) : linkGeometry(input);
  const points = geometry.points;
  const color =
    relation.kind === "reports"
      ? theme?.edge ?? "#6e7781"
      : linkColor(doc, relation.linkType, theme);
  const reports = relation.kind === "reports";
  const dashed = reports ? doc.reportsStyle !== "solid" : linkDashed(doc, relation.linkType);
  const style = reports ? undefined : doc.linkStyles.find((l) => l.name === relation.linkType);
  const width = reports ? 1.4 : style?.width ?? 1.4;
  const mid = relation.labelAt
    ? { x: round(relation.labelAt.x), y: round(relation.labelAt.y) }
    : labelAnchor(points, geometry.from, geometry.to);
  return {
    id: relation.id,
    relation,
    shape,
    d: geometryPath(geometry, shape),
    from: geometry.from,
    to: geometry.to,
    mid,
    color,
    dashed,
    width,
    ...relationArrows(relation, doc),
    points,
  };
}

/**
 * Развести порты и параллельные полки, обновить SVG-пути.
 * Связи из эшелонного пакета уже разведены: не гоняем их через separateHorizontals.
 */
function beautifyLinks(
  links: LinkPath[],
  cards: PlacedCard[],
  frames: TeamFrame[] = [],
  echelonIds: ReadonlySet<string> = new Set(),
): void {
  if (links.length === 0) return;
  const routes: LaneRoute[] = links.map((link) => ({
    id: link.id,
    points: link.points,
    shape: link.shape,
    kind: link.relation.kind,
    fromId: link.relation.from,
    toId: link.relation.to,
    via: link.relation.via,
  }));
  separateLinkLanes(
    routes,
    cards.map((c) => ({ id: c.id, x: c.x, y: c.y, width: c.width, height: c.height })),
    frames.map((f) => ({ id: f.id, x: f.x, y: f.y, width: f.width, height: f.height })),
    echelonIds,
  );
  const cardBoxes = cards.map((c) => ({
    x: c.x,
    y: c.y,
    width: c.width,
    height: c.height,
  }));
  for (const link of links) {
    refreshRouteDrawing(link, (pts, radius) => roundedPath(pts, radius ?? LINK_CORNER));
    // Ручная подпись не должна уезжать после разноса полок.
    if (link.relation.labelAt) {
      link.mid = { x: round(link.relation.labelAt.x), y: round(link.relation.labelAt.y) };
    } else if (link.relation.label) {
      const foreign = links
        .filter((other) => other.id !== link.id)
        .map((other) => other.points);
      link.mid = labelAnchor(link.points, link.from, link.to, {
        cards: cardBoxes,
        foreign,
      });
    }
  }
}

/** Сдвинуть длинные полки влияния с Y шин подчинения (не трогаем краевые пятачки). */
function nudgeInfluenceOffReportBuses(
  links: LinkPath[],
  cards?: readonly { id: string; x: number; y: number; width: number; height: number }[],
): void {
  const buses: { y: number; x0: number; x1: number }[] = [];
  for (const link of links) {
    if (link.relation.kind !== "reports") continue;
    for (let i = 1; i < link.points.length - 2; i += 1) {
      const a = link.points[i];
      const b = link.points[i + 1];
      if (Math.abs(a.y - b.y) > 0.6 || Math.abs(a.x - b.x) < 8) continue;
      buses.push({ y: a.y, x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x) });
    }
  }
  if (!buses.length) return;
  for (const link of links) {
    if (link.relation.kind !== "influence" || link.shape !== "elbow") continue;
    // Только внутренние полки: не index 0 и не последний сегмент (пятачки).
    for (let i = 2; i < link.points.length - 3; i += 1) {
      const a = link.points[i];
      const b = link.points[i + 1];
      if (Math.abs(a.y - b.y) > 0.6 || Math.abs(a.x - b.x) < 48) continue;
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const hit = buses.some(
        (bus) => Math.abs(bus.y - a.y) < 8 && x1 > bus.x0 + 2 && x0 < bus.x1 - 2,
      );
      if (!hit) continue;
      let place = a.y;
      let found = false;
      for (let step = 14; step <= 120 && !found; step += 14) {
        for (const dir of [1, -1]) {
          const cand = a.y + dir * step;
          const free = !buses.some(
            (bus) => Math.abs(bus.y - cand) < 8 && x1 > bus.x0 + 2 && x0 < bus.x1 - 2,
          );
          if (!free) continue;
          if (cards && cards.some((c) => cand > c.y - 3 && cand < c.y + c.height + 3 && x1 > c.x + 2 && x0 < c.x + c.width - 2)) continue;
          place = cand;
          found = true;
          break;
        }
      }
      if (!found) continue;
      a.y = place;
      b.y = place;
    }
    if (link.points.length >= 2) {
      link.d = roundedPath(link.points, LINK_CORNER);
      link.from = { ...link.points[0] };
      link.to = { ...link.points[link.points.length - 1] };
    }
  }
}

/**
 * Вставить обязательные via в ломаную (эшелон мог спрятать опору на прямой).
 */
function ensureViaPoints(
  points: { x: number; y: number }[],
  via: readonly { x: number; y: number }[],
): { x: number; y: number }[] {
  let out = points;
  for (const p of via) {
    if (out.some((q) => Math.abs(q.x - p.x) < 0.5 && Math.abs(q.y - p.y) < 0.5)) continue;
    // Ближайший сегмент — вставляем ортогонально через via.
    let best = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < out.length - 1; i += 1) {
      const a = out[i];
      const b = out[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
      const qx = a.x + t * dx;
      const qy = a.y + t * dy;
      const d = Math.hypot(p.x - qx, p.y - qy);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    const a = out[best];
    const b = out[best + 1];
    const mid: { x: number; y: number }[] = [];
    if (Math.abs(a.x - p.x) >= 0.5 && Math.abs(a.y - p.y) >= 0.5) {
      mid.push(Math.abs(a.x - p.x) >= Math.abs(a.y - p.y) ? { x: p.x, y: a.y } : { x: a.x, y: p.y });
    }
    mid.push({ x: p.x, y: p.y });
    if (Math.abs(b.x - p.x) >= 0.5 && Math.abs(b.y - p.y) >= 0.5) {
      mid.push(Math.abs(b.x - p.x) >= Math.abs(b.y - p.y) ? { x: p.x, y: b.y } : { x: b.x, y: p.y });
    }
    out = [...out.slice(0, best + 1), ...mid, ...out.slice(best + 1)];
  }
  return out;
}

/**
 * Пакетный эшелонный роутинг ломаных: H/V коридоры, без наложения секций.
 * Возвращает id связей, прошедших пакетный проход.
 */
function applyEchelonElbows(
  links: LinkPath[],
  cards: PlacedCard[],
  _frames: TeamFrame[],
  ports: Map<string, PortEnds>,
  /** Сюда попадут id связей, которые развёл libavoid (их не трогают пост-фиксы). */
  avoidOut?: Set<string>,
): Set<string> {
  const done = new Set<string>();
  const elbows = links.filter((link) => link.shape === "elbow" || link.shape === "curve");
  if (!elbows.length) return done;

  // Пакетный проход обязателен на любом размере: без него OccupiedSegments не
  // ведёт учёт занятых секций и связи ложатся друг на друга (замер: 206 наложений
  // на 60 карточках при отключении). Стоимость контролируется локальным окном A*.

  // Сначала подчинение (шина оргсхемы), потом влияния — так эшелоны не забивают reports.
  const ordered = [...elbows].sort((a, b) => {
    const ka = a.relation.kind === "reports" ? 0 : 1;
    const kb = b.relation.kind === "reports" ? 0 : 1;
    if (ka !== kb) return ka - kb;
    return a.id.localeCompare(b.id);
  });

  const edges: EchelonBatchEdge[] = [];
  for (const link of ordered) {
    const ends = ports.get(link.id);
    if (!ends) continue;
    edges.push({
      id: link.id,
      fromId: link.relation.from,
      toId: link.relation.to,
      from: ends.from,
      to: ends.to,
      via: link.relation.via,
    });
  }
  if (!edges.length) return done;

  const echCards = cards.map((c) => ({
    id: c.id,
    x: c.x,
    y: c.y,
    width: c.width,
    height: c.height,
  }));
  const applyRouting = (routed: Map<string, Pt[]> | null): void => {
    if (!routed) return;
    for (const link of ordered) {
      let points = routed.get(link.id);
      if (!points || points.length < 2) continue;
      if (link.relation.via?.length) {
        // Роутер уже провёл связь через via (checkpoints / keepRequired). Повторная
        // вставка ломала обход и давала наложения — вставляем только если точки нет.
        const missing = link.relation.via.some(
          (v) => !points!.some((p) => Math.abs(p.x - v.x) < 1 && Math.abs(p.y - v.y) < 1),
        );
        if (missing) points = ensureViaPoints(points, link.relation.via);
      }
      link.points = points.map((p) => ({ x: round(p.x), y: round(p.y) }));
      link.from = { ...link.points[0] };
      link.to = { ...link.points[link.points.length - 1] };
      link.d = roundedPath(link.points, LINK_CORNER);
      done.add(link.id);
    }
  };

  // Основной путь — libavoid: обход карточек и разнос полок готовым алгоритмом.
  // WASM не загрузился, карта слишком большая или пустой результат — падаем на эшелоны.
  // Замер 08.12: 80 связей — 306 мс, 240 связей — 4.6 с при нуле валидных маршрутов
  // (плотная синтетика), поэтому выше AVOID_MAX_CARDS роутер не зовём.
  const useAvoid =
    libavoidEnabled &&
    libavoidReady() &&
    echCards.length <= AVOID_MAX_CARDS &&
    edges.length >= AVOID_MIN_EDGES &&
    edges.length <= AVOID_MAX_EDGES;
  if (useAvoid) {
    const avoid = routeOrthogonalBatch({
      cards: echCards,
      edges,
      gap: LINK_GAP,
      quality: "final",
    });
    // Только полный результат: смесь «часть libavoid, часть эшелоны» даёт наложения
    // (замер 08.12: 62 из 80 валидных → 23 наложения на 06-big60). Не всё — эшелоны.
    if (avoid && avoid.size === edges.length) {
      applyRouting(avoid);
      if (avoidOut) for (const id of avoid.keys()) avoidOut.add(id);
    }
  }
  if (done.size === 0) applyRouting(routeEchelonBatch(edges, echCards, LINK_GAP));
  return done;
}
/** Ломаная ортогонального ребра подчинения — та же геометрия, что в SVG-пути. */
export function elbowPolyline(e: ReportingElbow): Point[] {
  if (e.midX !== undefined) {
    return [
      { x: e.x1, y: e.y1 },
      { x: e.midX, y: e.y1 },
      { x: e.midX, y: e.y2 },
      { x: e.x2, y: e.y2 },
    ];
  }
  return [
    { x: e.x1, y: e.y1 },
    { x: e.x1, y: e.midY },
    { x: e.x2, y: e.midY },
    { x: e.x2, y: e.y2 },
  ];
}

function distPointToSegment(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

function distPointToPoly(
  p: { x: number; y: number },
  poly: readonly { x: number; y: number }[],
): number {
  if (poly.length === 0) return Infinity;
  if (poly.length === 1) return Math.hypot(p.x - poly[0].x, p.y - poly[0].y);
  let best = Infinity;
  for (let i = 0; i < poly.length - 1; i += 1) {
    best = Math.min(best, distPointToSegment(p, poly[i], poly[i + 1]));
  }
  return best;
}

/** Отрицательно внутри карточки — подпись там нечитаема. */
function clearanceToCard(
  p: { x: number; y: number },
  card: { x: number; y: number; width: number; height: number },
): number {
  const dx = Math.max(card.x - p.x, 0, p.x - (card.x + card.width));
  const dy = Math.max(card.y - p.y, 0, p.y - (card.y + card.height));
  if (dx === 0 && dy === 0) {
    const inset = Math.min(
      p.x - card.x,
      card.x + card.width - p.x,
      p.y - card.y,
      card.y + card.height - p.y,
    );
    return -inset;
  }
  return Math.hypot(dx, dy);
}

export interface LabelAvoid {
  cards?: readonly { x: number; y: number; width: number; height: number }[];
  /** Чужие трассы (подчинение рядом с «релиз» и т.п.). */
  foreign?: readonly (readonly { x: number; y: number }[])[];
}

/**
 * Подпись рядом с трассой, не на штрихе и не на чужой линии/карточке.
 * Пробуем обе стороны нормали и несколько амплитуд — иначе «релиз»
 * садится на полку подчинения и пропадает в примере.
 */
function labelAnchor(
  points: readonly { x: number; y: number }[],
  from: { x: number; y: number },
  to: { x: number; y: number },
  avoid?: LabelAvoid,
): { x: number; y: number } {
  if (points.length === 0) return { x: round(from.x), y: round(from.y - 14) };
  const i = Math.min(points.length - 2, Math.max(0, Math.floor((points.length - 1) / 2)));
  const a = points[i] ?? from;
  const b = points[i + 1] ?? to;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  // Нормаль «наружу» от хорды from→to (в сторону выпуклости кривой, если есть).
  let nx = -dy / len;
  let ny = dx / len;
  const midChordX = (from.x + to.x) / 2;
  const midChordY = (from.y + to.y) / 2;
  const bow = (mx - midChordX) * nx + (my - midChordY) * ny;
  if (bow < 0) {
    nx = -nx;
    ny = -ny;
  }
  const lift = Math.abs(nx) > Math.abs(ny) ? 0 : -4;
  const sides: Array<{ x: number; y: number }> = [
    { x: nx, y: ny },
    { x: -nx, y: -ny },
  ];
  const amps = avoid ? [16, 26, 38, 52] : [16];
  let best = { x: mx + nx * 16, y: my + ny * 16 + lift };
  let bestScore = -Infinity;
  for (const side of sides) {
    for (const amp of amps) {
      const cand = { x: mx + side.x * amp, y: my + side.y * amp + lift };
      let score = amp === 16 && side.x === nx && side.y === ny ? 1 : 0;
      if (avoid?.cards) {
        let cardClear = Infinity;
        for (const card of avoid.cards) {
          cardClear = Math.min(cardClear, clearanceToCard(cand, card));
        }
        // Внутри карточки — сильно штрафуем.
        score += cardClear < 0 ? cardClear * 8 : Math.min(cardClear, 36);
      }
      if (avoid?.foreign) {
        let edgeClear = Infinity;
        for (const poly of avoid.foreign) {
          edgeClear = Math.min(edgeClear, distPointToPoly(cand, poly));
        }
        score += Math.min(edgeClear, 28) * 2;
      }
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
  }
  return { x: round(best.x), y: round(best.y) };
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Путь локтя подчинения: горизонтальная середина либо вертикальная. */
export function elbowPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  midY: number,
  midX?: number,
): string {
  if (midX !== undefined) return `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`;
  return `M ${x1} ${y1} V ${midY} H ${x2} V ${y2}`;
}

/**
 * Рёбра подчинения по переданному документу: берём связи из `doc`, а места
 * карточек — из готовой раскладки. Нужно для предпросмотра, где документ
 * отличается от того, по которому считалась раскладка.
 */
export function reportEdges(doc: PowerMapDoc, layout: LayoutResult): RenderedEdge[] {
  const cards = new Map(layout.cards.map((c) => [c.id, c]));
  const ports = portsForCards(doc, cards);
  const out: RenderedEdge[] = [];
  for (const relation of doc.relations) {
    if (relation.kind !== "reports") continue;
    const ends = ports.get(relation.id);
    const link = buildLinkPath(
      doc,
      cards,
      relation,
      layout.obstacles,
      undefined,
      layout.viaObstacles,
      0,
      ends ? { from: ends.from, to: ends.to } : undefined,
      // Здесь батчевый проход не работает — нужна полная геометрия.
      false,
    );
    if (!link) continue;
    out.push({
      id: link.id,
      d: link.d,
      points: link.points,
      dashed: link.dashed,
      width: link.width,
      from: link.from,
      to: link.to,
      ...(relation.via?.length ? { via: relation.via } : {}),
      fromId: relation.from,
      toId: relation.to,
      shape: link.shape,
    });
  }
  return out;
}

/** Пересчёт геометрии одной связи по текущему документу — для предпросмотра драга. */
export function computeLink(
  doc: PowerMapDoc,
  layout: LayoutResult,
  relation: Relation,
  theme?: Theme,
): LinkPath | null {
  const cards = new Map(layout.cards.map((c) => [c.id, c]));
  const ports = portsForCards(doc, cards);
  const ends = ports.get(relation.id);
  const link = buildLinkPath(
    doc,
    cards,
    relation,
    layout.obstacles,
    theme,
    layout.viaObstacles,
    0,
    ends ? { from: ends.from, to: ends.to } : undefined,
  );
  if (!link) return null;
  if ((link.shape === "elbow" || link.shape === "curve") && ends) {
    applyEchelonElbows([link], layout.cards, layout.frames, new Map([[relation.id, ends]]));
  }
  return link;
}

/** Старое имя для кривых влияния: оставлено для совместимости вызовов. */
export function computeInfluence(
  doc: PowerMapDoc,
  layout: LayoutResult,
  relation: Relation,
  theme?: Theme,
): LinkPath | null {
  return computeLink(doc, layout, relation, theme);
}

/** Плашка «⋯ N» внизу рамки: клик раскрывает следующий уровень. */
function levelMarkers(
  collapsed: Map<string, { hidden: number; level: number }>,
  frames: TeamFrame[],
): LevelMarker[] {
  if (collapsed.size === 0) return [];
  const out: LevelMarker[] = [];
  for (const frame of frames) {
    const c = collapsed.get(frame.id);
    if (!c) continue;
    const width = 44;
    const height = 22;
    out.push({
      teamId: frame.id,
      x: Math.round(frame.x + (frame.width - width) / 2),
      y: Math.round(frame.y + frame.height - height - 8),
      width,
      height,
      hidden: c.hidden,
    });
  }
  return out;
}

export function computeLayout(doc: PowerMapDoc, theme?: Theme, view: CardView = "full"): LayoutResult {
  const { hidden, collapsed } = levelState(doc);
  if (hidden.size) {
    // Свёрнутые карточки не участвуют ни в раскладке, ни в связях: иначе под них
    // резервируется место и структура «не сворачивается».
    const positions: PowerMapDoc["positions"] = {};
    for (const [id, p] of Object.entries(doc.positions)) if (!hidden.has(id)) positions[id] = p;
    doc = {
      ...doc,
      people: doc.people.filter((p) => !hidden.has(p.id)),
      relations: doc.relations.filter((r) => !hidden.has(r.from) && !hidden.has(r.to)),
      positions,
    };
  }
  const people = doc.people;
  const reportEdges = doc.relations
    .filter((r) => r.kind === "reports" && r.from !== r.to)
    .map((r) => ({ from: r.from, to: r.to, style: (doc.reportsStyle === "solid" ? "solid" : "dotted") as
      | "solid"
      | "dotted" }));

  const measured = new Map<string, CardMeasure>(
    people.map((p) => [p.id, measureCard(p, view, 0, doc.strip)]),
  );
  const layoutTree = () =>
    layoutOrgTree(
      people,
      reportEdges,
      true,
      null,
      (p) => measured.get(p.id) ?? measureCard(p, view, 0, doc.strip),
      ROW_GAP,
    ).placed;

  let placed = layoutTree();
  // Второй проход полного вида: поле counterpart выравнивается по самому
  // высокому в ряду, иначе карточки одного ряда выглядят рвано (как в code2graph).
  if (view === "full" && placed.length > 0) {
    const rowBand = new Map<string, number>();
    for (const pl of placed) {
      const key = String(Math.round(pl.y));
      rowBand.set(key, Math.max(rowBand.get(key) ?? 0, measured.get(pl.node.id)?.band ?? 0));
    }
    let dirty = false;
    for (const pl of placed) {
      const own = measured.get(pl.node.id);
      const target = rowBand.get(String(Math.round(pl.y))) ?? 0;
      if (own && target > own.band) {
        measured.set(pl.node.id, measureCard(pl.node, view, target, doc.strip));
        dirty = true;
      }
    }
    if (dirty) placed = layoutTree();
  }

  const minDepth = placed.reduce((m, pl) => Math.min(m, pl.depth), Number.POSITIVE_INFINITY);
  const cards: PlacedCard[] = placed.map((pl: PlacedTreeNode<Person>) => {
    const pin = doc.positions[pl.node.id];
    return {
      id: pl.node.id,
      person: pl.node,
      x: pin ? pin.x : pl.x,
      y: pin ? pin.y : pl.y,
      width: pl.width,
      height: pl.height,
      depth: Number.isFinite(minDepth) ? pl.depth - minDepth : 0,
      pinned: pin?.pinned === true,
    };
  });

  // Ручная правка приоритетнее авторазноса: двинул карточку — команды остаются как есть.
  const hasPins = Object.keys(doc.positions).length > 0;
  const { cards: placedCards, frames } = hasPins
    ? { cards, frames: computeTeamFrames(doc, cards, theme) }
    : separateTeamBlocks(doc, cards, theme);

  // Рамка команды выходит вверх и влево за карточку (отступ + заголовок), поэтому за карточку (отступ + заголовок), поэтому
  // содержимое может начинаться с отрицательных координат. Карточки не двигаем —
  // иначе перетаскивание теряет точность; холст и экспорт начинаются с origin.
  const minX = Math.min(0, ...placedCards.map((c) => c.x), ...frames.map((f) => f.x));
  const minY = Math.min(0, ...placedCards.map((c) => c.y), ...frames.map((f) => f.y));

  const shifted = new Map(placedCards.map((c) => [c.id, c]));
  const elbows = reportingElbowRoutes(
    placed.map((pl) => ({
      ...pl,
      x: shifted.get(pl.node.id)?.x ?? doc.positions[pl.node.id]?.x ?? pl.x,
      y: shifted.get(pl.node.id)?.y ?? doc.positions[pl.node.id]?.y ?? pl.y,
    })),
    reportEdges,
    0,
    0,
  );

  const byId = new Map(placedCards.map((c) => [c.id, c]));
  const obstacles = linkObstacles(placedCards, frames);
  const viaObstacles = linkObstacles(placedCards, frames, VIA_GAP);
  const ports = portsForCards(doc, byId);
  const links: LinkPath[] = [];
  for (const r of doc.relations) {
    const ends = ports.get(r.id);
    const link = buildLinkPath(
      doc,
      byId,
      r,
      obstacles,
      theme,
      viaObstacles,
      0,
      ends ? { from: ends.from, to: ends.to } : undefined,
      Boolean(ends) && r.line !== "straight",
    );
    if (link) links.push(link);
  }
  // Ломаные — эшелоны между карточками (мин. секций, без наложения).
  const avoidIds = new Set<string>();
  const echelonIds = applyEchelonElbows(links, placedCards, frames, ports, avoidIds);
  if (process.env.PM_DBG) {
    const l = links.find((x) => x.id === "rep:n1->n3");
    console.log("DBG after echelons:", l && JSON.stringify({ from: l.from, to: l.to, pts: l.points }));
  }
  beautifyLinks(links, placedCards, frames, echelonIds);
  if (process.env.PM_DBG) {
    const l = links.find((x) => x.id === "rep:n1->n3");
    console.log("DBG after beautify:", l && JSON.stringify({ from: l.from, to: l.to }));
  }
  nudgeInfluenceOffReportBuses(links);
  if (process.env.PM_DBG) {
    const l = links.find((x) => x.id === "rep:n1->n3");
    console.log("DBG after nudge:", l && JSON.stringify({ from: l.from, to: l.to, pts: l.points }));
  }
  // Последнее слово за геометрией: lanes/nudge могли снова свести полки.
  // Доводим остаточные наложения до нуля сдвигом на свободный эшелон.
  const routedLinks = links.filter((l) => l.shape !== "straight");
  // Маршруты libavoid уже обошли карточки и не наложены — пост-фиксы их только портят.
  const fixable = routedLinks.filter((l) => !avoidIds.has(l.id));
  // Страховка: путь не должен проходить сквозь карточку (пятачки у концов не трогаем).
  const cardFix = new Map(fixable.map((l) => [l.id, l.points]));
  fixCardCrossings(
    cardFix,
    fixable.map((l) => l.id),
    placedCards,
  );
  for (const link of routedLinks) {
    const next = cardFix.get(link.id);
    if (!next || next === link.points) continue;
    link.points = next;
    link.d = roundedPath(link.points, LINK_CORNER);
  }
  // fixLinkOverlaps разводит коллинеарные совпадения и после libavoid:
  // без него на 06-big60 оставалось 23 наложения (замер 08.12).
  const fixedPaths = fixLinkOverlaps(
    routedLinks.map((l) => ({
      id: l.id,
      points: l.points,
      fromNode: l.relation.from,
      toNode: l.relation.to,
      via: l.relation.via,
    })),
    placedCards,
  );
  if (process.env.PM_DBG) {
    const a = links.find((x) => x.id === "inf:n3->n5:12");
    const b = links.find((x) => x.id === "rep:n4->n14");
    console.log("DBG after fixOverlaps:", JSON.stringify({ inf: a && a.points, rep: b && b.points }));
  }
  if (fixedPaths.size) {
    for (const link of routedLinks) {
      const next = fixedPaths.get(link.id);
      if (!next) continue;
      link.points = next;
      link.d = roundedPath(link.points, LINK_CORNER);
      link.from = { ...link.points[0] };
      link.to = { ...link.points[link.points.length - 1] };
    }
    const foreign = routedLinks.map((l) => l.points);
    for (const link of routedLinks) {
      if (!fixedPaths.has(link.id)) continue;
      if (link.relation.labelAt) {
        link.mid = { x: round(link.relation.labelAt.x), y: round(link.relation.labelAt.y) };
      } else if (link.relation.label) {
        link.mid = labelAnchor(link.points, link.from, link.to, { cards: placedCards, foreign });
      }
    }
  }
  // Требование 08.12: прямая важнее излома. Выпрямляем связи, которым мешает
  // только сдвинутый якорь, затем балансируем сегменты Z-ломаных.
  const straightRoutes = routedLinks.map((l) => ({
    id: l.id,
    kind: l.relation.kind,
    shape: l.shape,
    points: l.points,
    fromId: l.relation.from,
    toId: l.relation.to,
    via: l.relation.via,
  }));
  const straightCards = placedCards.map((c) => ({
    id: c.id,
    x: c.x,
    y: c.y,
    width: c.width,
    height: c.height,
  }));
  const runs = collapseRuns(straightRoutes);
  const geomChanged = straightenLinks(straightRoutes, straightCards);
  if (process.env.PM_DBG) {
    const a = links.find((x) => x.id === "inf:n3->n5:12");
    const b = links.find((x) => x.id === "rep:n4->n14");
    console.log("DBG after balance:", JSON.stringify({ inf: a && a.points, rep: b && b.points }));
  }
  const balanced = balanceDoglegs(straightRoutes, straightCards);
  if (geomChanged + balanced + runs > 0) {
    const foreign = routedLinks.map((l) => l.points);
    for (const link of routedLinks) {
      link.d = roundedPath(link.points, LINK_CORNER);
      link.from = { ...link.points[0] };
      link.to = { ...link.points[link.points.length - 1] };
      if (link.relation.labelAt) {
        link.mid = { x: round(link.relation.labelAt.x), y: round(link.relation.labelAt.y) };
      } else if (link.relation.label) {
        link.mid = labelAnchor(link.points, link.from, link.to, { cards: placedCards, foreign });
      }
    }
  }

  // После post-фиксов (balanceDoglegs может двинуть шину reports) — повторный
  // nudge: влияние могло снова лечь на шину.
  nudgeInfluenceOffReportBuses(
    links,
    placedCards.map((c) => ({ id: c.id, x: c.x, y: c.y, width: c.width, height: c.height })),
  );
  const influences = links.filter((l) => l.relation.kind === "influence");

  const maxX = placedCards.concat(frames as never).reduce((m, c) => Math.max(m, c.x + c.width), 0);
  const maxY = placedCards.concat(frames as never).reduce((m, c) => Math.max(m, c.y + c.height), 0);

  return {
    cards: placedCards,
    width: maxX - minX,
    height: maxY - minY,
    elbows,
    influences,
    links,
    obstacles,
    viaObstacles,
    frames,
    markers: levelMarkers(collapsed, frames),
    origin: { x: minX, y: minY },
  };
}

export const FRAME_PAD = 18;
/** Запас сверху под подпись команды — карточки ниже этой полосы (BL-151). */
export const FRAME_HEADER = 20;
/** Baseline подписи внутри запасной полосы (11px шрифт). */
export const FRAME_LABEL_BASELINE = 14;

/** Y baseline подписи рамки — внутри FRAME_HEADER, не над кромкой. */
export function frameLabelBaseline(frameY: number): number {
  return frameY + FRAME_LABEL_BASELINE;
}

/** Команда и все вложенные в неё (порядок: корень, затем потомки). */
export function teamSubtreeIds(
  teams: ReadonlyArray<{ id: string; parent?: string }>,
  rootId: string,
): string[] {
  const out = [rootId];
  for (let i = 0; i < out.length; i += 1) {
    for (const t of teams) {
      if (t.parent === out[i] && !out.includes(t.id)) out.push(t.id);
    }
  }
  return out;
}

/**
 * Рамки команд: bbox прямых участников и рамок вложенных групп + отступ/заголовок.
 * Родитель охватывает детей — при смене parent/team старая и новая группа пересчитываются.
 */
export function computeTeamFrames(doc: PowerMapDoc, cards: PlacedCard[], theme?: Theme): TeamFrame[] {
  if (doc.teams.length === 0) return [];

  const childrenOf = new Map<string, string[]>();
  for (const t of doc.teams) {
    if (!t.parent) continue;
    childrenOf.set(t.parent, [...(childrenOf.get(t.parent) ?? []), t.id]);
  }

  const byId = new Map<string, TeamFrame>();
  const visiting = new Set<string>();

  const build = (teamId: string): TeamFrame | null => {
    const cached = byId.get(teamId);
    if (cached) return cached;
    if (visiting.has(teamId)) return null;
    visiting.add(teamId);

    const team = doc.teams.find((t) => t.id === teamId);
    if (!team) {
      visiting.delete(teamId);
      return null;
    }

    const members = cards.filter((c) => c.person.team === teamId);
    const childFrames = (childrenOf.get(teamId) ?? [])
      .map((id) => build(id))
      .filter((f): f is TeamFrame => f !== null);

    if (members.length === 0 && childFrames.length === 0) {
      visiting.delete(teamId);
      return null;
    }

    let left = Number.POSITIVE_INFINITY;
    let top = Number.POSITIVE_INFINITY;
    let right = Number.NEGATIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    for (const c of members) {
      left = Math.min(left, c.x);
      top = Math.min(top, c.y);
      right = Math.max(right, c.x + c.width);
      bottom = Math.max(bottom, c.y + c.height);
    }
    // Вложенные рамки уже с отступом — родитель оборачивает их ещё одним слоем.
    for (const f of childFrames) {
      left = Math.min(left, f.x);
      top = Math.min(top, f.y);
      right = Math.max(right, f.x + f.width);
      bottom = Math.max(bottom, f.y + f.height);
    }

    const frame: TeamFrame = {
      id: team.id,
      label: team.label ?? team.id,
      x: left - FRAME_PAD,
      y: top - FRAME_PAD - FRAME_HEADER,
      width: right - left + 2 * FRAME_PAD,
      height: bottom - top + 2 * FRAME_PAD + FRAME_HEADER,
      fill: (theme?.name !== "mono" && team.fill) || theme?.frameFill || "#f6f8fa",
      stroke: (theme?.name !== "mono" && team.stroke) || theme?.frameStroke || "#d0d7de",
    };
    byId.set(teamId, frame);
    visiting.delete(teamId);
    return frame;
  };

  for (const team of doc.teams) build(team.id);
  // Вложенные команды рисуем поверх внешних: сортировка по площади, большие первыми.
  return [...byId.values()].sort((a, b) => b.width * b.height - a.width * a.height);
}

const FRAME_GAP = 16;
/** Разнос не должен раздувать карту: команды перемешаны деревом, и полное разнесение растягивает
 *  полотно пропорционально числу команд. Если рост площади больше порога — оставляем как есть. */
const MAX_AREA_GROWTH = 1.6;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function boundsArea(boxes: Rect[]): number {
  if (boxes.length === 0) return 0;
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return (right - left) * (bottom - top);
}

function overlaps(a: Rect, b: Rect): boolean {
  const dx = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const dy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return dx > 0 && dy > 0;
}

/** Минимальный сдвиг, выводящий box из other с зазором: куда ближе — туда и уезжаем. */
function escapeShift(box: Rect, other: Rect, gap: number): { dx: number; dy: number } {
  const right = other.x + other.width - box.x + gap;
  const left = box.x + box.width - other.x + gap;
  const down = other.y + other.height - box.y + gap;
  const up = box.y + box.height - other.y + gap;
  const options: { dx: number; dy: number }[] = [
    { dx: right, dy: 0 },
    { dx: -left, dy: 0 },
    { dx: 0, dy: down },
    { dx: 0, dy: -up },
  ];
  return options.reduce((best, o) =>
    Math.abs(o.dx) + Math.abs(o.dy) < Math.abs(best.dx) + Math.abs(best.dy) ? o : best,
  );
}

/**
 * Разносит рамки пересекающихся команд, сдвигая участников команды целым блоком.
 * Рамки идут от большой к меньшей: крупная структура остаётся на месте, мелкая отъезжает
 * по оси минимального перекрытия. Возвращает карточки с новыми координатами и рамки.
 */
export function separateTeamBlocks(
  doc: PowerMapDoc,
  cards: PlacedCard[],
  theme?: Theme,
): { cards: PlacedCard[]; frames: TeamFrame[] } {
  const frames = computeTeamFrames(doc, cards, theme);
  if (frames.length < 2) return { cards, frames };

  const byId = new Map(cards.map((c) => [c.id, { ...c }]));
  const moved = new Set<string>();
  const placed: Rect[] = [];

  // frames уже отсортированы по площади: большие первыми.
  for (const frame of frames) {
    if (moved.has(frame.id)) continue; // уехала вместе с родительской командой
    // Команда и вложенные: двигаются одним блоком, иначе вложенность рвётся.
    const group = new Set(teamSubtreeIds(doc.teams, frame.id));
    const box: Rect = { x: frame.x, y: frame.y, width: frame.width, height: frame.height };

    // Сдвиг от одной рамки может увести блок в другую — повторяем до устойчивого положения.
    for (let guard = 0; guard < 12; guard += 1) {
      const other = placed.find((p) => overlaps(box, p));
      if (!other) break;
      const shift = escapeShift(box, other, FRAME_GAP);
      box.x += shift.dx;
      box.y += shift.dy;
      for (const c of byId.values()) {
        if (!c.person.team || !group.has(c.person.team)) continue;
        c.x += shift.dx;
        c.y += shift.dy;
      }
    }

    for (const id of group) moved.add(id);
    placed.push(box);
  }

  const next = cards.map((c) => byId.get(c.id) ?? c);
  if (boundsArea(placed) > boundsArea(frames) * MAX_AREA_GROWTH) {
    // Разнос раздул бы карту сильнее порога — перекрытие терпим: лучше, чем полотно в N экранов.
    return { cards, frames };
  }
  return { cards: next, frames: computeTeamFrames(doc, next, theme) };
}

/** Пересчитать координаты карточек после перетаскивания, не трогая раскладку дерева. */
/** Убрать ручную позицию: карточка возвращается к авто-раскладке. */
export function withUnpinned(doc: PowerMapDoc, id: string): PowerMapDoc {
  if (!(id in doc.positions)) return doc;
  const positions = { ...doc.positions };
  delete positions[id];
  return { ...doc, positions };
}

/**
 * Сдвиг via/labelAt при переносе концов связи.
 * Оба конца с одним δ → δ; один конец → его δ; разные δ → среднее.
 */
export function linkGeometryDelta(
  fromDelta: { dx: number; dy: number } | null,
  toDelta: { dx: number; dy: number } | null,
): { dx: number; dy: number } | null {
  if (fromDelta && toDelta) {
    if (fromDelta.dx === toDelta.dx && fromDelta.dy === toDelta.dy) return fromDelta;
    return {
      dx: Math.round((fromDelta.dx + toDelta.dx) / 2),
      dy: Math.round((fromDelta.dy + toDelta.dy) / 2),
    };
  }
  return fromDelta ?? toDelta;
}

function shiftRelationGeometry(
  relation: Relation,
  fromDelta: { dx: number; dy: number } | null,
  toDelta: { dx: number; dy: number } | null,
): Relation {
  let next = relation;
  if (fromDelta && next.fromSide && next.fromAlong !== undefined) {
    next = {
      ...next,
      fromAlong: shiftAlong(next.fromSide, next.fromAlong, fromDelta.dx, fromDelta.dy),
    };
  }
  if (toDelta && next.toSide && next.toAlong !== undefined) {
    next = {
      ...next,
      toAlong: shiftAlong(next.toSide, next.toAlong, toDelta.dx, toDelta.dy),
    };
  }
  const geo = linkGeometryDelta(fromDelta, toDelta);
  if (!geo || (!geo.dx && !geo.dy)) return next;
  if (next.via?.length) {
    next = {
      ...next,
      via: next.via.map((p) => ({
        x: Math.round(p.x + geo.dx),
        y: Math.round(p.y + geo.dy),
      })),
    };
  }
  if (next.labelAt) {
    next = {
      ...next,
      labelAt: {
        x: Math.round(next.labelAt.x + geo.dx),
        y: Math.round(next.labelAt.y + geo.dy),
      },
    };
  }
  return next;
}

/**
 * Закрепить несколько карточек одним проходом: via/labelAt сдвигаются один раз
 * (не на каждый конец), along — по своей карточке.
 */
export function withPinnedMany(
  doc: PowerMapDoc,
  moves: readonly { id: string; x: number; y: number; prev?: { x: number; y: number } }[],
): PowerMapDoc {
  if (!moves.length) return doc;
  const deltas = new Map<string, { dx: number; dy: number }>();
  const positions = { ...doc.positions };
  for (const m of moves) {
    const nx = Math.round(m.x);
    const ny = Math.round(m.y);
    positions[m.id] = { x: nx, y: ny, pinned: true as const };
    const dx = m.prev ? nx - Math.round(m.prev.x) : 0;
    const dy = m.prev ? ny - Math.round(m.prev.y) : 0;
    if (dx || dy) deltas.set(m.id, { dx, dy });
  }
  if (!deltas.size) return { ...doc, positions };
  const relations = doc.relations.map((r) =>
    shiftRelationGeometry(r, deltas.get(r.from) ?? null, deltas.get(r.to) ?? null),
  );
  return { ...doc, positions, relations };
}

/**
 * Закрепить карточку. Если передан prev — сдвигаем along якорей и via/labelAt
 * связей этой карточки, чтобы изгибы ехали вместе с ней.
 */
export function withPinned(
  doc: PowerMapDoc,
  id: string,
  x: number,
  y: number,
  prev?: { x: number; y: number },
): PowerMapDoc {
  return withPinnedMany(doc, [{ id, x, y, prev }]);
}
