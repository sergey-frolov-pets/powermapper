import { PREVIEW_MIN_ZOOM } from "@/core/present/preview-zoom";
import { PRESENTATION_MAX_SCALE } from "@/core/present/constants";
import type { CameraFrame } from "@/core/present/types";

/** Рамка содержимого карты в мировых координатах. */
export interface LayoutBounds {
  width: number;
  height: number;
  origin: { x: number; y: number };
}

export interface WorldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function clampScale(scale: number): number {
  return Math.min(PRESENTATION_MAX_SCALE, Math.max(PREVIEW_MIN_ZOOM, scale));
}

/** Нормализованная точка (0..1) относительно origin/размера раскладки. */
export function worldToNorm(
  worldX: number,
  worldY: number,
  layout: LayoutBounds,
): { x: number; y: number } {
  const w = Math.max(1, layout.width);
  const h = Math.max(1, layout.height);
  return {
    x: (worldX - layout.origin.x) / w,
    y: (worldY - layout.origin.y) / h,
  };
}

export function normToWorld(
  anchorX: number,
  anchorY: number,
  layout: LayoutBounds,
): { x: number; y: number } {
  return {
    x: layout.origin.x + anchorX * layout.width,
    y: layout.origin.y + anchorY * layout.height,
  };
}

/**
 * Кадр камеры: якорь — центр `rect` в долях карты, scale — чтобы rect
 * влез в эталонный вьюпорт с запасом. Эталон нужен, потому что документ
 * сцен хранит абсолютный scale без DOM.
 */
export function cameraForRect(
  rect: WorldRect,
  layout: LayoutBounds,
  viewport: { width: number; height: number } = { width: 1280, height: 720 },
  padding = 0.82,
): CameraFrame {
  const rw = Math.max(1, rect.width);
  const rh = Math.max(1, rect.height);
  const scale = clampScale(
    Math.min((viewport.width * padding) / rw, (viewport.height * padding) / rh),
  );
  const anchor = worldToNorm(rect.x + rw / 2, rect.y + rh / 2, layout);
  return { anchorX: anchor.x, anchorY: anchor.y, scale };
}

/** Обзор всей карты. */
export function cameraForOverview(
  layout: LayoutBounds,
  viewport: { width: number; height: number } = { width: 1280, height: 720 },
): CameraFrame {
  return cameraForRect(
    { x: layout.origin.x, y: layout.origin.y, width: layout.width, height: layout.height },
    layout,
    viewport,
    0.92,
  );
}

/**
 * tx/ty/scale для нашего pan-zoom: якорь камеры в центре вьюпорта.
 * Учитывает origin раскладки (рамки команд могут уходить в минус).
 */
export function frameToWorldPan(
  frame: CameraFrame,
  layout: LayoutBounds,
  viewportWidth: number,
  viewportHeight: number,
): { tx: number; ty: number; scale: number } {
  const scale = clampScale(frame.scale);
  const world = normToWorld(frame.anchorX, frame.anchorY, layout);
  return {
    scale,
    tx: viewportWidth / 2 - world.x * scale,
    ty: viewportHeight / 2 - world.y * scale,
  };
}

/** Обратное чтение кадра из текущего pan-zoom. */
export function worldPanToFrame(
  input: {
    tx: number;
    ty: number;
    scale: number;
    viewportWidth: number;
    viewportHeight: number;
  },
  layout: LayoutBounds,
): CameraFrame {
  const scale = input.scale === 0 ? 1 : input.scale;
  const worldX = (input.viewportWidth / 2 - input.tx) / scale;
  const worldY = (input.viewportHeight / 2 - input.ty) / scale;
  const anchor = worldToNorm(worldX, worldY, layout);
  return { anchorX: anchor.x, anchorY: anchor.y, scale: input.scale };
}
