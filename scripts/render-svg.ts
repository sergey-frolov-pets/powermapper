import { readFileSync, writeFileSync } from "node:fs";
import { parseMermaid } from "@/core/parse/adapter";
import { computeLayout, type PlacedCard } from "@/core/layout/layout";
import type { PowerMapDoc } from "@/core/model/doc";

const ATTITUDE: Record<string, string> = {
  "++": "#1a7f37",
  "+": "#4ac26b",
  "0": "#8c959f",
  "-": "#f0883e",
  "--": "#cf222e",
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function card(c: PlacedCard): string {
  const accent = c.person.attitude ? ATTITUDE[c.person.attitude] : "#d0d7de";
  const initials = c.person.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return `  <g transform="translate(${c.x} ${c.y})">
    <rect width="${c.width}" height="${c.height}" rx="10" fill="#fff" stroke="${accent}" stroke-width="1.4"/>
    <rect x="0" y="6" width="3" height="${c.height - 12}" rx="1.5" fill="${accent}"/>
    <rect x="12" y="${(c.height - 28) / 2}" width="28" height="28" rx="14" fill="#eaeef2"/>
    <text x="26" y="${c.height / 2 + 4}" text-anchor="middle" font-family="system-ui" font-size="11" font-weight="600" fill="#57606a">${esc(initials)}</text>
    <text x="50" y="23" font-family="system-ui" font-size="13" font-weight="600" fill="#1f2328">${esc(c.person.name)}</text>
    ${c.person.title ? `<text x="50" y="40" font-family="system-ui" font-size="11" fill="#57606a">${esc(c.person.title)}</text>` : ""}
  </g>`;
}

export function renderSvg(doc: PowerMapDoc): string {
  const layout = computeLayout(doc);
  const pad = 32;
  const width = Math.round(layout.width + pad * 2);
  const height = Math.round(layout.height + pad * 2);
  const reportPaths = layout.elbows.map((e) => {
    const d = e.midX !== undefined
      ? `M ${e.x1} ${e.y1} H ${e.midX} V ${e.y2} H ${e.x2}`
      : `M ${e.x1} ${e.y1} V ${e.midY} H ${e.x2} V ${e.y2}`;
    const dashed = doc.relations.some(
      (r) => r.kind === "reports" && r.from === e.from && r.to === e.to && r.style !== "solid",
    );
    return `  <path d="${d}" fill="none" stroke="#8c959f" stroke-width="1.4"${dashed ? ' stroke-dasharray="5 4"' : ""} marker-end="url(#arrow)"/>`;
  });
  const influencePaths = layout.influences.map(
    (p) =>
      `  <path d="${p.d}" fill="none" stroke="${p.color}" stroke-width="1.8"${p.dashed ? ' stroke-dasharray="6 4"' : ""} marker-end="url(#arrow)"/>`,
  );
  const influenceLabels = layout.influences
    .filter((p) => p.relation.label)
    .map(
      (p) =>
        `  <text x="${p.mid.x}" y="${p.mid.y}" text-anchor="middle" font-family="system-ui" font-size="11" fill="none" stroke="#fff" stroke-width="3">${esc(p.relation.label!)}</text>` +
        `\n  <text x="${p.mid.x}" y="${p.mid.y}" text-anchor="middle" font-family="system-ui" font-size="11" fill="${p.color}">${esc(p.relation.label!)}</text>`,
    );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <defs><marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 0 L 8 4 L 0 8 z" fill="#8c959f"/></marker></defs>
  <g transform="translate(${pad} ${pad})">
${layout.frames
  .map(
    (f) =>
      `  <rect x="${f.x}" y="${f.y}" width="${f.width}" height="${f.height}" rx="14" fill="${f.fill}" fill-opacity="0.55" stroke="${f.stroke}" stroke-dasharray="4 3"/>` +
      `\n  <text x="${f.x + 14}" y="${f.y + 15}" font-family="system-ui" font-size="11" font-weight="600" fill="none" stroke="#fff" stroke-width="3">${esc(f.label)}</text>` +
      `\n  <text x="${f.x + 14}" y="${f.y + 15}" font-family="system-ui" font-size="11" font-weight="600" fill="${f.stroke}">${esc(f.label)}</text>`,
  )
  .join("\n")}
${[...reportPaths, ...influencePaths].join("\n")}
${layout.cards.map(card).join("\n")}
${influenceLabels.join("\n")}
  </g>
</svg>
`;
}

const [, , fixture, out] = process.argv;
if (fixture && out) {
  const doc = parseMermaid(readFileSync(fixture, "utf8")).doc!;
  writeFileSync(out, renderSvg(doc), "utf8");
  console.log("written", out);
}
