import type { PowerMapDoc, Person, Relation } from "@/core/model/doc";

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

function personLine(p: Person, pos: Position | undefined, coords: boolean): string {
  const head = p.title ? `${p.id} [${p.name}|${p.title}]` : `${p.id} [${p.name}]`;
  const attrs = ATTR_ORDER.map((k) => attr(p, k)).filter(Boolean);
  if (coords && pos) {
    attrs.push(`x=${coord(pos.x)}`, `y=${coord(pos.y)}`);
    if (pos.pinned === false) attrs.push("pin=0");
  }
  return [head, ...attrs].join(" ");
}

function quoteLabel(text: string): string {
  return /[\s"]/.test(text) ? `"${text.replace(/"/g, '\\"')}"` : text;
}

function relationLine(r: Relation): string {
  if (r.kind === "reports") {
    const arrow = r.style === "dash" || r.style === "dot" || r.style === "dashdot" ? "-.->" : "->";
    return `${r.from} ${arrow} ${r.to}`;
  }
  const name = r.linkType ?? "supporter";
  const arrow = r.both ? `<-${name}->` : `-${name}->`;
  const tail: string[] = [];
  if (r.label) tail.push(`label=${quoteLabel(r.label)}`);
  // Ручные настройки трассы пишем только когда заданы: чистый файл остаётся
  // совместимым с движками, которые `line=`/`via=` ещё не знают (профиль BL-144).
  if (r.line) tail.push(`line=${r.line}`);
  if (r.via?.length) tail.push(`via=${r.via.map((p) => `${coord(p.x)},${coord(p.y)}`).join(";")}`);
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
export function exportMermaid(doc: PowerMapDoc, options: ExportOptions = {}): string {
  const coords = options.coordinates === true;
  const lines: string[] = ["powermap"];
  if (doc.meta.title) lines.push(`title ${doc.meta.title}`);
  if (doc.meta.company) lines.push(`company ${doc.meta.company}`);
  lines.push(`legend ${doc.legend.on ? "on" : "off"}`);
  if (doc.comms) lines.push("comms on");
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
  for (const p of doc.people) lines.push(personLine(p, doc.positions[p.id], coords));
  for (const r of doc.relations) lines.push(relationLine(r));
  return lines.join("\n") + "\n";
}
