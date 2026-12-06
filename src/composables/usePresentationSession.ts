/**
 * Сессия презентации — порт `usePresentationSession` из code2graph.
 * Persist: `doc.presentation` через applyDoc (без mermaid-кодека).
 */
import { computed, onUnmounted, ref, watch, type Ref } from "vue";
import { usePresentationPlayback } from "@/composables/usePresentationPlayback";
import { PRESENTATION_CHROME_REVEAL_MS } from "@/core/present/constants";
import {
  activeTrack,
  addEffect,
  addOverlay,
  addTrack,
  buildPresentation,
  captureViewpoint,
  createPresentation,
  deleteTrack,
  duplicateEffect,
  duplicateTrack,
  duplicateViewpoint,
  durationSecondsToMs,
  frameToWorldPan,
  insertPolylinePoint,
  moveEffect,
  moveViewpoint,
  placeTransitionControl,
  removeEffect,
  removeOverlay,
  removeViewpoint,
  renameTrack,
  sanitizePresentationDocument,
  selectTrack,
  setShowOverlays,
  setTransitionPath,
  setTransitionPoints,
  updateEffect,
  updateOverlay,
  updateTransitionDuration,
  updateViewpointDwell,
  updateViewpointFrame,
  worldPanToFrame,
  type CameraFrame,
} from "@/core/present";
import type { LayoutResult } from "@/core/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import type {
  FrameEffectKind,
  FrameEffectTargetKind,
  NormPoint,
  PresentationDocument,
  PresentationMark,
  PresentationOverlay,
  PresentationOverlayKind,
  PresentationPathKind,
  PresentationTrack,
} from "@/core/present/types";

export type PresentationMode = "view" | "edit";
export type PresentationBarMode = "play" | "arrange";
export type OverlayAttachTarget = "viewpoint" | "transition";

export interface PresentationCameraTarget {
  applyCamera: (tx: number, ty: number, scale: number) => void;
  viewSize: () => { w: number; h: number };
  getCamera?: () => { tx: number; ty: number; scale: number; w: number; h: number };
  setPresentationLock?: (locked: boolean) => void;
  enterFullscreen?: () => void | Promise<void>;
  exitFullscreen?: () => void | Promise<void>;
  toggleFullscreen?: () => void | Promise<void>;
}

export function usePresentationSession(options: {
  doc: Ref<PowerMapDoc | null>;
  layout: Ref<LayoutResult | null>;
  applyDoc: (next: PowerMapDoc, label: string) => void;
  getTarget: () => PresentationCameraTarget | null | undefined;
  canEdit: Ref<boolean>;
  say: (msg: string) => void;
  canUndo?: Ref<boolean>;
  canRedo?: Ref<boolean>;
  undo?: () => void;
  redo?: () => void;
  exportGif?: () => void | Promise<void>;
  exportHtml?: () => void;
}) {
  const open = ref(false);
  const panelOpen = ref(false);
  const mode = ref<PresentationMode>("view");
  const barMode = ref<PresentationBarMode>("play");
  const selectedOverlayId = ref<string | null>(null);
  const addPointArmed = ref(false);
  const attachTarget = ref<OverlayAttachTarget>("viewpoint");
  const chromeRevealed = ref(false);
  const exportingGif = ref(false);
  const exportingHtml = ref(false);
  const repeat = ref(false);
  const locked = ref(false);
  const headerDimHeld = ref(false);
  let revealTimer: ReturnType<typeof setTimeout> | undefined;

  const document = computed(() =>
    sanitizePresentationDocument(options.doc.value?.presentation),
  );

  function setFrame(frame: CameraFrame): void {
    const layout = options.layout.value;
    const target = options.getTarget();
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
    getTrack: () => currentTrack.value,
    setFrame,
    setLocked: (value) => {
      locked.value = value;
      options.getTarget()?.setPresentationLock?.(value);
    },
    getRepeat: () => repeat.value,
  });

  const enabled = computed(() => options.doc.value !== null);

  const currentTrack = computed<PresentationTrack | null>(() =>
    document.value ? activeTrack(document.value) : null,
  );

  /** У powermap нет frame-href как в code2graph diagram preview. */
  const hasFrame = computed(() => false);

  const dimChrome = computed(() => enabled.value && playback.playing.value);

  const arranging = computed(
    () => panelOpen.value && options.canEdit.value && !playback.playing.value,
  );

  const editing = computed(() => arranging.value && mode.value === "edit");

  function commit(next: PresentationDocument | null, label: string): void {
    const doc = options.doc.value;
    if (!doc) return;
    options.applyDoc({ ...doc, presentation: next ?? undefined }, label);
  }

  function readFrame(): CameraFrame | null {
    const layout = options.layout.value;
    const cam = options.getTarget()?.getCamera?.();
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

  watch(mode, (value) => {
    if (value === "edit") {
      playback.pause();
      addPointArmed.value = false;
    }
  });

  watch(
    () => options.canEdit.value,
    (value) => {
      if (!value) mode.value = "view";
    },
  );

  watch(
    () => playback.playing.value,
    (value) => {
      if (value) {
        panelOpen.value = true;
        return;
      }
      headerDimHeld.value = false;
    },
  );

  function revealChrome(event: PointerEvent): void {
    if (!dimChrome.value || event.pointerType === "mouse") return;
    chromeRevealed.value = true;
    if (revealTimer) clearTimeout(revealTimer);
    revealTimer = setTimeout(() => {
      chromeRevealed.value = false;
    }, PRESENTATION_CHROME_REVEAL_MS);
  }

  function holdHeaderDim(): void {
    headerDimHeld.value = true;
  }

  function releaseHeaderDim(): void {
    headerDimHeld.value = false;
  }

  function togglePanel(): void {
    panelOpen.value = !panelOpen.value;
  }

  function ensureScenes(): PresentationDocument | null {
    const doc = options.doc.value;
    const layout = options.layout.value;
    if (!doc || !layout) return null;
    const existing = sanitizePresentationDocument(doc.presentation);
    if (existing && activeTrack(existing)?.viewpoints.length) return existing;
    const built = buildPresentation(doc, layout);
    commit(built, "Сцены из карты");
    return built;
  }

  function regenerate(): void {
    const doc = options.doc.value;
    const layout = options.layout.value;
    if (!doc || !layout) {
      options.say("Нет карты для сцен");
      return;
    }
    playback.pause();
    const built = buildPresentation(doc, layout);
    commit(built, "Сцены из карты");
    playback.goToViewpoint(0);
    options.say(`Сцен: ${activeTrack(built)?.viewpoints.length ?? 0}`);
  }

  function start(): void {
    if (!options.doc.value || !options.layout.value) {
      options.say("Сначала откройте карту");
      return;
    }
    const scenes = ensureScenes();
    if (!scenes || !activeTrack(scenes)?.viewpoints.length) {
      options.say("Не удалось построить сцены");
      return;
    }
    open.value = true;
    panelOpen.value = true;
    playback.goToViewpoint(0);
    if (!playback.playing.value) playback.togglePlay();
  }

  function stop(): void {
    playback.pause();
    open.value = false;
    panelOpen.value = false;
    locked.value = false;
    options.getTarget()?.setPresentationLock?.(false);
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

  function onCreateTrack(name: string): void {
    if (!options.canEdit.value) return;
    const current = document.value;
    if (!current) {
      commit(createPresentation(name), "Новый трек");
      playback.goToViewpoint(0);
      return;
    }
    commit(addTrack(current, name), "Новый трек");
    playback.goToViewpoint(0);
  }

  function onRenameTrack(name: string): void {
    const current = document.value;
    const track = currentTrack.value;
    if (!current || !track || !options.canEdit.value) return;
    commit(renameTrack(current, track.id, name), "Имя трека");
  }

  function onDeleteTrack(): void {
    const current = document.value;
    const track = currentTrack.value;
    if (!current || !track || !options.canEdit.value) return;
    commit(deleteTrack(current, track.id), "Удалить трек");
    playback.goToViewpoint(0);
  }

  function onDuplicateTrack(name: string): void {
    const current = document.value;
    const track = currentTrack.value;
    if (!current || !track || !options.canEdit.value) return;
    commit(duplicateTrack(current, track.id, name), "Копия трека");
    selectedOverlayId.value = null;
    playback.pause();
    playback.goToViewpoint(0);
  }

  function onSelectTrack(trackId: string): void {
    if (!document.value) return;
    commit(selectTrack(document.value, trackId), "Трек");
    playback.pause();
    playback.goToViewpoint(0);
  }

  function onToggleOverlays(show: boolean): void {
    if (!document.value || !options.canEdit.value) return;
    commit(setShowOverlays(document.value, show), "Оверлеи");
  }

  function onCapture(): void {
    const track = currentTrack.value;
    const frame = readFrame();
    if (!track || !frame || !document.value || !options.canEdit.value) {
      options.say("Нет вида для кадра");
      return;
    }
    commit(captureViewpoint(document.value, track.id, frame), "Новый кадр");
    const updated = currentTrack.value;
    if (updated) playback.goToViewpoint(updated.viewpoints.length - 1);
  }

  function onUpdateFrame(): void {
    const track = currentTrack.value;
    const frame = readFrame();
    const viewpoint = track?.viewpoints[playback.viewpointIndex.value];
    if (!track || !frame || !viewpoint || !document.value || !options.canEdit.value) return;
    commit(updateViewpointFrame(document.value, track.id, viewpoint.id, frame), "Кадр из вида");
    playback.showViewpoint(playback.viewpointIndex.value);
  }

  function onDwellSeconds(seconds: number): void {
    const track = currentTrack.value;
    const viewpoint = track?.viewpoints[playback.viewpointIndex.value];
    if (!track || !viewpoint || !document.value) return;
    commit(
      updateViewpointDwell(document.value, track.id, viewpoint.id, durationSecondsToMs(seconds)),
      "Пауза кадра",
    );
  }

  function onTransitionSeconds(seconds: number): void {
    const track = currentTrack.value;
    const transition = track?.transitions[playback.viewpointIndex.value];
    if (!track || !transition || !document.value) return;
    commit(
      updateTransitionDuration(
        document.value,
        track.id,
        transition.id,
        durationSecondsToMs(seconds),
      ),
      "Длительность перехода",
    );
  }

  function onPathKind(kind: PresentationPathKind): void {
    const track = currentTrack.value;
    const transition = track?.transitions[playback.viewpointIndex.value];
    if (!track || !transition || !document.value) return;
    addPointArmed.value = false;
    commit(setTransitionPath(document.value, track.id, transition.id, kind), "Путь перехода");
  }

  function onDuplicateViewpoint(): void {
    const track = currentTrack.value;
    const viewpoint = track?.viewpoints[playback.viewpointIndex.value];
    if (!track || !viewpoint || !document.value) return;
    const nextIndex = playback.viewpointIndex.value + 1;
    commit(duplicateViewpoint(document.value, track.id, viewpoint.id), "Копия кадра");
    playback.goToViewpoint(nextIndex);
  }

  function onMoveViewpoint(direction: -1 | 1): void {
    const track = currentTrack.value;
    const viewpoint = track?.viewpoints[playback.viewpointIndex.value];
    if (!track || !viewpoint || !document.value) return;
    const nextIndex = playback.viewpointIndex.value + direction;
    if (nextIndex < 0 || nextIndex >= track.viewpoints.length) return;
    commit(moveViewpoint(document.value, track.id, viewpoint.id, direction), "Порядок сцен");
    playback.goToViewpoint(nextIndex);
  }

  function onAddEffect(target: FrameEffectTargetKind, overlayId = ""): void {
    const track = currentTrack.value;
    const viewpoint = track?.viewpoints[playback.viewpointIndex.value];
    if (!track || !viewpoint || !document.value) return;
    commit(addEffect(document.value, track.id, viewpoint.id, target, overlayId), "Эффект");
  }

  function onUpdateEffect(
    effectId: string,
    patch: Partial<{
      kind: FrameEffectKind;
      target: FrameEffectTargetKind;
      overlayId: string;
      startMs: number;
      durationMs: number;
    }>,
  ): void {
    const track = currentTrack.value;
    const viewpoint = track?.viewpoints[playback.viewpointIndex.value];
    if (!track || !viewpoint || !document.value) return;
    commit(updateEffect(document.value, track.id, viewpoint.id, effectId, patch), "Эффект");
  }

  function onDuplicateEffect(effectId: string): void {
    const track = currentTrack.value;
    const viewpoint = track?.viewpoints[playback.viewpointIndex.value];
    if (!track || !viewpoint || !document.value) return;
    commit(duplicateEffect(document.value, track.id, viewpoint.id, effectId), "Копия эффекта");
  }

  function onMoveEffect(effectId: string, direction: -1 | 1): void {
    const track = currentTrack.value;
    const viewpoint = track?.viewpoints[playback.viewpointIndex.value];
    if (!track || !viewpoint || !document.value) return;
    commit(moveEffect(document.value, track.id, viewpoint.id, effectId, direction), "Порядок эффектов");
  }

  function onRemoveEffect(effectId: string): void {
    const track = currentTrack.value;
    const viewpoint = track?.viewpoints[playback.viewpointIndex.value];
    if (!track || !viewpoint || !document.value) return;
    commit(removeEffect(document.value, track.id, viewpoint.id, effectId), "Удалить эффект");
  }

  function onRemoveViewpoint(): void {
    const track = currentTrack.value;
    const viewpoint = track?.viewpoints[playback.viewpointIndex.value];
    if (!track || !viewpoint || !document.value) return;
    const nextIndex = Math.max(0, playback.viewpointIndex.value - 1);
    commit(removeViewpoint(document.value, track.id, viewpoint.id), "Удалить кадр");
    playback.goToViewpoint(nextIndex);
  }

  function onInsertPoint(point: NormPoint): void {
    const track = currentTrack.value;
    const transition = track?.transitions[playback.viewpointIndex.value];
    const from = track?.viewpoints[playback.viewpointIndex.value];
    const to =
      track && from
        ? track.viewpoints[(playback.viewpointIndex.value + 1) % track.viewpoints.length]
        : undefined;
    if (!track || !transition || !from || !to || !document.value || transition.path !== "polyline") {
      addPointArmed.value = false;
      return;
    }
    commit(
      setTransitionPoints(
        document.value,
        track.id,
        transition.id,
        insertPolylinePoint(transition.points, from.anchor, to.anchor, point),
      ),
      "Точка пути",
    );
    addPointArmed.value = false;
  }

  function onMovePoint(index: number, point: NormPoint): void {
    const track = currentTrack.value;
    const transition = track?.transitions[playback.viewpointIndex.value];
    if (!track || !transition || !document.value) return;
    const points = transition.points.map((item, itemIndex) => (itemIndex === index ? point : item));
    commit(setTransitionPoints(document.value, track.id, transition.id, points), "Точка пути");
  }

  function onRemovePoint(index: number): void {
    const track = currentTrack.value;
    const transition = track?.transitions[playback.viewpointIndex.value];
    if (!track || !transition || !document.value) return;
    commit(
      setTransitionPoints(
        document.value,
        track.id,
        transition.id,
        transition.points.filter((_, itemIndex) => itemIndex !== index),
      ),
      "Удалить точку",
    );
  }

  function onMoveControl(index: number, point: NormPoint): void {
    const track = currentTrack.value;
    const transition = track?.transitions[playback.viewpointIndex.value];
    if (!track || !transition || !document.value) return;
    commit(
      placeTransitionControl(document.value, track.id, transition.id, index, point),
      "Контроль пути",
    );
  }

  function onAddOverlay(shape: PresentationOverlayKind, mark?: PresentationMark): void {
    const track = currentTrack.value;
    if (!track || !document.value) return;
    const viewpoint = track.viewpoints[playback.viewpointIndex.value];
    const transition = track.transitions[playback.viewpointIndex.value];
    const owner =
      attachTarget.value === "transition" && transition
        ? { kind: "transition" as const, id: transition.id }
        : viewpoint
          ? { kind: "viewpoint" as const, id: viewpoint.id }
          : null;
    if (!owner) return;
    commit(addOverlay(document.value, track.id, owner, shape, mark), "Оверлей");
    const created = currentTrack.value?.overlays.at(-1);
    selectedOverlayId.value = created?.id ?? null;
  }

  function onChangeOverlay(
    overlayId: string,
    patch: Partial<Omit<PresentationOverlay, "id" | "owner" | "shape">>,
  ): void {
    const track = currentTrack.value;
    if (!track || !document.value) return;
    commit(updateOverlay(document.value, track.id, overlayId, patch), "Оверлей");
  }

  function onRemoveOverlay(overlayId: string): void {
    const track = currentTrack.value;
    if (!track || !document.value) return;
    commit(removeOverlay(document.value, track.id, overlayId), "Удалить оверлей");
    if (selectedOverlayId.value === overlayId) selectedOverlayId.value = null;
  }

  async function onExportGif(): Promise<void> {
    if (exportingGif.value || !options.exportGif) return;
    exportingGif.value = true;
    try {
      await options.exportGif();
    } finally {
      exportingGif.value = false;
    }
  }

  function onExportHtml(): void {
    if (exportingHtml.value || !options.exportHtml) return;
    exportingHtml.value = true;
    try {
      options.exportHtml();
    } finally {
      exportingHtml.value = false;
    }
  }

  function selectViewpoint(index: number): void {
    playback.pause();
    playback.goToViewpoint(index);
    selectedOverlayId.value = null;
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
    if (!open.value && !panelOpen.value) return false;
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
      void options.getTarget()?.toggleFullscreen?.();
      return true;
    }
    return false;
  }

  onUnmounted(() => {
    if (revealTimer) clearTimeout(revealTimer);
  });

  return {
    enabled,
    canEdit: options.canEdit,
    open,
    panelOpen,
    arranging,
    editing,
    mode,
    barMode,
    canUndo: computed(() => options.canUndo?.value ?? false),
    canRedo: computed(() => options.canRedo?.value ?? false),
    onUndo: () => {
      options.undo?.();
    },
    onRedo: () => {
      options.redo?.();
    },
    document,
    currentTrack,
    dimChrome,
    headerDimHeld,
    chromeRevealed,
    holdHeaderDim,
    releaseHeaderDim,
    selectedOverlayId,
    exportingGif,
    exportingHtml,
    repeat,
    locked,
    addPointArmed,
    attachTarget,
    playback,
    hasFrame,
    revealChrome,
    toggleOpen: toggle,
    togglePanel,
    start,
    stop,
    toggle,
    regenerate,
    ensureScenes,
    onCreateTrack,
    onRenameTrack,
    onDeleteTrack,
    onDuplicateTrack,
    onSelectTrack,
    onToggleOverlays,
    onCapture,
    onUpdateFrame,
    onDwellSeconds,
    onTransitionSeconds,
    onPathKind,
    onDuplicateViewpoint,
    onMoveViewpoint,
    onAddEffect,
    onUpdateEffect,
    onDuplicateEffect,
    onMoveEffect,
    onRemoveEffect,
    onRemoveViewpoint,
    onInsertPoint,
    onMovePoint,
    onRemovePoint,
    onMoveControl,
    onAddOverlay,
    onChangeOverlay,
    onRemoveOverlay,
    onExportGif,
    onExportHtml,
    selectViewpoint,
    bindShortcuts,
    handlePlayerKey,
  };
}
