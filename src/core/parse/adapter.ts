import { parsePowermap, type PowerModel, type PowerPerson } from "@/vendor/code2graph/engines/powermap";
import type { ExtParseError } from "@/vendor/code2graph/types";
import { stripSchema, stripSectionSchema, type Strip } from "@/core/model/strip";
import {
  docSchema,
  newDoc,
  newDocId,
  type LinkStyleDef,
  type Person,
  type PowerMapDoc,
  type Relation,
} from "@/core/model/doc";
import { strokeSchema } from "@/core/model/doc";

export interface ParseOutcome {
  ok: boolean;
  doc?: PowerMapDoc;
  errors: ExtParseError[];
}

type EdgeLine = NonNullable<Relation["line"]>;
type Point = { x: number; y: number };

type EdgeSide = NonNullable<Relation["fromSide"]>;

interface EdgeExtra {
  line?: EdgeLine;
  via?: Point[];
  fromSide?: EdgeSide;
  toSide?: EdgeSide;
  fromAlong?: number;
  toAlong?: number;
  /** Сдвинутая вручную подпись: те же координаты, что `relation.labelAt`. */
  labelAt?: Point;
}

const LINE_ATTR_RE = /\sline=(straight|elbow|curve)\b/i;
const VIA_ATTR_RE = /\svia=("[^"]*"|'[^']*'|\S+)/;
const FROM_SIDE_RE = /\sfromSide=(top|bottom|left|right)\b/i;
const TO_SIDE_RE = /\stoSide=(top|bottom|left|right)\b/i;
const FROM_ALONG_RE = /\sfromAlong=(-?\d+(?:\.\d+)?)\b/i;
const TO_ALONG_RE = /\stoAlong=(-?\d+(?:\.\d+)?)\b/i;
const LABEL_AT_RE = /\slabelAt=("?)(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\1/i;
/** Стрелка со своим именем: `A -enemy-> B` и `A <-enemy-> B`. */
const NAMED_EDGE_RE = /^(.*?)\s+-\s*[\p{L}][\p{L}\p{N}_-]*\s*->\s*(.+)$/u;
const NAMED_BOTH_RE = /^(.*?)\s+<-\s*[\p{L}][\p{L}\p{N}_-]*\s*->\s*(.+)$/u;
const TRAILING_LABEL_RE = /\slabel=("[^"]*"|'[^']*'|\S+)\s*$/i;
const MAX_VIA_POINTS = 32;
/** Строка полосы свойств: `strip counterpart on` или `strip section {json}`. */
const STRIP_LINE_RE = /^\s*strip\s+(.*)$/;
/** Директивы карты, которые движок не знает: reports style / author / version / description. */
const REPORTS_LINE_RE = /^\s*reports\s+style=(\w+)\s*$/i;
const AUTHOR_LINE_RE = /^\s*author\s+(.+)$/;
const VERSION_LINE_RE = /^\s*version\s+(.+)$/;
const DESCRIPTION_LINE_RE = /^\s*description\s+(.+)$/;

/** Снимает директивы карты до разбора движком; возвращает то, что нашёл. */
function extractMapDirectives(source: string): {
  text: string;
  reportsStyle?: string;
  author?: string;
  version?: string;
  description?: string;
} {
  let reportsStyle: string | undefined;
  let author: string | undefined;
  let version: string | undefined;
  let description: string | undefined;
  const kept: string[] = [];
  for (const line of source.split("\n")) {
    const m1 = REPORTS_LINE_RE.exec(line);
    if (m1) {
      reportsStyle = m1[1]!.toLowerCase();
      continue;
    }
    const m2 = AUTHOR_LINE_RE.exec(line);
    if (m2) {
      author = unquoteToken(m2[1]!);
      continue;
    }
    const m3 = VERSION_LINE_RE.exec(line);
    if (m3) {
      version = unquoteToken(m3[1]!);
      continue;
    }
    const m4 = DESCRIPTION_LINE_RE.exec(line);
    if (m4) {
      description = unquoteToken(m4[1]!);
      continue;
    }
    kept.push(line);
  }
  return {
    text: kept.join("\n"),
    reportsStyle,
    author,
    version,
    description,
  };
}

/**
 * Снимает директивы `strip` до разбора движком: code2graph их не знает и упал бы
 * на неизвестной строке. Битая секция пропускается, остальные остаются.
 */
function extractStrip(source: string): { text: string; strip: Strip | null } {
  let counterpart = true;
  let seen = false;
  const sections: unknown[] = [];
  const kept: string[] = [];
  for (const line of source.split("\n")) {
    const match = STRIP_LINE_RE.exec(line);
    if (!match) {
      kept.push(line);
      continue;
    }
    const body = match[1]!.trim();
    const cp = /^counterpart\s+(on|off)$/i.exec(body);
    if (cp) {
      counterpart = cp[1]!.toLowerCase() === "on";
      seen = true;
      continue;
    }
    if (body.startsWith("section ")) {
      try {
        sections.push(JSON.parse(body.slice("section ".length)));
        seen = true;
      } catch {
        // битый JSON не должен ронять весь файл
      }
      continue;
    }
    // неизвестная директива strip — тоже не отдаём движку
  }
  if (!seen) return { text: source, strip: null };
  const parsed = stripSchema.safeParse({
    counterpart,
    sections: sections.flatMap((item) => {
      const one = stripSectionSchema.safeParse(item);
      return one.success ? [one.data] : [];
    }),
  });
  return { text: kept.join("\n"), strip: parsed.success ? parsed.data : null };
}

function unquoteToken(text: string): string {
  const t = text.trim();
  const quoted =
    t.length > 1 &&
    ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")));
  return quoted ? t.slice(1, -1).replace(/\\(["'])/g, "$1") : t;
}

/** `120,340;210,340` → точки. Битые пары пропускаются, больше 32 точек не берём. */
function parseViaValue(token: string): Point[] {
  const points: Point[] = [];
  for (const chunk of unquoteToken(token).split(";")) {
    const [rawX, rawY] = chunk.split(",");
    if (rawX === undefined || rawY === undefined) continue;
    const x = Number(rawX.trim());
    const y = Number(rawY.trim());
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    points.push({ x, y });
    if (points.length === MAX_VIA_POINTS) break;
  }
  return points;
}

/**
 * Снимает с хвоста стрелки наши атрибуты `line=` и `via=`: движок code2graph их не знает,
 * а имя узла с ними разберёт как мусор. Хвост после снятия остаётся обычным (`label=`).
 */
function takeEdgeExtra(raw: string): { text: string; extra: EdgeExtra | null } {
  let text = raw;
  const extra: EdgeExtra = {};
  const take = (re: RegExp, apply: (m: RegExpExecArray) => void): void => {
    const match = re.exec(text);
    if (!match) return;
    apply(match);
    text = text.slice(0, match.index) + text.slice(match.index + match[0].length);
  };
  take(LINE_ATTR_RE, (m) => {
    extra.line = m[1]!.toLowerCase() as EdgeLine;
  });
  take(VIA_ATTR_RE, (m) => {
    const via = parseViaValue(m[1]!);
    if (via.length) extra.via = via;
  });
  take(FROM_SIDE_RE, (m) => {
    extra.fromSide = m[1]!.toLowerCase() as EdgeSide;
  });
  take(TO_SIDE_RE, (m) => {
    extra.toSide = m[1]!.toLowerCase() as EdgeSide;
  });
  take(FROM_ALONG_RE, (m) => {
    const n = Number(m[1]);
    if (Number.isFinite(n)) extra.fromAlong = n;
  });
  take(TO_ALONG_RE, (m) => {
    const n = Number(m[1]);
    if (Number.isFinite(n)) extra.toAlong = n;
  });
  take(LABEL_AT_RE, (m) => {
    const x = Number(m[2]);
    const y = Number(m[3]);
    if (Number.isFinite(x) && Number.isFinite(y)) extra.labelAt = { x, y };
  });
  if (
    !extra.line &&
    !extra.via &&
    !extra.fromSide &&
    !extra.toSide &&
    extra.fromAlong === undefined &&
    extra.toAlong === undefined &&
    !extra.labelAt
  ) {
    return { text: raw, extra: null };
  }
  return { text: text.replace(/\s{2,}/g, " ").trim(), extra };
}

/** Ключ связи `from->to` по очищенной стрелке, включая подчинение `->` и `-.->`. */
function edgeKey(text: string): string | null {
  const named = NAMED_BOTH_RE.exec(text) ?? NAMED_EDGE_RE.exec(text);
  if (named) {
    const from = unquoteToken(named[1]!);
    const to = unquoteToken(named[2]!.replace(TRAILING_LABEL_RE, "").trim());
    if (!from || !to) return null;
    return `${from}->${to}`;
  }
  const dottedAt = text.indexOf("-.->");
  if (dottedAt >= 0) {
    const from = unquoteToken(text.slice(0, dottedAt));
    const to = unquoteToken(text.slice(dottedAt + 4).replace(TRAILING_LABEL_RE, "").trim());
    if (!from || !to) return null;
    return `${from}->${to}`;
  }
  const solidAt = text.indexOf("->");
  if (solidAt >= 0) {
    const from = unquoteToken(text.slice(0, solidAt));
    const to = unquoteToken(text.slice(solidAt + 2).replace(TRAILING_LABEL_RE, "").trim());
    if (!from || !to) return null;
    return `${from}->${to}`;
  }
  return null;
}

function extractEdgeExtras(source: string): { text: string; extras: Map<string, EdgeExtra[]> } {
  const extras = new Map<string, EdgeExtra[]>();
  const lines = source.split("\n").map((raw) => {
    if (!raw.includes("->")) return raw;
    const { text, extra } = takeEdgeExtra(raw);
    if (!extra) return raw;
    const key = edgeKey(text);
    if (!key) return raw;
    const queue = extras.get(key);
    if (queue) queue.push(extra);
    else extras.set(key, [extra]);
    return text;
  });
  return { text: lines.join("\n"), extras };
}

/** Раздаёт снятые атрибуты связям по порядку: вторая `A -x-> B` получает второй `line=`/`via=`. */
function applyEdgeExtras(doc: PowerMapDoc, extras: Map<string, EdgeExtra[]>): void {
  if (extras.size === 0) return;
  for (const r of doc.relations) {
    const extra = extras.get(`${r.from}->${r.to}`)?.shift();
    if (!extra) continue;
    if (extra.line) r.line = extra.line;
    if (extra.via) r.via = extra.via.map((p) => ({ ...p }));
    if (extra.fromSide) r.fromSide = extra.fromSide;
    if (extra.toSide) r.toSide = extra.toSide;
    if (extra.fromAlong !== undefined) r.fromAlong = extra.fromAlong;
    if (extra.toAlong !== undefined) r.toAlong = extra.toAlong;
    if (extra.labelAt) r.labelAt = { ...extra.labelAt };
  }
}

function codeOf(swatch: { code: string } | undefined): string | undefined {
  return swatch?.code;
}

function toPerson(p: PowerPerson): Person {
  const person: Person = { id: p.id, name: p.name };
  if (p.title) person.title = p.title;
  const role = codeOf(p.role);
  if (role) person.role = role as Person["role"];
  const influence = codeOf(p.influence);
  if (influence) person.influence = influence as Person["influence"];
  const action = codeOf(p.action);
  if (action) person.action = action as Person["action"];
  const attitude = codeOf(p.attitude);
  if (attitude) person.attitude = attitude as Person["attitude"];
  if (p.counterpart && p.counterpart !== "-") person.counterpart = p.counterpart;
  if (p.gender) person.gender = p.gender;
  if (p.team) person.team = p.team;
  if (p.photo) person.photoUrl = p.photo;
  if (p.hideAvatar) person.avatar = false;
  return person;
}

/** PowerModel движка → документ приложения. Ручные позиции переносятся как есть. */
export function fromPowerModel(model: PowerModel, sourceTitle?: string): PowerMapDoc {
  const doc = newDoc();
  doc.meta.title = model.title || sourceTitle || doc.meta.title;
  if (model.company) doc.meta.company = model.company;
  doc.legend.on = model.legend;
  doc.comms = model.comms;
  doc.people = model.people.map(toPerson);

  // Позиции только для известных карточек: id из `x=`/`y=` без узла отбрасываем.
  const known = new Set(doc.people.map((p) => p.id));
  for (const [id, pos] of Object.entries(model.positions ?? {})) {
    if (!known.has(id)) continue;
    doc.positions[id] = { x: pos.x, y: pos.y, ...(pos.pinned === false ? { pinned: false } : {}) };
  }

  const seen = new Set<string>();
  const relations: Relation[] = [];
  for (const r of model.reports) {
    const id = `rep:${r.from}->${r.to}`;
    if (seen.has(id)) continue;
    seen.add(id);
    relations.push({
      id,
      from: r.from,
      to: r.to,
      kind: "reports",
      style: r.style === "dotted" ? "dash" : "solid",
    });
  }
  model.influences.forEach((e, i) => {
    relations.push({
      id: `inf:${e.from}->${e.to}:${i}`,
      from: e.from,
      to: e.to,
      kind: "influence",
      linkType: e.name,
      ...(e.label ? { label: e.label } : {}),
      ...(e.both ? { both: true } : {}),
    });
  });
  doc.relations = relations;

  doc.teams = model.teams.map((t) => ({
    id: t.id,
    label: t.title,
    ...(t.parent ? { parent: t.parent } : {}),
    ...(t.fill ? { fill: t.fill } : {}),
    ...(t.stroke ? { stroke: t.stroke } : {}),
    ...(t.dash ? { style: t.dash } : {}),
    ...(t.strokeWidth !== undefined ? { strokeWidth: t.strokeWidth } : {}),
    radius: t.radius,
    padding: t.padding,
    ...(t.frame === false ? { frame: false } : {}),
  }));

  doc.linkStyles = model.links.map<LinkStyleDef>((l) => ({
    name: l.name,
    color: l.color,
    style: l.style,
    label: l.label,
    width: l.width,
  }));

  return docSchema.parse(doc);
}

export function parseMermaid(source: string): ParseOutcome {
  const dir = extractMapDirectives(source);
  const { text: withoutStrip, strip } = extractStrip(dir.text);
  const { text, extras } = extractEdgeExtras(withoutStrip);
  const res = parsePowermap(text);
  if (!res.ok || !res.value) return { ok: false, errors: res.errors };
  try {
    const doc = fromPowerModel(res.value);
    if (strip) doc.strip = strip;
    applyEdgeExtras(doc, extras);
    if (dir.author) doc.meta.author = dir.author;
    if (dir.version) doc.meta.version = dir.version;
    if (dir.description) doc.meta.description = dir.description;
    if (dir.reportsStyle) {
      const stroke = strokeSchema.safeParse(dir.reportsStyle);
      if (stroke.success) doc.reportsStyle = stroke.data;
    } else {
      // Старые файлы: пунктирное подчинение `-.->` движок кладёт как style=dotted.
      const oldDash = doc.relations.some(
        (r) => r.kind === "reports" && r.style !== undefined && r.style !== "solid",
      );
      if (oldDash) doc.reportsStyle = doc.relations.find(
        (r) => r.kind === "reports" && r.style !== undefined && r.style !== "solid",
      )!.style!;
      doc.relations = doc.relations.map((r) => {
        const { style: _s, width: _w, ...rest } = r;
        return rest as typeof r;
      });
    }
    return { ok: true, doc, errors: [] };
  } catch (e) {
    return {
      ok: false,
      errors: [{ message: e instanceof Error ? e.message : String(e), line: 1, col: 0 }],
    };
  }
}

export { newDocId };
