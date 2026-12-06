import type { PresentationOverlay, PresentationTrack } from "@/core/present/types";

export type PresentPhase = "dwell" | "travel";

/**
 * Оверлеи текущего кадра (dwell) или перехода (travel), как в code2graph PresentationStage.
 */
export function visibleOverlays(
  track: PresentationTrack | null | undefined,
  viewpointIndex: number,
  phase: PresentPhase,
  travelOrigin: number,
  showOverlays = true,
): PresentationOverlay[] {
  if (!track || !showOverlays) return [];
  if (phase === "travel") {
    const current = track.transitions[travelOrigin];
    if (!current) return [];
    return track.overlays.filter(
      (overlay) => overlay.owner.kind === "transition" && overlay.owner.id === current.id,
    );
  }
  const viewpoint = track.viewpoints[viewpointIndex];
  if (!viewpoint) return [];
  return track.overlays.filter(
    (overlay) => overlay.owner.kind === "viewpoint" && overlay.owner.id === viewpoint.id,
  );
}

/** Текст заметок кадра: склейка text-оверлеев. */
export function noteTextOf(overlays: readonly PresentationOverlay[]): string {
  return overlays
    .filter((o) => o.shape === "text" && o.text.trim())
    .map((o) => o.text.trim())
    .join("\n");
}
