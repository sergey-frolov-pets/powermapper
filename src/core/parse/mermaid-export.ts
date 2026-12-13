import type { PowerMapDoc, Person, Relation } from "@/core/model/doc";
import { relationBothWays } from "@/core/model/arrows";
import { sanitizePhotoHref } from "@/vendor/code2graph/engines/avatar";
import { stripIsDefault } from "@/core/model/strip";

type Position = { x: number; y: number; pinned?: boolean };

const ATTR_ORDER = ["role", "influence", "action", "attitude", "counterpart", "gender", "team"] as const;

function attr(person: Person, key: (typeof ATTR_ORDER)[number]): string | null {
  const value = person[key];
  if (value === undefined || value === "") return null;
  return `${key}=${value}`;
}

/** Координата без экспоненты: 640.5 → «640.5», 640 → «640». */
function coord(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** Ссылка на фото для текста: сначала photoUrl, потом уменьшенный снимок из документа. */
function photoRef(doc: PowerMapDoc, p: Person): string | null {
  if (p.photoUrl) {
    const safe = sanitizePhotoHref(p.photoUrl);
    if (safe) return safe;
  }
  if (p.photo) {
    const dataUrl = doc.assets[p.photo.assetId]?.dataUrl;
    if (dataUrl) return sanitizePhotoHref(dataUrl);
  }
  return null;
}

function personLine(
  doc: PowerMapDoc,
  p: Person,
  pos: Position | undefined,
  coords: boolean,
): string {
  const head = p.title ? `${p.id} [${p.name}|${p.title}]` : `${p.id} [${p.name}]`;
  const attrs = ATTR_ORDER.map((k) => attr(p, k)).filter(Boolean);
  const photo = photoRef(doc, p);
  // data:image содержит запятые и точки с запятой — кавычки обязательны.
  if (photo) attrs.push(`photo="${photo.replace(/"/g, '\\"')}"`);
  if (p.avatar === false) attrs.push("avatar=off");
  if (coords && pos) {
    attrs.push(`x=${coord(pos.x)}`, `y=${coord(pos.y)}`);
    if (pos.pinned === false) attrs.push("pin=0");
  }
  return [head, ...attrs].join(" ");
}

function quoteLabel(text: string): string {
  return /[\s"]/.test(text) ? `"${text.replace(/"/g, '\\"')}"` : text;
}

function routeAttrs(r: Relation): string[] {
  const tail: string[] = [];
  // Ручные настройки трассы — только когда заданы (профиль BL-144).
  if (r.line) tail.push(`line=${r.line}`);
  if (r.via?.length) tail.push(`via=${r.via.map((p) => `${coord(p.x)},${coord(p.y)}`).join(";")}`);
  if (r.fromSide) tail.push(`fromSide=${r.fromSide}`);
  if (r.toSide) tail.push(`toSide=${r.toSide}`);
  if (r.fromAlong !== undefined) tail.push(`fromAlong=${coord(r.fromAlong)}`);
  if (r.toAlong !== undefined) tail.push(`toAlong=${coord(r.toAlong)}`);
  if (r.labelAt) tail.push(`labelAt=${coord(r.labelAt.x)},${coord(r.labelAt.y)}`);
  return tail;
}

function relationLine(doc: PowerMapDoc, r: Relation): string {
  if (r.kind === "reports") {
    // Стиль подчинения — общий на карте (reports style=…), не на связи (схема 2).
    const tail = routeAttrs(r);
    return `${r.from} -> ${r.to}${tail.length ? " " + tail.join(" ") : ""}`;
  }
  const name = r.linkType ?? "supporter";
  const arrow = relationBothWays(r, doc) ? `<-${name}->` : `-${name}->`;
  const tail: string[] = [];
  if (r.label) tail.push(`label=${quoteLabel(r.label)}`);
  tail.push(...routeAttrs(r));
  return `${r.from} ${arrow} ${r.to}${tail.length ? " " + tail.join(" ") : ""}`;
}

export interface ExportOptions {
  /**
   * Писать ручные позиции (`x=`/`y=`/`pin=0`). По умолчанию выключено: файл остаётся
   * совместимым с движками, которые этих атрибутов ещё не знают (профиль BL-144).
   */
  coordinates?: boolean;
}

/**
 * Документ → текст Mermaid. С `coordinates: true` добавляет ручные позиции карточек,
 * чтобы раскладка пережила обратный разбор.
 */
export interface SceneCard {
  id: string;
  x: number;
  y: number;
  pinned: boolean;
}

/**
 * Текст сцены с холста: у каждой видимой карточки `x`/`y`.
 * Иначе буфер в Code2Graph заново раскладывает карту, а якоря связей остаются
 * в старых координатах.
 */
export function exportSceneMermaid(doc: PowerMapDoc, cards: readonly SceneCard[]): string {
  const positions: PowerMapDoc["positions"] = { ...doc.positions };
  for (const card of cards) {
    const pinned = doc.positions[card.id]?.pinned === true || card.pinned;
    positions[card.id] = pinned
      ? { x: card.x, y: card.y, pinned: true }
      : { x: card.x, y: card.y, pinned: false };
  }
  return exportMermaid({ ...doc, positions }, { coordinates: true });
}

export function exportMermaid(doc: PowerMapDoc, options: ExportOptions = {}): string {
  const coords = options.coordinates === true;
  const lines: string[] = ["powermap"];
  if (doc.meta.title) lines.push(`title ${doc.meta.title}`);
  if (doc.meta.company) lines.push(`company ${doc.meta.company}`);
  lines.push(`legend ${doc.legend.on ? "on" : "off"}`);
  if (doc.comms) lines.push("comms on");
  if (doc.reportsStyle && doc.reportsStyle !== "solid") lines.push(`reports style=${doc.reportsStyle}`);
  if (doc.meta.author) lines.push(`author ${doc.meta.author}`);
  if (doc.meta.version) lines.push(`version ${doc.meta.version}`);
  if (doc.meta.description) lines.push(`description ${doc.meta.description}`);
  // Полоса свойств пишется только когда отличается от code2graph: чистый файл
  // остаётся совместимым с движками, которые директиву `strip` ещё не знают.
  if (!stripIsDefault(doc.strip)) {
    lines.push(`strip counterpart ${doc.strip.counterpart ? "on" : "off"}`);
    for (const section of doc.strip.sections) {
      lines.push(`strip section ${JSON.stringify(section)}`);
    }
  }
  for (const t of doc.teams) {
    const parts = [`team ${t.id}`, t.label ? `"${t.label}"` : ""];
    if (t.parent) parts.push(`parent=${t.parent}`);
    if (t.fill) parts.push(`fill=${t.fill}`);
    if (t.stroke) parts.push(`stroke=${t.stroke}`);
    if (t.style) parts.push(`style=${t.style}`);
    lines.push(parts.filter(Boolean).join(" "));
  }
  for (const l of doc.linkStyles) {
    lines.push(`link ${l.name} color=${l.color} style=${l.style} label=${l.label} width=${l.width}`);
  }
  for (const p of doc.people) lines.push(personLine(doc, p, doc.positions[p.id], coords));
  for (const r of doc.relations) lines.push(relationLine(doc, r));
  return lines.join("\n") + "\n";
}
