import type { LayoutResult, PlacedCard, TeamFrame } from "@/core/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  PRESENTATION_DEFAULT_DWELL_MS,
  PRESENTATION_DEFAULT_TRANSITION_MS,
} from "@/core/present/constants";
import { cameraForOverview, cameraForRect } from "@/core/present/layout-camera";
import {
  createPresentation,
  createPresentationId,
  syncTransitions,
} from "@/core/present/model";
import type {
  CameraFrame,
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

function noteOverlay(ownerId: string, text: string, x: number, y: number): PresentationOverlay {
  return {
    id: createPresentationId("ov"),
    owner: { kind: "viewpoint", id: ownerId },
    shape: "text",
    x,
    y,
    width: 0.28,
    height: 0.1,
    text,
    backing: "bubble",
    bubbleShape: "rectangle",
    cornerRadius: 0.35,
    tailX: 0.08,
    tailY: 1.15,
    arrowKind: "straight",
    arrowForm: "line",
    arrowDirection: "down",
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

  const overview = viewpointFromFrame(cameraForOverview(bounds, viewport), dwellMs + 500);
  viewpoints.push(overview);
  overlays.push(noteOverlay(overview.id, doc.meta.title || "Карта влияния", 0.36, 0.04));

  const frames = [...layout.frames].sort((a, b) => a.label.localeCompare(b.label, "ru"));
  for (const frame of frames) {
    const vp = viewpointFromFrame(
      cameraForRect(padRect(frame.x, frame.y, frame.width, frame.height, 24), bounds, viewport, 0.88),
      dwellMs,
    );
    viewpoints.push(vp);
    const label = frame.label || teamLabel(doc, frame) || "Команда";
    overlays.push(noteOverlay(vp.id, label, 0.36, 0.06));
  }

  const ranked = [...layout.cards]
    .map((card) => ({ card, rank: influenceRank(card.person) }))
    .filter((row) => row.rank > 0)
    .sort((a, b) => b.rank - a.rank || a.card.person.name.localeCompare(b.card.person.name, "ru"))
    .slice(0, maxPeople);

  for (const { card } of ranked) {
    const vp = viewpointFromFrame(
      cameraForRect(padRect(card.x, card.y, card.width, card.height, 40), bounds, viewport, 0.7),
      dwellMs,
    );
    viewpoints.push(vp);
    const subtitle = [card.person.title, card.person.role].filter(Boolean).join(" · ");
    overlays.push(
      noteOverlay(vp.id, subtitle ? `${card.person.name}\n${subtitle}` : card.person.name, 0.36, 0.78),
    );
  }

  const linkScenes = pickLinkScenes(doc, layout, ranked.map((r) => r.card.id), 6);
  for (const scene of linkScenes) {
    const vp = viewpointFromFrame(
      cameraForRect(padRect(scene.x, scene.y, scene.width, scene.height, 48), bounds, viewport, 0.75),
      dwellMs,
    );
    viewpoints.push(vp);
    overlays.push(noteOverlay(vp.id, scene.label, 0.36, 0.06));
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
