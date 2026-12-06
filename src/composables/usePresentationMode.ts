import { computed, ref, type Ref } from "vue";
import type { LayoutResult } from "@/core/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  activeTrack,
  addOverlay,
  buildPresentation,
  captureViewpoint,
  durationSecondsToMs,
  frameToWorldPan,
  moveViewpoint,
  noteTextOf,
  removeViewpoint,
  sanitizePresentationDocument,
  setTransitionPath,
  updateOverlay,
  updateTransitionDuration,
  updateViewpointDwell,
  updateViewpointFrame,
  visibleOverlays,
  worldPanToFrame,
  type CameraFrame,
  type PresentationDocument,
  type PresentationPathKind,
} from "@/core/present";
import { usePresentationPlayback } from "@/composables/usePresentationPlayback";

export interface PresentationCameraTarget {
  applyCamera: (tx: number, ty: number, scale: number) => void;
  viewSize: () => { w: number; h: number };
  getCamera?: () => { tx: number; ty: number; scale: number; w: number; h: number };
  setPresentationLock?: (locked: boolean) => void;
  enterFullscreen?: () => void | Promise<void>;
  exitFullscreen?: () => void | Promise<void>;
  toggleFullscreen?: () => void | Promise<void>;
}

/**
 * Режим презентации: генерация сцен, play/pause/seek, запись в doc.presentation.
 */
export function usePresentationMode(deps: {
  doc: Ref<PowerMapDoc | null>;
  layout: Ref<LayoutResult | null>;
  applyDoc: (next: PowerMapDoc, label: string) => void;
  getTarget: () => PresentationCameraTarget | null | undefined;
  say: (msg: string) => void;
}) {
  const open = ref(false);
  const repeat = ref(false);
  const locked = ref(false);

  const presentation = computed(() => {
    const raw = deps.doc.value?.presentation;
    return sanitizePresentationDocument(raw);
  });

  const track = computed(() => {
    const doc = presentation.value;
    return doc ? activeTrack(doc) : null;
  });

  function setFrame(frame: CameraFrame): void {
    const layout = deps.layout.value;
    const target = deps.getTarget();
    if (!layout || !target) return;
    const size = target.viewSize();
    if (size.w <= 0 || size.h <= 0) return;
    const pan = frameToWorldPan(
      frame,
      { width: layout.width, height: layout.height, origin: layout.origin },
      size.w,
      size.h,
    );
    target.applyCamera(pan.tx, pan.ty, pan.scale);
  }

  const playback = usePresentationPlayback({
    getTrack: () => track.value,
    setFrame,
    setLocked: (value) => {
      locked.value = value;
      deps.getTarget()?.setPresentationLock?.(value);
    },
    getRepeat: () => repeat.value,
  });

  const currentNote = computed(() =>
    noteTextOf(
      visibleOverlays(
        track.value,
        playback.viewpointIndex.value,
        playback.phase.value,
        playback.travelOrigin.value,
      ),
    ),
  );

  function persist(next: PresentationDocument, label: string): void {
    const doc = deps.doc.value;
    if (!doc) return;
    deps.applyDoc({ ...doc, presentation: next }, label);
  }

  function requireDoc(): PresentationDocument | null {
    return presentation.value;
  }

  function currentFrame(): CameraFrame | null {
    const layout = deps.layout.value;
    const cam = deps.getTarget()?.getCamera?.();
    if (!layout || !cam || cam.w <= 0 || cam.h <= 0) return null;
    return worldPanToFrame(
      {
        tx: cam.tx,
        ty: cam.ty,
        scale: cam.scale,
        viewportWidth: cam.w,
        viewportHeight: cam.h,
      },
      { width: layout.width, height: layout.height, origin: layout.origin },
    );
  }

  function ensureScenes(): PresentationDocument | null {
    const doc = deps.doc.value;
    const layout = deps.layout.value;
    if (!doc || !layout) return null;
    const existing = sanitizePresentationDocument(doc.presentation);
    if (existing && activeTrack(existing)?.viewpoints.length) return existing;
    const built = buildPresentation(doc, layout);
    persist(built, "Сцены из карты");
    return built;
  }

  function regenerate(): void {
    const doc = deps.doc.value;
    const layout = deps.layout.value;
    if (!doc || !layout) {
      deps.say("Нет карты для сцен");
      return;
    }
    playback.pause();
    const built = buildPresentation(doc, layout);
    persist(built, "Сцены из карты");
    playback.goToViewpoint(0);
    deps.say(`Сцен: ${activeTrack(built)?.viewpoints.length ?? 0}`);
  }

  function start(): void {
    if (!deps.doc.value || !deps.layout.value) {
      deps.say("Сначала откройте карту");
      return;
    }
    const scenes = ensureScenes();
    if (!scenes || !activeTrack(scenes)?.viewpoints.length) {
      deps.say("Не удалось построить сцены");
      return;
    }
    open.value = true;
    playback.goToViewpoint(0);
    if (!playback.playing.value) playback.togglePlay();
  }

  function stop(): void {
    playback.pause();
    open.value = false;
    locked.value = false;
    deps.getTarget()?.setPresentationLock?.(false);
  }

  function toggle(): void {
    if (open.value && playback.playing.value) {
      playback.pause();
      return;
    }
    if (open.value) {
      playback.togglePlay();
      return;
    }
    start();
  }

  function setDwell(viewpointId: string, seconds: number): void {
    const doc = requireDoc();
    const t = track.value;
    if (!doc || !t) return;
    persist(updateViewpointDwell(doc, t.id, viewpointId, durationSecondsToMs(seconds)), "Пауза кадра");
  }

  function setTransitionSeconds(transitionId: string, seconds: number): void {
    const doc = requireDoc();
    const t = track.value;
    if (!doc || !t) return;
    persist(
      updateTransitionDuration(doc, t.id, transitionId, durationSecondsToMs(seconds)),
      "Длительность перехода",
    );
  }

  function setPath(transitionId: string, kind: PresentationPathKind): void {
    const doc = requireDoc();
    const t = track.value;
    if (!doc || !t) return;
    persist(setTransitionPath(doc, t.id, transitionId, kind), "Путь перехода");
  }

  function setNote(viewpointId: string, text: string): void {
    const doc = requireDoc();
    const t = track.value;
    if (!doc || !t) return;
    const existing = t.overlays.find(
      (o) => o.owner.kind === "viewpoint" && o.owner.id === viewpointId && o.shape === "text",
    );
    if (existing) {
      persist(updateOverlay(doc, t.id, existing.id, { text }), "Заметка сцены");
      return;
    }
    let next = addOverlay(doc, t.id, { kind: "viewpoint", id: viewpointId }, "text");
    const again = activeTrack(next);
    const created = again?.overlays.find(
      (o) => o.owner.kind === "viewpoint" && o.owner.id === viewpointId && o.shape === "text",
    );
    if (created) {
      next = updateOverlay(next, t.id, created.id, {
        text,
        backing: "bubble",
        bubbleShape: "rectangle",
        x: 0.36,
        y: 0.06,
        width: 0.28,
        height: 0.1,
      });
    }
    persist(next, "Заметка сцены");
  }

  function capture(): void {
    const doc = requireDoc();
    const t = track.value;
    const frame = currentFrame();
    if (!doc || !t || !frame) {
      deps.say("Нет вида для кадра");
      return;
    }
    playback.pause();
    const next = captureViewpoint(doc, t.id, frame);
    persist(next, "Новый кадр");
    const count = activeTrack(next)?.viewpoints.length ?? 1;
    playback.goToViewpoint(count - 1);
  }

  function updateFrameFromView(): void {
    const doc = requireDoc();
    const t = track.value;
    const frame = currentFrame();
    const vp = t?.viewpoints[playback.viewpointIndex.value];
    if (!doc || !t || !frame || !vp) return;
    playback.pause();
    persist(updateViewpointFrame(doc, t.id, vp.id, frame), "Кадр из вида");
  }

  function removeCurrent(): void {
    const doc = requireDoc();
    const t = track.value;
    const vp = t?.viewpoints[playback.viewpointIndex.value];
    if (!doc || !t || !vp) return;
    playback.pause();
    const next = removeViewpoint(doc, t.id, vp.id);
    persist(next, "Удалить кадр");
    const len = activeTrack(next)?.viewpoints.length ?? 0;
    playback.goToViewpoint(Math.max(0, Math.min(playback.viewpointIndex.value, len - 1)));
  }

  function moveCurrent(direction: -1 | 1): void {
    const doc = requireDoc();
    const t = track.value;
    const from = playback.viewpointIndex.value;
    const vp = t?.viewpoints[from];
    const to = from + direction;
    if (!doc || !t || !vp || to < 0 || to >= t.viewpoints.length) return;
    playback.pause();
    persist(moveViewpoint(doc, t.id, vp.id, direction), "Порядок сцен");
    playback.goToViewpoint(to);
  }

  function bindShortcuts(register: (item: {
    id: string;
    label: string;
    combo: string;
    run: () => void;
  }) => void): void {
    register({ id: "present", label: "Презентация", combo: "P", run: () => toggle() });
  }

  /** Клавиши плеера: только пока режим открыт (Space иначе нужен холсту). */
  function handlePlayerKey(e: KeyboardEvent): boolean {
    if (!open.value) return false;
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      playback.togglePlay();
      return true;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      playback.step(1);
      return true;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      playback.step(-1);
      return true;
    }
    if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      void deps.getTarget()?.toggleFullscreen?.();
      return true;
    }
    return false;
  }

  return {
    open,
    repeat,
    locked,
    presentation,
    track,
    currentNote,
    playback,
    start,
    stop,
    toggle,
    regenerate,
    ensureScenes,
    setDwell,
    setTransitionSeconds,
    setPath,
    setNote,
    capture,
    updateFrameFromView,
    removeCurrent,
    moveCurrent,
    bindShortcuts,
    handlePlayerKey,
  };
}
