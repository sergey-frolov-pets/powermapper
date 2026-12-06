import { computed, ref, type Ref } from "vue";
import type { LayoutResult } from "@/core/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  activeTrack,
  buildPresentation,
  frameToWorldPan,
  noteTextOf,
  sanitizePresentationDocument,
  visibleOverlays,
  type CameraFrame,
  type PresentationDocument,
} from "@/core/present";
import { usePresentationPlayback } from "@/composables/usePresentationPlayback";

export interface PresentationCameraTarget {
  applyCamera: (tx: number, ty: number, scale: number) => void;
  viewSize: () => { w: number; h: number };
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
    playback.togglePlay();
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
    bindShortcuts,
    handlePlayerKey,
  };
}
