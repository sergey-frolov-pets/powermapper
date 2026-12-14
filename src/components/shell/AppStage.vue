<script setup lang="ts">
import { computed, provide, ref, watch } from "vue";
import PowerCanvas from "@/components/PowerCanvas.vue";
import PresentationPanel from "@/components/presentation/PresentationPanel.vue";
import PresentationStage from "@/components/presentation/PresentationStage.vue";
import InspectorPanel from "@/components/InspectorPanel.vue";
import { presentationSessionKey } from "@/components/presentation/presentation-session";
import { useAppLocale } from "@/composables/useAppLocale";
import { usePresentationFullscreen } from "@/composables/usePresentationFullscreen";
import ActionIcon from "@/components/icons/ActionIcon.vue";
import { tt } from "@/constants/tooltipMessages";
import { translatePresentation } from "@/core/present/locale";
import type { PanZoomSnapshot } from "@/core/present/pan-zoom-snapshot";
import type { PanelSpec } from "@/core/edit/panel";
import type { CardView } from "@/core/layout";
import type { LayoutResult } from "@/core/layout";
import type { Person, PowerMapDoc, Relation } from "@/core/model/doc";
import { announceSelection } from "@/core/a11y/announce";
import { type Selection, type Target } from "@/core/selection";
import type { usePresentationSession } from "@/composables/usePresentationSession";

type PresentationSession = ReturnType<typeof usePresentationSession>;

const props = defineProps<{
  doc: PowerMapDoc | null;
  layout: LayoutResult | null;
  cardView: CardView;
  mono: boolean;
  selection: Selection;
  panel: PanelSpec | null;
  labelMoveEdge?: string | null;
  notice: string;
  panelOpen: boolean;
  inspectorPeople: Person[];
  inspectorRelation: Relation | null;
  inspectorAt: { x: number; y: number } | null;
  inspectorWaypoint: number | null;
  photoError: string | null;
  pendingDelete: { cards: string[]; edges: string[] } | null;
  presentOpen?: boolean;
  presentSession: PresentationSession;
  /** Библиотека без сохранённых карт — вместо «Из библиотеки» показать пример. */
  libraryEmpty?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  undoTitle?: string;
  redoTitle?: string;
}>();

const emit = defineEmits<{
  panelAction: [id: string];
  spotMenu: [point: { x: number; y: number }, screen: { x: number; y: number }];
  move: [id: string, x: number, y: number, prev?: { x: number; y: number }];
  moveMany: [moves: { id: string; x: number; y: number; prev?: { x: number; y: number } }[]];
  expandTeam: [teamId: string];
  pick: [target: Target | null, additive: boolean];
  inspect: [target: Target];
  marquee: [selection: Selection, additive: boolean];
  context: [target: Target | null, point: { x: number; y: number }, screen: { x: number; y: number }];
  link: [from: string, to: string];
  route: [
    id: string,
    via: { x: number; y: number }[],
    sides?: {
      fromSide?: "top" | "bottom" | "left" | "right";
      toSide?: "top" | "bottom" | "left" | "right";
      fromAlong?: number;
      toAlong?: number;
    },
  ];
  labelMove: [id: string, at: { x: number; y: number }];
  waypoint: [id: string, index: number];
  waypointRemove: [id: string, index: number];
  doDelete: [];
  cancelDelete: [];
  startNew: [];
  openLibrary: [];
  startSample: [];
  openImport: [];
  patch: [id: string, patch: Partial<Person>];
  patchMany: [ids: string[], patch: Partial<Person>];
  relationPatch: [id: string, patch: Partial<Relation>];
  waypointRemoveInPanel: [index: number];
  waypointPickInPanel: [index: number];
  selectRelation: [id: string];
  deleteRelations: [ids: string[]];
  askDelete: [];
  copy: [];
  unpin: [id: string];
  addRelation: [from: string, to: string, kind: Relation["kind"]];
  photoUpload: [file: File];
  photoReset: [];
  closeInspector: [];
  presentStop: [];
  presentRegenerate: [];
  undo: [];
  redo: [];
}>();

const { locale } = useAppLocale();
function t(key: string, vars?: Record<string, string | number>): string {
  return tt(key, locale.value, vars);
}

const deleteAsk = computed(() => {
  const pending = props.pendingDelete;
  if (!pending) return "";
  const cards = pending.cards.length ? t("shell.deleteCards", { count: pending.cards.length }) : "";
  const edges = pending.edges.length ? t("shell.deleteEdges", { count: pending.edges.length }) : "";
  const join = pending.cards.length && pending.edges.length ? t("shell.deleteJoin") : "";
  return t("shell.deleteAsk", { cards, join, edges });
});

const canvasRef = ref<InstanceType<typeof PowerCanvas> | null>(null);
const inspectorRef = ref<InstanceType<typeof InspectorPanel> | null>(null);
const canvasWrapRef = ref<HTMLElement | null>(null);
const fullscreen = usePresentationFullscreen(canvasWrapRef);

watch(
  () => props.presentOpen,
  (open) => {
    if (!open && fullscreen.active.value) void fullscreen.exit();
  },
);

const selectionAnnounce = computed(() => announceSelection(props.doc, props.selection));

// Объект сессии стабилен (создаётся один раз в usePresentationMode).
provide(presentationSessionKey, props.presentSession);
const presentSession = computed(() => props.presentSession);

const effectsLive = computed(
  () =>
    Boolean(
      presentSession.value.playback.playing.value
        || presentSession.value.playback.animating.value,
    ),
);

/** Снимок камеры в контракте PresentationStage (нормализованные оверлеи). */
const presentSnapshot = computed<PanZoomSnapshot>(() => {
  const pan = canvasRef.value?.pan;
  const tx = pan?.tx.value ?? 0;
  const ty = pan?.ty.value ?? 0;
  const scale = pan?.scale.value || 1;
  const layout = props.layout;
  const origin = layout?.origin ?? { x: 0, y: 0 };
  return {
    panX: tx + origin.x * scale,
    panY: ty + origin.y * scale,
    scale,
    imageWidth: layout?.width ?? 1,
    imageHeight: layout?.height ?? 1,
    isDragging: false,
    isPinching: false,
  };
});

defineExpose({
  fit: () => canvasRef.value?.fit(),
  isDragging: () => Boolean(canvasRef.value?.isDragging()),
  isLocked: () => Boolean(canvasRef.value?.locked),
  pointerWorld: () => canvasRef.value?.pointerWorld?.() ?? null,
  focusPersonId: () => inspectorRef.value?.focusId(),
  focusCanvas: () => canvasRef.value?.focusHost?.(),
  applyCamera: (tx: number, ty: number, scale: number) => canvasRef.value?.applyCamera(tx, ty, scale),
  getCamera: () => canvasRef.value?.getCamera() ?? { tx: 0, ty: 0, scale: 1, w: 0, h: 0 },
  setPresentationLock: (on: boolean) => canvasRef.value?.setPresentationLock(on),
  viewSize: () => canvasRef.value?.viewSize() ?? { w: 0, h: 0 },
  enterFullscreen: () => fullscreen.enter(),
  exitFullscreen: () => fullscreen.exit(),
  toggleFullscreen: () => fullscreen.toggle(),
});
</script>

<template>
  <section
    class="stage"
    :class="{ 'is-presenting': presentOpen }"
    style="--surface: var(--ui-surface); --text: var(--ui-ink); --text-muted: var(--ui-ink-2); --border: var(--ui-border); --accent: var(--ui-accent);"
  >
    <div
      ref="canvasWrapRef"
      class="canvas-wrap"
      :class="{ 'is-fullscreen': fullscreen.active.value }"
      @pointerdown="presentSession?.revealChrome($event)"
    >
      <div v-if="doc && !presentOpen" class="canvas-history" role="toolbar" :aria-label="t('sidebar.undo')">
        <button
          type="button"
          data-testid="canvas-undo"
          :title="undoTitle || t('sidebar.undo')"
          :aria-label="undoTitle || t('sidebar.undo')"
          :disabled="!canUndo"
          @click="emit('undo')"
        >
          <ActionIcon name="undo" />
        </button>
        <button
          type="button"
          data-testid="canvas-redo"
          :title="redoTitle || t('sidebar.redo')"
          :aria-label="redoTitle || t('sidebar.redo')"
          :disabled="!canRedo"
          @click="emit('redo')"
        >
          <ActionIcon name="redo" />
        </button>
      </div>
      <PowerCanvas
        v-if="doc && layout"
        ref="canvasRef"
        :doc="doc"
        :layout="layout"
        :view="cardView"
        :mono="mono"
        :selection="selection"
        :panel="panel"
        :label-move-edge="labelMoveEdge"
        :presenting="Boolean(presentOpen)"
        @panel-action="emit('panelAction', $event)"
        @spot-menu="(p, s) => emit('spotMenu', p, s)"
        @move="(id, x, y, prev) => emit('move', id, x, y, prev)"
        @move-many="emit('moveMany', $event)"
        @expand-team="emit('expandTeam', $event)"
        @pick="(t, a) => emit('pick', t, a)"
        @inspect="emit('inspect', $event)"
        @marquee="(s, a) => emit('marquee', s, a)"
        @context="(t, p, s) => emit('context', t, p, s)"
        @link="(from, to) => emit('link', from, to)"
        @route="(id, via, sides) => emit('route', id, via, sides)"
        @label-move="(id, at) => emit('labelMove', id, at)"
        @waypoint="(id, i) => emit('waypoint', id, i)"
        @waypoint-remove="(id, i) => emit('waypointRemove', id, i)"
      />
      <PresentationStage
        v-if="presentOpen && presentSession"
        :snapshot="presentSnapshot"
        :effects-live="effectsLive"
        :effect-elapsed-ms="presentSession.playback.phaseElapsedMs.value"
        :track="presentSession.currentTrack.value"
        :arranging="presentSession.arranging.value"
        :editing="presentSession.editing.value"
        :show-overlays="presentSession.document.value?.showOverlays !== false"
        :viewpoint-index="presentSession.playback.viewpointIndex.value"
        :phase="presentSession.playback.phase.value"
        :travel-origin="presentSession.playback.travelOrigin.value"
        :selected-overlay-id="presentSession.selectedOverlayId.value"
        :add-point-armed="presentSession.addPointArmed.value"
        @insert-point="presentSession.onInsertPoint"
        @move-point="presentSession.onMovePoint"
        @move-control="presentSession.onMoveControl"
        @select-overlay="presentSession.selectedOverlayId.value = $event"
        @change-overlay="presentSession.onChangeOverlay"
      />
      <p class="visually-hidden" role="status" aria-live="polite">{{ selectionAnnounce }}</p>
      <p v-if="notice && !presentOpen" class="notice" role="status">{{ notice }}</p>
      <div v-if="presentOpen" class="present-extra" role="toolbar" :aria-label="t('shell.presentExtra')">
        <button type="button" class="btn" data-testid="present-rebuild" @click="emit('presentRegenerate')">
          {{ t("shell.presentRebuild") }}
        </button>
        <button
          type="button"
          class="btn"
          data-testid="present-fullscreen"
          :aria-pressed="fullscreen.active.value"
          @click="fullscreen.toggle()"
        >
          {{ fullscreen.active.value ? t("shell.fullscreenExit") : t("shell.fullscreen") }}
        </button>
        <button type="button" class="btn" data-testid="present-stop" @click="emit('presentStop')">{{ t("shell.close") }}</button>
      </div>
      <div v-if="pendingDelete" class="confirm-bar">
        <span>{{ deleteAsk }}</span>
        <button type="button" class="danger" @click="emit('doDelete')">{{ t("shell.delete") }}</button>
        <button type="button" @click="emit('cancelDelete')">{{ t("shell.cancel") }}</button>
      </div>
      <div v-if="!doc" class="empty">
        <div class="empty-card">
          <p class="empty-title">{{ t("shell.emptyTitle") }}</p>
          <p class="empty-note">
            {{ libraryEmpty ? t("shell.emptyNoteFresh") : t("shell.emptyNote") }}
          </p>
          <div class="empty-actions">
            <button type="button" class="btn btn-primary" data-testid="new-map" @click="emit('startNew')">{{ t("shell.newMap") }}</button>
            <button
              v-if="libraryEmpty"
              type="button"
              class="btn"
              data-testid="open-sample"
              @click="emit('startSample')"
            >
              {{ t("shell.openSample") }}
            </button>
            <button
              v-else
              type="button"
              class="btn"
              data-testid="open-library"
              @click="emit('openLibrary')"
            >
              {{ t("shell.fromLibrary") }}
            </button>
            <button type="button" class="btn" data-testid="open-import" @click="emit('openImport')">{{ t("shell.import") }}</button>
          </div>
        </div>
      </div>
    </div>

    <PresentationPanel
      v-if="presentOpen && presentSession && !fullscreen.active.value"
      :t="translatePresentation"
    />

    <InspectorPanel
      v-else-if="doc && panelOpen && (inspectorPeople.length || inspectorRelation) && !presentOpen"
      ref="inspectorRef"
      :doc="doc"
      :people="inspectorPeople"
      :relation="inspectorRelation"
      :at="inspectorAt"
      :waypoint="inspectorWaypoint"
      :photo-error="photoError"
      @patch="(id, patch) => emit('patch', id, patch)"
      @patch-many="(ids, patch) => emit('patchMany', ids, patch)"
      @relation-patch="(id, patch) => emit('relationPatch', id, patch)"
      @waypoint-remove="emit('waypointRemoveInPanel', $event)"
      @waypoint-pick="emit('waypointPickInPanel', $event)"
      @select-relation="emit('selectRelation', $event)"
      @delete-relations="emit('deleteRelations', $event)"
      @delete="emit('askDelete')"
      @copy="emit('copy')"
      @unpin="emit('unpin', $event)"
      @add-relation="(from, to, kind) => emit('addRelation', from, to, kind)"
      @photo-upload="emit('photoUpload', $event)"
      @photo-reset="emit('photoReset')"
      @close="emit('closeInspector')"
    />
  </section>
</template>

<style scoped>
.present-extra {
  position: absolute;
  right: 12px;
  top: 12px;
  z-index: 7;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.present-extra .btn {
  border: 1px solid var(--ui-border);
  background: var(--ui-surface);
  color: var(--ui-ink);
  border-radius: 8px;
  padding: 0.35rem 0.7rem;
  font: inherit;
  cursor: pointer;
}
</style>
