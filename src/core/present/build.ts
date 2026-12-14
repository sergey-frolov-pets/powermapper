import type { LayoutResult, PlacedCard, TeamFrame } from "@/core/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  PRESENTATION_DEFAULT_DWELL_MS,
  PRESENTATION_DEFAULT_TRANSITION_MS,
  PRESENTATION_OVERLAY_TEXT_LINE_HEIGHT,
} from "@/core/present/constants";
import { cameraForOverview, cameraForRect, worldToNorm, type LayoutBounds, type WorldRect } from "@/core/present/layout-camera";
import {
  createPresentation,
  createPresentationId,
  syncTransitions,
} from "@/core/present/model";
import type {
  CameraFrame,
  PresentationArrowDirection,
  PresentationDocument,
  PresentationOverlay,
  PresentationTransition,
  Viewpoint,
} from "@/core/present/types";

export interface BuildPresentationOptions {
  /** Эталонный вьюпорт для расчёта scale (без DOM). */
  viewport?: { width: number; height: number };
  dwellMs?: number;
  transitionMs?: number;
  /** Сколько ключевых людей взять после команд (по влиянию). */
  maxPeople?: number;
}

function padRect(
  x: number,
  y: number,
  width: number,
  height: number,
  pad: number,
): { x: number; y: number; width: number; height: number } {
  return {
    x: x - pad,
    y: y - pad,
    width: Math.max(1, width + pad * 2),
    height: Math.max(1, height + pad * 2),
  };
}

function influenceRank(person: PlacedCard["person"]): number {
  if (person.influence === "L") return 3;
  if (person.influence === "M") return 2;
  if (person.influence === "S") return 1;
  if (person.role === "E" || person.role === "D") return 2;
  return 0;
}

function viewpointFromFrame(frame: CameraFrame, dwellMs: number): Viewpoint {
  return {
    id: createPresentationId("vp"),
    anchor: { x: frame.anchorX, y: frame.anchorY },
    scale: frame.scale,
    dwellMs,
    effects: [],
  };
}

const NOTE_FONT_PX = 16;
const NOTE_CHAR_EM = 0.58;
const NOTE_BOX_PAD = 0.78;

interface NormBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function visibleNorm(
  frame: CameraFrame,
  layout: LayoutBounds,
  viewport: { width: number; height: number },
): NormBox {
  const width = viewport.width / (Math.max(1, layout.width) * frame.scale);
  const height = viewport.height / (Math.max(1, layout.height) * frame.scale);
  return {
    x: frame.anchorX - width / 2,
    y: frame.anchorY - height / 2,
    width,
    height,
  };
}

function normOf(rect: WorldRect, layout: LayoutBounds): NormBox {
  const origin = worldToNorm(rect.x, rect.y, layout);
  const far = worldToNorm(rect.x + rect.width, rect.y + rect.height, layout);
  return {
    x: origin.x,
    y: origin.y,
    width: Math.max(0.01, far.x - origin.x),
    height: Math.max(0.01, far.y - origin.y),
  };
}

/** Размер облачка в долях карты: под длину текста и не шире половины кадра. */
function noteSize(
  text: string,
  frame: CameraFrame,
  layout: LayoutBounds,
  viewport: { width: number; height: number },
): { width: number; height: number } {
  const lines = text.split("\n");
  const longest = Math.max(1, ...lines.map((line) => [...line].length));
  const screenW = (longest * NOTE_CHAR_EM * NOTE_FONT_PX) / NOTE_BOX_PAD;
  const screenH = (lines.length * NOTE_FONT_PX * PRESENTATION_OVERLAY_TEXT_LINE_HEIGHT) / NOTE_BOX_PAD;
  const vis = visibleNorm(frame, layout, viewport);
  const width = Math.min(vis.width * 0.5, screenW / (Math.max(1, layout.width) * frame.scale));
  const height = Math.min(vis.height * 0.36, screenH / (Math.max(1, layout.height) * frame.scale));
  return {
    width: Math.max(width, Math.min(vis.width * 0.28, vis.width * 0.5)),
    height: Math.max(height, Math.min(vis.height * 0.12, vis.height * 0.36)),
  };
}

function placeBeside(
  subject: NormBox,
  bubble: { width: number; height: number },
  view: NormBox,
): { x: number; y: number } {
  const gap = Math.min(view.width, view.height) * 0.03;
  const cx = subject.x + subject.width / 2;
  const cy = subject.y + subject.height / 2;
  const spots = [
    {
      free: subject.y - view.y,
      need: bubble.height + gap,
      x: cx - bubble.width / 2,
      y: subject.y - gap - bubble.height,
    },
    {
      free: view.y + view.height - (subject.y + subject.height),
      need: bubble.height + gap,
      x: cx - bubble.width / 2,
      y: subject.y + subject.height + gap,
    },
    {
      free: subject.x - view.x,
      need: bubble.width + gap,
      x: subject.x - gap - bubble.width,
      y: cy - bubble.height / 2,
    },
    {
      free: view.x + view.width - (subject.x + subject.width),
      need: bubble.width + gap,
      x: subject.x + subject.width + gap,
      y: cy - bubble.height / 2,
    },
  ];
  const inside = (x: number, y: number): boolean =>
    x >= view.x - 0.001
    && y >= view.y - 0.001
    && x + bubble.width <= view.x + view.width + 0.001
    && y + bubble.height <= view.y + view.height + 0.001;
  const fit = spots
    .filter((spot) => spot.free >= spot.need && inside(spot.x, spot.y))
    .sort((a, b) => b.free - a.free)[0];
  const chosen = fit ?? [...spots].sort((a, b) => b.free - a.free)[0]!;
  const maxX = view.x + view.width - bubble.width;
  const maxY = view.y + view.height - bubble.height;
  return {
    x: Math.min(Math.max(chosen.x, view.x), Math.max(view.x, maxX)),
    y: Math.min(Math.max(chosen.y, view.y), Math.max(view.y, maxY)),
  };
}

function tailToward(
  bubble: NormBox,
  targetX: number,
  targetY: number,
): { tailX: number; tailY: number; arrowDirection: PresentationArrowDirection } {
  const tx = (targetX - bubble.x) / bubble.width;
  const ty = (targetY - bubble.y) / bubble.height;
  const dx = tx - 0.5;
  const dy = ty - 0.5;
  if (Math.abs(dx) > Math.abs(dy)) {
    return {
      tailX: dx > 0 ? 1.18 : -0.18,
      tailY: Math.min(0.82, Math.max(0.18, ty)),
      arrowDirection: dx > 0 ? "right" : "left",
    };
  }
  return {
    tailX: Math.min(0.82, Math.max(0.18, tx)),
    tailY: dy > 0 ? 1.18 : -0.18,
    arrowDirection: dy > 0 ? "down" : "up",
  };
}

function noteOverlay(
  ownerId: string,
  text: string,
  subject: WorldRect,
  frame: CameraFrame,
  layout: LayoutBounds,
  viewport: { width: number; height: number },
): PresentationOverlay {
  const area = normOf(subject, layout);
  const size = noteSize(text, frame, layout, viewport);
  const view = visibleNorm(frame, layout, viewport);
  const at = placeBeside(area, size, view);
  const box: NormBox = { x: at.x, y: at.y, width: size.width, height: size.height };
  const tail = tailToward(box, area.x + area.width / 2, area.y + area.height / 2);
  return {
    id: createPresentationId("ov"),
    owner: { kind: "viewpoint", id: ownerId },
    shape: "text",
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
    text,
    backing: "bubble",
    bubbleShape: "rectangle",
    cornerRadius: 0.35,
    tailX: tail.tailX,
    tailY: tail.tailY,
    arrowKind: "straight",
    arrowForm: "line",
    arrowDirection: tail.arrowDirection,
    rotation: 0,
    mark: "warning",
    arrowHead: "end",
    stroke: "",
    fill: "",
    textColor: "",
    font: "sans",
    line: "solid",
  };
}

function linkViewpoints(
  viewpoints: Viewpoint[],
  transitionMs: number,
): PresentationTransition[] {
  const raw: PresentationTransition[] = [];
  for (let i = 0; i < viewpoints.length - 1; i += 1) {
    const from = viewpoints[i];
    const to = viewpoints[i + 1];
    if (!from || !to) continue;
    raw.push({
      id: createPresentationId("tr"),
      fromId: from.id,
      toId: to.id,
      durationMs: transitionMs,
      path: "line",
      points: [],
      controls: [],
    });
  }
  return syncTransitions(viewpoints, raw);
}

/**
 * Авто-сцены из карты: обзор → команды → ключевые люди → подсветка связей.
 * BL-110.
 */
export function buildPresentation(
  doc: PowerMapDoc,
  layout: LayoutResult,
  options: BuildPresentationOptions = {},
): PresentationDocument {
  const viewport = options.viewport ?? { width: 1280, height: 720 };
  const dwellMs = options.dwellMs ?? PRESENTATION_DEFAULT_DWELL_MS;
  const transitionMs = options.transitionMs ?? PRESENTATION_DEFAULT_TRANSITION_MS;
  const maxPeople = options.maxPeople ?? 8;

  const bounds = {
    width: layout.width,
    height: layout.height,
    origin: layout.origin,
  };

  const viewpoints: Viewpoint[] = [];
  const overlays: PresentationOverlay[] = [];

  const overviewFrame = cameraForOverview(bounds, viewport);
  const overview = viewpointFromFrame(overviewFrame, dwellMs + 500);
  viewpoints.push(overview);
  overlays.push(noteOverlay(
    overview.id,
    doc.meta.title || "Карта влияния",
    { x: bounds.origin.x, y: bounds.origin.y, width: bounds.width, height: bounds.height },
    overviewFrame,
    bounds,
    viewport,
  ));

  const frames = [...layout.frames].sort((a, b) => a.label.localeCompare(b.label, "ru"));
  for (const frame of frames) {
    const shot = cameraForRect(padRect(frame.x, frame.y, frame.width, frame.height, 24), bounds, viewport, 0.88);
    const vp = viewpointFromFrame(shot, dwellMs);
    viewpoints.push(vp);
    const label = frame.label || teamLabel(doc, frame) || "Команда";
    overlays.push(noteOverlay(
      vp.id,
      label,
      { x: frame.x, y: frame.y, width: frame.width, height: frame.height },
      shot,
      bounds,
      viewport,
    ));
  }

  const ranked = [...layout.cards]
    .map((card) => ({ card, rank: influenceRank(card.person) }))
    .filter((row) => row.rank > 0)
    .sort((a, b) => b.rank - a.rank || a.card.person.name.localeCompare(b.card.person.name, "ru"))
    .slice(0, maxPeople);

  for (const { card } of ranked) {
    const shot = cameraForRect(padRect(card.x, card.y, card.width, card.height, 40), bounds, viewport, 0.7);
    const vp = viewpointFromFrame(shot, dwellMs);
    viewpoints.push(vp);
    const subtitle = [card.person.title, card.person.role].filter(Boolean).join(" · ");
    overlays.push(noteOverlay(
      vp.id,
      subtitle ? `${card.person.name}\n${subtitle}` : card.person.name,
      { x: card.x, y: card.y, width: card.width, height: card.height },
      shot,
      bounds,
      viewport,
    ));
  }

  const linkScenes = pickLinkScenes(doc, layout, ranked.map((r) => r.card.id), 6);
  for (const scene of linkScenes) {
    const shot = cameraForRect(padRect(scene.x, scene.y, scene.width, scene.height, 48), bounds, viewport, 0.75);
    const vp = viewpointFromFrame(shot, dwellMs);
    viewpoints.push(vp);
    overlays.push(noteOverlay(
      vp.id,
      scene.label,
      { x: scene.x, y: scene.y, width: scene.width, height: scene.height },
      shot,
      bounds,
      viewport,
    ));
  }

  if (viewpoints.length === 1) {
    // Пустая карта — только обзор.
  }

  const presentation = createPresentation("Авто из карты");
  const track = presentation.tracks[0];
  if (!track) return presentation;
  track.viewpoints = viewpoints;
  track.transitions = linkViewpoints(viewpoints, transitionMs);
  track.overlays = overlays;
  return presentation;
}

function teamLabel(doc: PowerMapDoc, frame: TeamFrame): string {
  const team = doc.teams.find((t) => t.id === frame.id);
  return team?.label ?? frame.id;
}

function pickLinkScenes(
  doc: PowerMapDoc,
  layout: LayoutResult,
  focusIds: string[],
  limit: number,
): { x: number; y: number; width: number; height: number; label: string }[] {
  const focus = new Set(focusIds);
  const byId = new Map(layout.cards.map((c) => [c.id, c]));
  const scored = doc.relations
    .map((rel) => {
      const a = byId.get(rel.from);
      const b = byId.get(rel.to);
      if (!a || !b) return null;
      const hit = (focus.has(a.id) ? 1 : 0) + (focus.has(b.id) ? 1 : 0);
      if (hit === 0 && rel.kind !== "influence") return null;
      const x0 = Math.min(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const x1 = Math.max(a.x + a.width, b.x + b.width);
      const y1 = Math.max(a.y + a.height, b.y + b.height);
      const style = doc.linkStyles.find((s) => s.name === rel.linkType);
      const kindLabel = style?.label || rel.linkType || (rel.kind === "reports" ? "подчинение" : "влияние");
      return {
        score: hit * 2 + (rel.kind === "influence" ? 1 : 0),
        x: x0,
        y: y0,
        width: Math.max(1, x1 - x0),
        height: Math.max(1, y1 - y0),
        label: `${a.person.name} → ${b.person.name}: ${kindLabel}`,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => b.score - a.score);

  const out: { x: number; y: number; width: number; height: number; label: string }[] = [];
  for (const row of scored) {
    if (out.length >= limit) break;
    out.push(row);
  }
  return out;
}
