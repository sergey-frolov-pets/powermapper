import type { Ref } from "vue";
import type { LayoutResult } from "@/core/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import { renderSvg } from "@/core/render/svg";
import type { Theme } from "@/core/theme";
import type { CardView } from "@/core/layout";
import {
  activeTrack,
  presentationGifFileName,
  presentationHtmlFileName,
  renderPresentationGif,
  renderPresentationHtml,
  sanitizePresentationDocument,
} from "@/core/present";

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** GIF и автономный HTML из текущего документа презентации (BL-113). */
export function usePresentationExport(deps: {
  doc: Ref<PowerMapDoc | null>;
  layout: Ref<LayoutResult | null>;
  themeTokens: Ref<Theme>;
  cardView: Ref<CardView>;
  viewSize: () => { w: number; h: number };
  say: (msg: string) => void;
}) {
  async function exportGif(): Promise<void> {
    const doc = deps.doc.value;
    const layout = deps.layout.value;
    const presentation = sanitizePresentationDocument(doc?.presentation);
    const track = presentation ? activeTrack(presentation) : null;
    if (!doc || !layout || !track?.viewpoints.length) {
      deps.say("Нет сцен для GIF");
      return;
    }
    const size = deps.viewSize();
    const svg = renderSvg(doc, layout, {
      theme: deps.themeTokens.value,
      padding: 24,
      background: true,
      view: deps.cardView.value,
      legend: false,
    });
    try {
      deps.say("Собираю GIF…");
      const blob = await renderPresentationGif({
        svg,
        track,
        showOverlays: presentation?.showOverlays ?? true,
        imageWidth: layout.width,
        imageHeight: layout.height,
        viewportWidth: Math.max(320, size.w || 1280),
        viewportHeight: Math.max(240, size.h || 720),
        theme: {
          background: deps.themeTokens.value.surface,
          accent: deps.themeTokens.value.selection,
          surface: deps.themeTokens.value.cardFill,
          text: deps.themeTokens.value.ink,
        },
      });
      downloadBlob(blob, presentationGifFileName(track.name || doc.meta.title || "presentation"));
      deps.say(`GIF ${(blob.size / 1024).toFixed(0)} КБ`);
    } catch (err) {
      deps.say(err instanceof Error ? err.message : "Не удалось собрать GIF");
    }
  }

  function exportHtml(): void {
    const doc = deps.doc.value;
    const layout = deps.layout.value;
    const presentation = sanitizePresentationDocument(doc?.presentation);
    const track = presentation ? activeTrack(presentation) : null;
    if (!doc || !layout || !track?.viewpoints.length) {
      deps.say("Нет сцен для HTML");
      return;
    }
    const svg = renderSvg(doc, layout, {
      theme: deps.themeTokens.value,
      padding: 24,
      background: true,
      view: deps.cardView.value,
      legend: false,
    });
    const html = renderPresentationHtml({
      title: doc.meta.title || track.name,
      svg,
      track,
      imageWidth: layout.width,
      imageHeight: layout.height,
      theme: {
        background: deps.themeTokens.value.surface,
        text: deps.themeTokens.value.ink,
        accent: deps.themeTokens.value.selection,
        surface: deps.themeTokens.value.cardFill,
      },
    });
    downloadBlob(
      new Blob([html], { type: "text/html;charset=utf-8" }),
      presentationHtmlFileName(track.name || doc.meta.title || "presentation"),
    );
    deps.say("HTML сохранён");
  }

  return { exportGif, exportHtml };
}
