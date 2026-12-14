import type { Ref } from "vue";
import type { CardView, LayoutResult } from "@/core/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import type { Theme } from "@/core/theme";
import { renderSvg } from "@/core/render/svg";
import { rasterizeSvgToPng, resizeSvgExport, scaleSvgExport } from "@/core/export/raster";
import { EXPORT_PADDING, EXPORT_PIXEL_SCALE } from "@/core/export/size";
import type { AppLocale } from "@/constants/i18n";
import { commsWorkbook } from "@/core/export/comms-xlsx";
import { downloadBlob as saveBlob, downloadText, safeFileBase, saveTextFile } from "@/core/files";

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** Экспорт SVG/PNG 1x/2x с опцией прозрачного фона (BL-116). */
export function useMapExport(deps: {
  doc: Ref<PowerMapDoc | null>;
  layout: Ref<LayoutResult | null>;
  themeTokens: Ref<Theme>;
  cardView: Ref<CardView>;
  say: (msg: string) => void;
}) {
  function buildSvg(opts: { background: boolean; padding?: number }): string | null {
    const doc = deps.doc.value;
    const layout = deps.layout.value;
    if (!doc || !layout) return null;
    return renderSvg(doc, layout, {
      theme: deps.themeTokens.value,
      padding: opts.padding ?? EXPORT_PADDING,
      background: opts.background,
      view: deps.cardView.value,
      legend: true,
    });
  }

  async function exportSvg(opts: { scale?: number; transparent?: boolean; size?: { width: number; height: number } | null } = {}): Promise<void> {
    const raw = buildSvg({ background: !opts.transparent });
    if (!raw || !deps.doc.value) {
      deps.say("Нет карты для SVG");
      return;
    }
    const custom = opts.size ?? null;
    const svg = custom ? resizeSvgExport(raw, custom) : scaleSvgExport(raw, opts.scale ?? EXPORT_PIXEL_SCALE);
    const suffix = custom ? `@${custom.width}x${custom.height}` : opts.scale === 2 ? "@2x" : "";
    const name = `${safeFileBase(deps.doc.value.meta.title, "powermap")}${suffix}.svg`;
    try {
      const mode = await saveTextFile(svg, {
        suggestedName: name,
        mimeType: "image/svg+xml",
        extensions: ["svg"],
        description: "SVG карта",
      });
      deps.say(mode === "picker" ? `SVG: ${name}` : `Скачано: ${name}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      downloadText(svg, name, "image/svg+xml");
      deps.say(`Скачано: ${name}`);
    }
  }

  async function exportPng(opts: { scale?: number; transparent?: boolean; size?: { width: number; height: number } | null } = {}): Promise<void> {
    const svg = buildSvg({ background: !opts.transparent });
    if (!svg || !deps.doc.value) {
      deps.say("Нет карты для PNG");
      return;
    }
    const scale = opts.scale ?? EXPORT_PIXEL_SCALE;
    const custom = opts.size ?? null;
    try {
      deps.say("Собираю PNG…");
      const blob = await rasterizeSvgToPng(svg, custom ? { target: custom } : { scale });
      const suffix = custom ? `@${custom.width}x${custom.height}` : scale === 2 ? "@2x" : "";
      const name = `${safeFileBase(deps.doc.value.meta.title, "powermap")}${suffix}.png`;
      downloadBlob(blob, name);
      deps.say(`PNG ${(blob.size / 1024).toFixed(0)} КБ`);
    } catch (err) {
      deps.say(err instanceof Error ? err.message : "Не удалось собрать PNG");
    }
  }

  async function copyPng(opts: { scale?: number; transparent?: boolean; size?: { width: number; height: number } | null } = {}): Promise<void> {
    const svg = buildSvg({ background: !opts.transparent, padding: 12 });
    if (!svg || !deps.doc.value) {
      deps.say("Нет карты для PNG");
      return;
    }
    if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
      deps.say("Буфер обмена недоступен");
      return;
    }
    const scale = opts.scale ?? 2;
    const custom = opts.size ?? null;
    try {
      deps.say("Копирую PNG…");
      await navigator.clipboard.write([
        new ClipboardItem({
          "image/png": rasterizeSvgToPng(svg, custom ? { target: custom } : { scale }),
        }),
      ]);
      deps.say("PNG скопирован в буфер");
    } catch (err) {
      deps.say(err instanceof Error ? err.message : "Не удалось скопировать PNG");
    }
  }

  function exportCommsXlsx(locale: AppLocale): void {
    const doc = deps.doc.value;
    const layout = deps.layout.value;
    if (!doc || !layout) {
      deps.say("Нет карты для таблицы");
      return;
    }
    const bytes = commsWorkbook(doc, layout, locale);
    if (!bytes) {
      deps.say("Нет людей для таблицы коммуникаций");
      return;
    }
    const name = `${safeFileBase(doc.meta.title, "powermap")}-comms.xlsx`;
    const copy = bytes.slice();
    saveBlob(new Blob([copy], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), name);
    deps.say(`Скачано: ${name}`);
  }

  return { exportSvg, exportPng, copyPng, exportCommsXlsx };
}
