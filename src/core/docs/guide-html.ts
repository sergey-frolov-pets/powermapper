/**
 * Страница руководства из docs/guide.md: узкий markdown без внешних пакетов.
 * Ссылка из шапки ведёт на /guide.html (dev-middleware и файл сборки).
 */

const GUIDE_HREF = "/guide.html";

export function guideHref(): string {
  return GUIDE_HREF;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inline(text: string): string {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/!\[([^\]]*)\]\((\/guide\/btn-[a-z0-9-]+\.png)\)/g, '<img class="icon" src="$2" alt="$1">')
    .replace(/!\[([^\]]*)\]\((\/guide\/[a-z0-9-]+\.png)\)/g, '<img src="$2" alt="$1">')
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^!])\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1<a href="$3">$2</a>');
}

function isTableRow(line: string): boolean {
  return line.trim().startsWith("|");
}

function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isSeparator(line: string): boolean {
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line.trim());
}

function renderTable(rows: string[]): string {
  const body = rows.filter((row) => !isSeparator(row));
  if (body.length === 0) return "";
  const [head, ...rest] = body;
  const headHtml = tableCells(head!).map((cell) => `<th>${inline(cell)}</th>`).join("");
  const bodyHtml = rest
    .map((row) => `<tr>${tableCells(row).map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`)
    .join("");
  return `<table><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>`;
}

/** Markdown руководства → фрагмент HTML (без обёртки страницы). */
export function renderGuideBody(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0;
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  function flushParagraph(): void {
    if (paragraph.length === 0) return;
    out.push(`<p>${inline(paragraph.join(" "))}</p>`);
    paragraph = [];
  }

  function flushList(): void {
    if (!list) return;
    const tag = list.ordered ? "ol" : "ul";
    out.push(`<${tag}>${list.items.map((item) => `<li>${inline(item)}</li>`).join("")}</${tag}>`);
    list = null;
  }

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();
    if (trimmed === "") {
      flushParagraph();
      flushList();
      i += 1;
      continue;
    }
    if (trimmed.startsWith("!! ")) {
      flushParagraph();
      flushList();
      out.push(
        `<p class="guide-warn"><svg class="guide-warn-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3.2 1.8 21h20.4L12 3.2zm0 6.2c.5 0 .9.4.9.9v4.6c0 .5-.4.9-.9.9s-.9-.4-.9-.9V10.3c0-.5.4-.9.9-.9zm0 8.1a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3z"/></svg><span>${inline(trimmed.slice(3))}</span></p>`,
      );
      i += 1;
      continue;
    }
    if (trimmed === "---") {
      flushParagraph();
      flushList();
      out.push("<hr>");
      i += 1;
      continue;
    }
    const heading = /^(#{1,3}) (.+)$/.exec(trimmed);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1]!.length;
      out.push(`<h${level}>${inline(heading[2]!)}</h${level}>`);
      i += 1;
      continue;
    }
    if (isTableRow(trimmed)) {
      flushParagraph();
      flushList();
      const rows: string[] = [];
      while (i < lines.length && isTableRow((lines[i] ?? "").trim())) {
        rows.push((lines[i] ?? "").trim());
        i += 1;
      }
      out.push(renderTable(rows));
      continue;
    }
    const bullet = /^[-*] (.+)$/.exec(trimmed);
    const numbered = /^\d+\. (.+)$/.exec(trimmed);
    if (bullet || numbered) {
      flushParagraph();
      const ordered = Boolean(numbered);
      const item = (bullet ?? numbered)![1]!;
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push(item);
      i += 1;
      continue;
    }
    flushList();
    paragraph.push(trimmed);
    i += 1;
  }
  flushParagraph();
  flushList();
  return out.join("\n");
}

export type GuideSource = {
  lang: string;
  dir: "ltr" | "rtl";
  title: string;
  markdown: string;
};

const GUIDE_PAGE_STYLE = `
  :root { color-scheme: light dark; }
  body { margin: 0; font: 16px/1.5 system-ui, sans-serif; background: #f4f5f7; color: #1c2128; }
  main { max-width: 46rem; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; }
  main[hidden] { display: none; }
  h1 { font-size: 1.6rem; line-height: 1.25; }
  h2 { font-size: 1.2rem; margin-top: 2rem; }
  h3 { font-size: 1.05rem; margin-top: 1.4rem; }
  a { color: #1f4fd8; }
  code { font-family: ui-monospace, monospace; font-size: 0.9em; }
  img { max-width: 100%; height: auto; border: 1px solid #d0d7de; border-radius: 8px; margin: 0.6rem 0; }
  img.icon { width: 36px; height: 36px; margin: 0 0.4rem 0 0; vertical-align: -10px; }
  table { border-collapse: collapse; width: 100%; margin: 0.75rem 0 1rem; }
  th, td { border: 1px solid #d0d7de; padding: 0.4rem 0.55rem; text-align: left; vertical-align: top; }
  th { background: #eef1f4; }
  hr { border: 0; border-top: 1px solid #d0d7de; margin: 1.5rem 0; }
  .guide-warn {
    display: flex; gap: 0.65rem; align-items: flex-start;
    margin: 0 0 1.25rem; padding: 0.75rem 0.85rem;
    color: #a40e26; background: #ffebe9; border: 1px solid #cf222e; border-radius: 8px;
    font-weight: 700;
  }
  .guide-warn-icon { width: 22px; height: 22px; flex: none; margin-top: 0.1rem; }
  @media (prefers-color-scheme: dark) {
    body { background: #0f141b; color: #e7ecf2; }
    a { color: #8eb0ff; }
    th, td { border-color: #30363d; }
    th { background: #1c2430; }
    hr { border-top-color: #30363d; }
    img { border-color: #30363d; }
    .guide-warn { color: #ffb4b0; background: rgba(207, 34, 46, 0.18); border-color: #ff7b72; }
  }
`;

/** Страница со всеми языками. Активный берётся из ?lang= или powermapper.locale. */
export function renderGuidePage(markdown: string | GuideSource[]): string {
  const pages: GuideSource[] = typeof markdown === "string"
    ? [{ lang: "ru", dir: "ltr", title: "PowerMap Studio — руководство", markdown }]
    : markdown;
  const first = pages[0] ?? { lang: "en", dir: "ltr" as const, title: "PowerMap Studio", markdown: "" };
  const bodies = pages.map((page, index) => {
    const hidden = index === 0 ? "" : " hidden";
    return `<main data-lang="${escapeHtml(page.lang)}" data-title="${escapeHtml(page.title)}" dir="${page.dir}"${hidden}>\n${renderGuideBody(page.markdown)}\n</main>`;
  }).join("\n");
  return `<!DOCTYPE html>
<html lang="${escapeHtml(first.lang)}" dir="${first.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(first.title)}</title>
<style>${GUIDE_PAGE_STYLE}</style>
</head>
<body>
${bodies}
<script>
(function () {
  var key = "powermapper.locale";
  var query = new URLSearchParams(location.search).get("lang");
  var stored = null;
  try { stored = localStorage.getItem(key); } catch (e) {}
  var lang = query || stored || ${JSON.stringify(first.lang)};
  var nodes = document.querySelectorAll("main[data-lang]");
  var active = null;
  for (var i = 0; i < nodes.length; i++) {
    if (nodes[i].getAttribute("data-lang") === lang) active = nodes[i];
  }
  if (!active) active = nodes[0] || null;
  for (var j = 0; j < nodes.length; j++) nodes[j].hidden = nodes[j] !== active;
  if (!active) return;
  var chosen = active.getAttribute("data-lang") || ${JSON.stringify(first.lang)};
  document.documentElement.lang = chosen;
  document.documentElement.dir = active.getAttribute("dir") || "ltr";
  var title = active.getAttribute("data-title");
  if (title) document.title = title;
})();
</script>
</body>
</html>
`;
}
