import { computed, type Ref } from "vue";
import type { LayoutResult } from "@/core/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  activeTrack,
  buildPresentation,
  frameToWorldPan,
  sanitizePresentationDocument,
  worldPanToFrame,
  type CameraFrame,
  type PresentationDocument,
} from "@/core/present";
import { renderSvg } from "@/core/render/svg";
import { isTypingEvent } from "@/core/shortcuts";
import type { Theme } from "@/core/theme";
import type { CardView } from "@/core/layout";
import {
  usePresentationSession,
  type PresentationGifContext,
} from "@/composables/usePresentationSession";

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
 * Режим презентации: сессия code2graph + генерация сцен из карты PowerMapper.
 */
export function usePresentationMode(deps: {
  doc: Ref<PowerMapDoc | null>;
  layout: Ref<LayoutResult | null>;
  themeTokens: Ref<Theme>;
  cardView: Ref<CardView>;
  applyDoc: (next: PowerMapDoc, label: string) => void;
  getTarget: () => PresentationCameraTarget | null | undefined;
  canUndo?: Ref<boolean>;
  canRedo?: Ref<boolean>;
  undo?: () => void;
  redo?: () => void;
  say: (msg: string) => void;
}) {
  const presentationRef = computed(() => deps.doc.value?.presentation);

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

  function readFrame(): CameraFrame | null {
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

  function onPresentation(next: PresentationDocument | null, label: string): void {
    const doc = deps.doc.value;
    if (!doc) return;
    deps.applyDoc({ ...doc, presentation: next ?? undefined }, label);
  }

  function getGifContext(): PresentationGifContext | null {
    const doc = deps.doc.value;
    const layout = deps.layout.value;
    const target = deps.getTarget();
    if (!doc || !layout || !target) return null;
    const size = target.viewSize();
    const svg = renderSvg(doc, layout, {
      theme: deps.themeTokens.value,
      padding: 24,
      background: true,
      view: deps.cardView.value,
      legend: false,
    });
    return {
      svg,
      frameHref: null,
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
    };
  }

  const canEdit = computed(() => Boolean(deps.doc.value));
  const session = usePresentationSession({
    canEdit,
    presentation: presentationRef,
    readFrame,
    setFrame,
    setLocked: (locked) => {
      deps.getTarget()?.setPresentationLock?.(locked);
    },
    onPresentation,
    getGifContext,
    canUndo: deps.canUndo,
    canRedo: deps.canRedo,
    undo: deps.undo,
    redo: deps.redo,
  });

  function ensureScenes(): PresentationDocument | null {
    const doc = deps.doc.value;
    const layout = deps.layout.value;
    if (!doc || !layout) return null;
    const existing = sanitizePresentationDocument(doc.presentation);
    if (existing && activeTrack(existing)?.viewpoints.length) return existing;
    const built = buildPresentation(doc, layout);
    onPresentation(built, "Сцены из карты");
    return built;
  }

  function regenerate(): void {
    const doc = deps.doc.value;
    const layout = deps.layout.value;
    if (!doc || !layout) {
      deps.say("Нет карты для сцен");
      return;
    }
    session.playback.pause();
    const built = buildPresentation(doc, layout);
    onPresentation(built, "Сцены из карты");
    session.playback.goToViewpoint(0);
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
    session.open.value = true;
    session.panelOpen.value = true;
    session.barMode.value = "play";
    session.mode.value = "view";
    session.playback.goToViewpoint(0);
    if (!session.playback.playing.value) session.playback.togglePlay();
  }

  function stop(): void {
    session.playback.pause();
    session.open.value = false;
    session.panelOpen.value = false;
    deps.getTarget()?.setPresentationLock?.(false);
  }

  /** Открыть презентацию в режиме редактирования сцен (без автозапуска). */
  function startEdit(): void {
    if (!deps.doc.value || !deps.layout.value) {
      deps.say("Сначала откройте карту");
      return;
    }
    const scenes = ensureScenes();
    if (!scenes || !activeTrack(scenes)?.viewpoints.length) {
      deps.say("Не удалось построить сцены");
      return;
    }
    session.playback.pause();
    session.open.value = true;
    session.panelOpen.value = true;
    session.barMode.value = "arrange";
    session.mode.value = "edit";
    session.playback.goToViewpoint(0);
    deps.say("Редактор сцен открыт");
  }

  function toggle(): void {
    if (session.open.value && session.playback.playing.value) {
      session.playback.pause();
      return;
    }
    if (session.open.value) {
      session.playback.togglePlay();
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

  function handlePlayerKey(e: KeyboardEvent): boolean {
    if (!session.open.value) return false;
    // Пока курсор в поле, пробел, стрелки и F остаются текстом, а не плеером.
    if (isTypingEvent(e)) return false;
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      session.playback.togglePlay();
      return true;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      session.playback.step(1);
      return true;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      session.playback.step(-1);
      return true;
    }
    if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      void deps.getTarget()?.toggleFullscreen?.();
      return true;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      stop();
      return true;
    }
    return false;
  }

  const track = computed(() => session.currentTrack.value);

  return {
    open: session.open,
    panelOpen: session.panelOpen,
    session,
    track,
    playback: session.playback,
    start,
    startEdit,
    stop,
    toggle,
    regenerate,
    ensureScenes,
    bindShortcuts,
    handlePlayerKey,
  };
}
