/** Минимальные заглушки SVG/ошибок для GIF/HTML-экспорта (BL-113). */

import type { TranslateFn } from "@/core/present/locale";

export class LocalizedAppError extends Error {
  readonly messageKey: string;
  readonly messageParams?: Record<string, string | number>;

  constructor(
    messageKey: string,
    messageParams?: Record<string, string | number>,
  ) {
    super(messageKey);
    this.name = "LocalizedAppError";
    this.messageKey = messageKey;
    this.messageParams = messageParams;
  }
}

export function resolveLocalizedErrorMessage(
  error: unknown,
  t: TranslateFn,
  fallbackKey: string,
): string {
  if (error instanceof LocalizedAppError) {
    return t(error.messageKey, error.messageParams);
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return t(fallbackKey);
}

export function isTransparentBackground(value: string): boolean {
  const v = value.trim().toLowerCase();
  return !v || v === "transparent" || v === "none" || /^rgba?\([^)]*,\s*0\s*\)$/.test(v);
}

function parseLength(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.endsWith("%")) return null;
  const match = /^([0-9.]+)(px)?$/i.exec(trimmed);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseViewBox(viewBox: string | null): { width: number; height: number } | null {
  if (!viewBox) return null;
  const parts = viewBox.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((v) => !Number.isFinite(v))) return null;
  if (parts[2]! <= 0 || parts[3]! <= 0) return null;
  return { width: parts[2]!, height: parts[3]! };
}

/** Ширина/высота SVG из атрибутов или viewBox. */
export function parseSvgCssSize(
  svg: string,
  fallback: { width: number; height: number },
): { width: number; height: number } {
  const widthMatch = /\bwidth\s*=\s*["']([^"']+)["']/i.exec(svg);
  const heightMatch = /\bheight\s*=\s*["']([^"']+)["']/i.exec(svg);
  const viewBoxMatch = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(svg);
  const fromAttrs = {
    width: parseLength(widthMatch?.[1] ?? null),
    height: parseLength(heightMatch?.[1] ?? null),
  };
  if (fromAttrs.width && fromAttrs.height) return { width: fromAttrs.width, height: fromAttrs.height };
  const fromBox = parseViewBox(viewBoxMatch?.[1] ?? null);
  if (fromBox) return fromBox;
  return fallback;
}

const SVG_RASTER_DATA_URL_PREFIX = "data:image/svg+xml;charset=utf-8,";

export function svgRasterSourceUrl(svg: string): string {
  return `${SVG_RASTER_DATA_URL_PREFIX}${encodeURIComponent(svg)}`;
}

export function loadSvgDocumentImage(svg: string): Promise<HTMLImageElement> {
  const url = svgRasterSourceUrl(svg);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new LocalizedAppError("engine.svgLoadFailed"));
    image.src = url;
  });
}
