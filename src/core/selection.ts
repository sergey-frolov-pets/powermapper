import type { PlacedCard, Point, TeamFrame } from "@/core/layout/layout";

/** Что можно выделить: карточку, ребро (связь) или рамку команды. */
export type TargetKind = "card" | "edge" | "team";

export interface Target {
  kind: TargetKind;
  id: string;
}

export interface Selection {
  cards: string[];
  edges: string[];
  teams: string[];
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Ломаная ребра в мировых координатах: по ней считаем попадание и рамку. */
export interface EdgeGeometry {
  id: string;
  points: Point[];
}

export interface HitContext {
  cards: PlacedCard[];
  edges: EdgeGeometry[];
  frames: TeamFrame[];
}

/** Радиус попадания по ребру в мировых единицах (на экране ~7px при 100%). */
export const EDGE_TOLERANCE = 7;

const KEYS: Record<TargetKind, keyof Selection> = {
  card: "cards",
  edge: "edges",
  team: "teams",
};

export function keyOf(kind: TargetKind): keyof Selection {
  return KEYS[kind];
}

export function emptySelection(): Selection {
  return { cards: [], edges: [], teams: [] };
}

export function isSelected(selection: Selection, target: Target): boolean {
  return selection[KEYS[target.kind]].includes(target.id);
}

export function selectionSize(selection: Selection): number {
  return selection.cards.length + selection.edges.length + selection.teams.length;
}

export function isSelectionEmpty(selection: Selection): boolean {
  return selectionSize(selection) === 0;
}

/**
 * Обычный клик по карточке, когда модификатора нет.
 * Уже выбранные карточки копятся: новый id добавляется, повторный клик по группе
 * группу не сбрасывает. Пустое выделение и клик по связи или рамке — как раньше.
 */
export function plainCardClick(selection: Selection, id: string): "add" | "keep" | "replace" {
  if (selection.edges.length || selection.teams.length || !selection.cards.length) return "replace";
  if (selection.cards.includes(id)) return selection.cards.length > 1 ? "keep" : "replace";
  return "add";
}

/** Одиночное выделение: одно попадание, остальное снято. */
export function setSingle(target: Target | null): Selection {
  const next = emptySelection();
  if (!target) return next;
  next[KEYS[target.kind]] = [target.id];
  return next;
}

export function toggleTarget(selection: Selection, target: Target): Selection {
  const key = KEYS[target.kind];
  const list = selection[key];
  return {
    ...selection,
    [key]: list.includes(target.id) ? list.filter((id) => id !== target.id) : [...list, target.id],
  };
}

/** Объединение без дублей — для рамки с Shift. */
export function mergeSelection(a: Selection, b: Selection): Selection {
  return {
    cards: union(a.cards, b.cards),
    edges: union(a.edges, b.edges),
    teams: union(a.teams, b.teams),
  };
}

function union(xs: string[], ys: string[]): string[] {
  const out = [...xs];
  for (const y of ys) if (!out.includes(y)) out.push(y);
  return out;
}

export function normalizeRect(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

export function rectFromPoints(a: Point, b: Point): Rect {
  return normalizeRect(a, b);
}

export function pointInRect(p: Point, r: Rect): boolean {
  return p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}

export function cardRect(card: PlacedCard): Rect {
  return { x: card.x, y: card.y, width: card.width, height: card.height };
}

export function frameRect(frame: TeamFrame): Rect {
  return { x: frame.x, y: frame.y, width: frame.width, height: frame.height };
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function distanceToPolyline(p: Point, points: Point[]): number {
  if (points.length === 0) return Number.POSITIVE_INFINITY;
  if (points.length === 1) return Math.hypot(p.x - points[0].x, p.y - points[0].y);
  let best = Number.POSITIVE_INFINITY;
  for (let i = 1; i < points.length; i += 1) {
    best = Math.min(best, distanceToSegment(p, points[i - 1], points[i]));
  }
  return best;
}

/** Пересечение двух отрезков — нужно для рамки, которая режет ребро пополам. */
function segmentsIntersect(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const d = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = d(b1, b2, a1);
  const d2 = d(b1, b2, a2);
  const d3 = d(a1, a2, b1);
  const d4 = d(a1, a2, b2);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function polylineIntersectsRect(points: Point[], rect: Rect): boolean {
  if (points.length === 0) return false;
  if (points.some((p) => pointInRect(p, rect))) return true;
  const corners: Point[] = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x + rect.width, y: rect.y + rect.height },
    { x: rect.x, y: rect.y + rect.height },
  ];
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    for (let k = 0; k < 4; k += 1) {
      if (segmentsIntersect(a, b, corners[k], corners[(k + 1) % 4])) return true;
    }
  }
  return false;
}

function frameContains(frame: TeamFrame, p: Point): boolean {
  return pointInRect(p, frameRect(frame));
}

/**
 * Что под курсором. Порядок как у слоёв: карточка поверх ребра, ребро поверх рамки;
 * из рамок верхняя — самая маленькая (вложенные команды рисуются поверх внешних).
 */
export function hitTest(ctx: HitContext, p: Point, tolerance = EDGE_TOLERANCE): Target | null {
  for (let i = ctx.cards.length - 1; i >= 0; i -= 1) {
    const card = ctx.cards[i];
    if (pointInRect(p, cardRect(card))) return { kind: "card", id: card.id };
  }

  let nearest: { id: string; distance: number } | null = null;
  for (const edge of ctx.edges) {
    const distance = distanceToPolyline(p, edge.points);
    if (distance <= tolerance && (!nearest || distance < nearest.distance)) {
      nearest = { id: edge.id, distance };
    }
  }
  if (nearest) return { kind: "edge", id: nearest.id };

  let frame: TeamFrame | null = null;
  for (const f of ctx.frames) {
    if (frameContains(f, p)) frame = f;
  }
  return frame ? { kind: "team", id: frame.id } : null;
}

export function targetsInRect(ctx: HitContext, rect: Rect): Selection {
  return {
    cards: ctx.cards.filter((c) => rectsIntersect(cardRect(c), rect)).map((c) => c.id),
    edges: ctx.edges.filter((e) => polylineIntersectsRect(e.points, rect)).map((e) => e.id),
    teams: ctx.frames.filter((f) => rectsIntersect(frameRect(f), rect)).map((f) => f.id),
  };
}

/** Человекочитаемая сводка для строки состояния. */
export function describeSelection(selection: Selection): string {
  const parts: string[] = [];
  if (selection.cards.length) parts.push(plural(selection.cards.length, "карточка", "карточки", "карточек"));
  if (selection.edges.length) parts.push(plural(selection.edges.length, "связь", "связи", "связей"));
  if (selection.teams.length) parts.push(plural(selection.teams.length, "команда", "команды", "команд"));
  return parts.join(", ");
}

function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  const word = mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many;
  return `${n} ${word}`;
}

// ─── Правило «одна группа за раз» ───────────────────────────────────────────

/** Лёгкий вид документа для правил выделения: без импорта тяжёлых типов. */
export interface TeamTreeDoc {
  people: ReadonlyArray<{ id: string; team?: string }>;
  teams: ReadonlyArray<{ id: string; parent?: string }>;
}

/** Цепочка команд от самой карточки к корню: [team, parent, grandparent, …]. */
export function teamChain(doc: TeamTreeDoc, team?: string): string[] {
  const parentOf = new Map(doc.teams.map((t) => [t.id, t.parent]));
  const chain: string[] = [];
  const seen = new Set<string>();
  let cur = team;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    chain.push(cur);
    cur = parentOf.get(cur);
  }
  return chain;
}

/**
 * Две команды совместимы, если это одна и та же команда или одна вложена в другую.
 * Карточки без команды совместимы только между собой.
 */
export function teamsCompatible(doc: TeamTreeDoc, a?: string, b?: string): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const chainA = teamChain(doc, a);
  const chainB = new Set(teamChain(doc, b));
  return chainA.some((id) => chainB.has(id));
}

/**
 * Добивает выделение карточками, не нарушая правило «одна группа за раз».
 * Уже выбранные карточки — якорь: чужие к ним не добавляются.
 * Пустое выделение: якорем становится первая карточка, остальные фильтруются по ней.
 */
export function filterCardsByTeam(
  doc: TeamTreeDoc,
  keep: string[],
  incoming: string[],
): { cards: string[]; dropped: number } {
  const teamOf = new Map(doc.people.map((p) => [p.id, p.team]));
  const cards = keep.slice();
  let dropped = 0;
  for (const id of incoming) {
    if (cards.includes(id)) continue;
    const anchor = cards.length ? teamOf.get(cards[0]) : undefined;
    if (cards.length && !teamsCompatible(doc, anchor, teamOf.get(id))) {
      dropped += 1;
      continue;
    }
    cards.push(id);
  }
  return { cards, dropped };
}

/** Команда-родитель для новой группы: общая команда выделенных карточек. */
export function commonTeam(doc: TeamTreeDoc, cards: string[]): string | undefined {
  const teamOf = new Map(doc.people.map((p) => [p.id, p.team]));
  let common: string | undefined;
  let first = true;
  for (const id of cards) {
    const team = teamOf.get(id);
    if (first) {
      common = team;
      first = false;
      continue;
    }
    if (common === team) continue;
    // Разные команды одной ветки: берём ту, что ближе к корню.
    if (common && team && teamsCompatible(doc, common, team)) {
      const chainCommon = new Set(teamChain(doc, common));
      common = teamChain(doc, team).find((t) => chainCommon.has(t));
      continue;
    }
    return undefined;
  }
  return common;
}
