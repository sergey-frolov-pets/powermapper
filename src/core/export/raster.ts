import { loadSvgDocumentImage, parseSvgCssSize } from "@/core/present/svg-export-shim";

export interface RasterizeOptions {
  /** Множитель пикселей (2 = печать A3). */
  scale?: number;
  /** Точное разрешение PNG — приоритетнее `scale`. */
  target?: { width: number; height: number };
}

/**
 * SVG → PNG Blob. Прозрачный фон сохраняется, если в SVG нет заливки холста.
 */
export async function rasterizeSvgToPng(
  svg: string,
  options: RasterizeOptions = {},
): Promise<Blob> {
  const scale = Math.max(1, options.scale ?? 2);
  const size = parseSvgCssSize(svg, { width: 800, height: 600 });
  const width = options.target
    ? Math.max(1, Math.round(options.target.width))
    : Math.max(1, Math.round(size.width * scale));
  const height = options.target
    ? Math.max(1, Math.round(options.target.height))
    : Math.max(1, Math.round(size.height * scale));
  const image = await loadSvgDocumentImage(svg);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas недоступен");
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((value) => resolve(value), "image/png");
  });
  if (!blob) throw new Error("Не удалось собрать PNG");
  return blob;
}

/** SVG с удвоенными width/height при том же viewBox — плотнее для печати. */
export function scaleSvgExport(svg: string, scale = 2): string {
  const factor = Math.max(1, scale);
  if (factor === 1) return svg;
  return svg.replace(
    /<svg\b([^>]*)>/i,
    (full, attrs: string) => {
      const width = /\bwidth="([0-9.]+)"/i.exec(attrs)?.[1];
      const height = /\bheight="([0-9.]+)"/i.exec(attrs)?.[1];
      if (!width || !height) return full;
      const nextW = Math.round(Number(width) * factor * 10) / 10;
      const nextH = Math.round(Number(height) * factor * 10) / 10;
      if (!Number.isFinite(nextW) || !Number.isFinite(nextH)) return full;
      const nextAttrs = attrs
        .replace(/\bwidth="[0-9.]+"/i, `width="${nextW}"`)
        .replace(/\bheight="[0-9.]+"/i, `height="${nextH}"`);
      return `<svg${nextAttrs}>`;
    },
  );
}

/** SVG с точными width/height при том же viewBox — ручное разрешение экспорта. */
export function resizeSvgExport(
  svg: string,
  target: { width: number; height: number },
): string {
  return svg.replace(
    /<svg\b([^>]*)>/i,
    (full, attrs: string) => {
      if (!/\bwidth="[0-9.]+"/i.test(attrs) || !/\bheight="[0-9.]+"/i.test(attrs)) return full;
      const nextW = Math.round(target.width * 10) / 10;
      const nextH = Math.round(target.height * 10) / 10;
      if (!Number.isFinite(nextW) || !Number.isFinite(nextH)) return full;
      const nextAttrs = attrs
        .replace(/\bwidth="[0-9.]+"/i, `width="${nextW}"`)
        .replace(/\bheight="[0-9.]+"/i, `height="${nextH}"`);
      return `<svg${nextAttrs}>`;
    },
  );
}
