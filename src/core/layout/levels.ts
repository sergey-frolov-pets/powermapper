/**
 * Свёрнутые уровни групп (BL-167).
 *
 * Оргструктура внутри группы — это ветка связей `reports`, корень которой не
 * имеет руководителя среди участников этой же группы. У группы может быть
 * несколько таких корней: это и есть «несколько структур в одной рамке».
 *
 * Глубина считается от корня структуры, а не от корня всей карты: срез уровня
 * у группы не зависит от того, насколько глубоко она вложена в общее дерево.
 */
import type { PowerMapDoc } from "@/core/model/doc";

export interface CollapsedTeam {
  /** Сколько участников скрыто срезом. */
  hidden: number;
  /** Видимая глубина: карточки с глубиной больше не рисуются. */
  level: number;
}

export interface LevelState {
  /** Карточки, которые не должны попасть в раскладку. */
  hidden: Set<string>;
  /** Глубина участника внутри своей группы (для всех, у кого есть группа). */
  depth: Map<string, number>;
  /** Группы со срезом: только те, где реально что-то скрыто. */
  collapsed: Map<string, CollapsedTeam>;
}

/** Глубина участников группы от корней её структур. */
export function teamDepths(doc: PowerMapDoc, teamId: string): Map<string, number> {
  const members = doc.people.filter((p) => p.team === teamId);
  const memberIds = new Set(members.map((p) => p.id));
  const children = new Map<string, string[]>();
  const hasParent = new Set<string>();
  for (const r of doc.relations) {
    if (r.kind !== "reports") continue;
    if (!memberIds.has(r.from) || !memberIds.has(r.to) || r.from === r.to) continue;
    const list = children.get(r.from) ?? [];
    list.push(r.to);
    children.set(r.from, list);
    hasParent.add(r.to);
  }
  const depth = new Map<string, number>();
  const queue: string[] = [];
  for (const p of members) {
    if (!hasParent.has(p.id)) {
      depth.set(p.id, 0);
      queue.push(p.id);
    }
  }
  // Цикл без корня: считаем корнем первого участника, иначе карточки повиснут без глубины.
  if (queue.length === 0 && members.length > 0) {
    depth.set(members[0].id, 0);
    queue.push(members[0].id);
  }
  for (let i = 0; i < queue.length; i += 1) {
    const id = queue[i];
    const d = depth.get(id) ?? 0;
    for (const child of children.get(id) ?? []) {
      if (depth.has(child)) continue;
      depth.set(child, d + 1);
      queue.push(child);
    }
  }
  return depth;
}

/** Что скрыто срезом уровней и на какой глубине находятся участники. */
export function levelState(doc: PowerMapDoc): LevelState {
  const hidden = new Set<string>();
  const depthAll = new Map<string, number>();
  const collapsed = new Map<string, CollapsedTeam>();
  for (const team of doc.teams) {
    const depth = teamDepths(doc, team.id);
    for (const [id, d] of depth) depthAll.set(id, d);
    const level = team.levels;
    if (level === undefined) continue;
    if (level < 0) continue;
    let count = 0;
    for (const [id, d] of depth) {
      if (d <= level) continue;
      hidden.add(id);
      count += 1;
    }
    if (count > 0) collapsed.set(team.id, { hidden: count, level });
  }
  return { hidden, depth: depthAll, collapsed };
}

/** Потомки карточки по связям подчинения внутри группы — для переноса структуры целиком. */
export function subtreeIds(doc: PowerMapDoc, rootId: string, teamId?: string): string[] {
  const teamOf = new Map(doc.people.map((p) => [p.id, p.team]));
  const children = new Map<string, string[]>();
  for (const r of doc.relations) {
    if (r.kind !== "reports" || r.from === r.to) continue;
    if (teamId && teamOf.get(r.to) !== teamId) continue;
    const list = children.get(r.from) ?? [];
    list.push(r.to);
    children.set(r.from, list);
  }
  const out: string[] = [];
  const seen = new Set<string>([rootId]);
  const queue = [rootId];
  while (queue.length) {
    const id = queue.shift() as string;
    for (const child of children.get(id) ?? []) {
      if (seen.has(child)) continue;
      seen.add(child);
      out.push(child);
      queue.push(child);
    }
  }
  return out;
}
