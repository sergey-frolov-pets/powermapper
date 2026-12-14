// @vitest-environment jsdom

import { computed, createApp, h, nextTick, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import PresentationPanel from "@/components/presentation/PresentationPanel.vue";
import { presentationSessionKey, type PresentationSession } from "@/components/presentation/presentation-session";
import type { TranslateFn } from "@/core/present/locale";
import type { PresentationDocument, PresentationTrack, Viewpoint } from "@/core/present/types";

const translate = ((key: string, params?: Record<string, string | number>) => {
  if (key === "presentation.trackDuplicate") {
    return "Дублировать трек";
  }
  if (key === "presentation.trackCopy") {
    return `${params?.name ?? ""} — копия`;
  }
  if (key === "presentation.trackDefault") {
    return `Трек ${params?.n ?? ""}`;
  }
  if (key === "presentation.frameEffects") {
    return `Эффекты кадра ${params?.n ?? ""}`;
  }
  return key;
}) as TranslateFn;

function track(name: string, viewpoints: Viewpoint[] = []): PresentationTrack {
  return {
    id: `track-${name}`,
    name,
    viewpoints,
    transitions: [],
    overlays: [],
  };
}

function emptyViewpoint(): Viewpoint {
  return {
    id: "view-1",
    anchor: { x: 0.5, y: 0.5 },
    scale: 1,
    dwellMs: 2000,
    effects: [],
  };
}

function mountPanel(options: { mode: "view" | "edit"; tracks: PresentationTrack[] }) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const mode = ref(options.mode);
  const onDuplicateTrack = vi.fn();
  const onClose = vi.fn();
  const documentRef = ref<PresentationDocument>({
    version: 1,
    activeTrackId: options.tracks[0]?.id ?? "",
    showOverlays: true,
    tracks: options.tracks,
  });
  const viewpointIndex = ref(0);
  const barMode = ref<"play" | "arrange">("play");
  const onUndo = vi.fn();
  const onRedo = vi.fn();
  const session = {
    enabled: computed(() => true),
    canEdit: computed(() => true),
    panelOpen: computed(() => true),
    mode,
    document: documentRef,
    currentTrack: computed(() => documentRef.value.tracks[0] ?? null),
    hasFrame: computed(() => false),
    holdHeaderDim: vi.fn(),
    onSelectTrack: vi.fn(),
    onCreateTrack: vi.fn(),
    onDeleteTrack: vi.fn(),
    onDuplicateTrack,
    onToggleOverlays: vi.fn(),
    onRenameTrack: vi.fn(),
    onCapture: vi.fn(),
    onUpdateFrame: vi.fn(),
    onDuplicateViewpoint: vi.fn(),
    onMoveViewpoint: vi.fn(),
    onAddEffect: vi.fn(),
    onUpdateEffect: vi.fn(),
    onDuplicateEffect: vi.fn(),
    onMoveEffect: vi.fn(),
    onRemoveEffect: vi.fn(),
    onRemoveViewpoint: vi.fn(),
    onDwellSeconds: vi.fn(),
    onTransitionSeconds: vi.fn(),
    onPathKind: vi.fn(),
    onRemovePoint: vi.fn(),
    onAddOverlay: vi.fn(),
    onChangeOverlay: vi.fn(),
    onRemoveOverlay: vi.fn(),
    selectViewpoint: vi.fn(),
    addPointArmed: ref(false),
    attachTarget: ref("viewpoint"),
    selectedOverlayId: ref<string | null>(null),
    exportingGif: ref(false),
    onExportGif: vi.fn(),
    exportingHtml: ref(false),
    onExportHtml: vi.fn(),
    close: onClose,
    repeat: ref(false),
    barMode,
    canUndo: computed(() => true),
    canRedo: computed(() => false),
    onUndo,
    onRedo,
    playback: {
      playing: ref(false),
      viewpointIndex,
      togglePlay: vi.fn(),
      step: vi.fn(),
      pause: vi.fn(),
      goToViewpoint: vi.fn(),
    },
  } as unknown as PresentationSession;

  const app = createApp({
    setup() {
      return () => h(PresentationPanel, { t: translate });
    },
  });
  app.provide(presentationSessionKey, session);
  app.mount(host);

  return {
    host,
    mode,
    barMode,
    onUndo,
    onDuplicateTrack,
    onClose,
    unmount() {
      app.unmount();
      host.remove();
    },
  };
}

describe("presentation track duplicate button", () => {
  const mounted: Array<{ unmount: () => void }> = [];

  afterEach(() => {
    for (const panel of mounted.splice(0)) {
      panel.unmount();
    }
  });

  it("duplicates the active track from edit mode and stays hidden while viewing", async () => {
    const panel = mountPanel({ mode: "view", tracks: [track("Обход")] });
    mounted.push(panel);
    await nextTick();

    expect(panel.host.querySelector("[aria-label='Дублировать трек']")).toBeNull();

    panel.mode.value = "edit";
    await nextTick();

    const button = panel.host.querySelector("[aria-label='Дублировать трек']");
    expect(button).toBeInstanceOf(HTMLButtonElement);
    expect((button as HTMLButtonElement).disabled).toBe(false);
    button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(panel.onDuplicateTrack).toHaveBeenCalledWith("Обход — копия");
  });

  it("disables duplication when the presentation has no track", async () => {
    const panel = mountPanel({ mode: "edit", tracks: [] });
    mounted.push(panel);
    await nextTick();

    const button = panel.host.querySelector("[aria-label='Дублировать трек']");
    expect(button).toBeInstanceOf(HTMLButtonElement);
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it("names the empty effect row after the selected frame", async () => {
    const panel = mountPanel({
      mode: "edit",
      tracks: [track("Обход", [emptyViewpoint()])],
    });
    mounted.push(panel);
    await nextTick();

    expect(panel.host.textContent).toContain("Эффекты кадра 1");
    expect(panel.host.querySelector("[aria-label='presentation.effectAdd']")).toBeInstanceOf(HTMLButtonElement);
  });

  it("switches the collapsed bar between playback and undo", async () => {
    const panel = mountPanel({ mode: "view", tracks: [track("Обход")] });
    mounted.push(panel);
    await nextTick();

    const playbackMode = panel.host.querySelector("[aria-label='presentation.playbackMode']");
    expect(playbackMode).toBeInstanceOf(HTMLButtonElement);
    expect(panel.host.querySelectorAll("[aria-label='presentation.playbackMode']")).toHaveLength(1);
    expect(panel.host.querySelector("[aria-label='presentation.arrangeMode']")).toBeNull();
    expect(playbackMode?.querySelector(".lucide-move")).toBeInstanceOf(SVGElement);
    expect(playbackMode?.querySelector(".lucide-clapperboard")).toBeNull();
    expect(panel.host.textContent).toContain("presentation.repeat");
    expect(panel.host.querySelector("[aria-label='presentation.first']")).toBeInstanceOf(HTMLButtonElement);
    expect(panel.host.querySelector("[aria-label='editor.undo']")).toBeNull();

    panel.host.querySelector("[aria-label='presentation.playbackMode']")
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();

    expect(panel.barMode.value).toBe("arrange");
    const arrangeMode = panel.host.querySelector("[aria-label='presentation.arrangeMode']");
    expect(panel.host.querySelector("[aria-label='presentation.playbackMode']")).toBeNull();
    expect(panel.host.querySelectorAll("[aria-label='presentation.arrangeMode']")).toHaveLength(1);
    expect(arrangeMode?.querySelector(".lucide-clapperboard")).toBeInstanceOf(SVGElement);
    expect(arrangeMode?.querySelector(".lucide-move")).toBeNull();
    expect(panel.host.textContent).not.toContain("presentation.repeat");
    const undo = panel.host.querySelector("[aria-label='editor.undo']");
    expect(undo).toBeInstanceOf(HTMLButtonElement);
    expect((undo as HTMLButtonElement).disabled).toBe(false);
    expect(panel.host.querySelector("[aria-label='presentation.first']")).toBeNull();
    undo?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(panel.onUndo).toHaveBeenCalledOnce();
  });

  it("closes the presentation from the cross on the dock", async () => {
    const panel = mountPanel({ mode: "view", tracks: [track("Обход")] });
    mounted.push(panel);
    await nextTick();

    const button = panel.host.querySelector("[data-testid='presentation-close']");
    expect(button).toBeInstanceOf(HTMLButtonElement);
    expect(button?.getAttribute("aria-label")).toBe("presentation.close");
    button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(panel.onClose).toHaveBeenCalledOnce();
  });
});
