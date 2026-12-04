import type { PowerMapDoc, Person, Relation } from "@/core/model/doc";

const ATTR_ORDER = ["role", "influence", "action", "attitude", "counterpart", "gender", "team"] as const;

function attr(person: Person, key: (typeof ATTR_ORDER)[number]): string | null {
  const value = person[key];
  if (value === undefined || value === "") return null;
  return `${key}=${value}`;
}

function personLine(p: Person): string {
  const head = p.title ? `${p.id} [${p.name}|${p.title}]` : `${p.id} [${p.name}]`;
  const attrs = ATTR_ORDER.map((k) => attr(p, k)).filter(Boolean);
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
  const label = r.label ? ` label=${quoteLabel(r.label)}` : "";
  return `${r.from} ${arrow} ${r.to}${label}`;
}

/** Документ → текст Mermaid. Координаты не пишутся: в синтаксисе их пока нет. */
export function exportMermaid(doc: PowerMapDoc): string {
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
  for (const p of doc.people) lines.push(personLine(p));
  for (const r of doc.relations) lines.push(relationLine(r));
  return lines.join("\n") + "\n";
}
