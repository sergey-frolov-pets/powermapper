<script setup lang="ts">
import { computed, ref, watch } from "vue";
import PowerCanvas from "@/components/PowerCanvas.vue";
import PresentationBar from "@/components/PresentationBar.vue";
import PresentationEditor from "@/components/PresentationEditor.vue";
import InspectorPanel from "@/components/InspectorPanel.vue";
import { usePresentationFullscreen } from "@/composables/usePresentationFullscreen";
import type { PanelSpec } from "@/core/edit/panel";
import type { CardView } from "@/core/layout";
import type { LayoutResult } from "@/core/layout";
import type { Person, PowerMapDoc, Relation } from "@/core/model/doc";
import type { PresentationPathKind, PresentationTrack } from "@/core/present";
import { announceSelection } from "@/core/a11y/announce";
import {
  describeSelection,
  isSelectionEmpty,
  type Selection,
  type Target,
} from "@/core/selection";

const props = defineProps<{
  doc: PowerMapDoc | null;
  layout: LayoutResult | null;
  cardView: CardView;
  mono: boolean;
  selection: Selection;
  panel: PanelSpec | null;
  notice: string;
  coarsePointer: boolean;
  inspectTarget: Target | null;
  panelOpen: boolean;
  inspectorPeople: Person[];
  inspectorRelation: Relation | null;
  inspectorAt: { x: number; y: number } | null;
  inspectorWaypoint: number | null;
  photoError: string | null;
  pendingDelete: { cards: string[]; edges: string[] } | null;
  presentOpen?: boolean;
  presentPlaying?: boolean;
  presentIndex?: number;
  presentTotal?: number;
  presentNote?: string;
  presentTrack?: PresentationTrack | null;
}>();

const emit = defineEmits<{
  panelAction: [id: string];
  spotMenu: [point: { x: number; y: number }, screen: { x: number; y: number }];
  move: [id: string, x: number, y: number];
  moveMany: [moves: { id: string; x: number; y: number }[]];
  expandTeam: [teamId: string];
  pick: [target: Target | null, additive: boolean];
  inspect: [target: Target];
  marquee: [selection: Selection, additive: boolean];
  context: [target: Target | null, point: { x: number; y: number }, screen: { x: number; y: number }];
  link: [from: string, to: string];
  route: [id: string, via: { x: number; y: number }[]];
  waypoint: [id: string, index: number];
  waypointRemove: [id: string, index: number];
  openInspector: [];
  clearSelection: [];
  doDelete: [];
  cancelDelete: [];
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
  duplicate: [];
  unpin: [id: string];
  addRelation: [from: string, to: string, kind: Relation["kind"]];
  photoUpload: [file: File];
  photoReset: [];
  closeInspector: [];
  presentPlay: [];
  presentStop: [];
  presentPrev: [];
  presentNext: [];
  presentRegenerate: [];
  presentExportGif: [];
  presentExportHtml: [];
  presentSelect: [index: number];
  presentDwell: [viewpointId: string, seconds: number];
  presentTransition: [transitionId: string, seconds: number];
  presentPath: [transitionId: string, kind: PresentationPathKind];
  presentNoteEdit: [viewpointId: string, text: string];
  presentCapture: [];
  presentUpdateFrame: [];
  presentRemove: [];
  presentMove: [direction: -1 | 1];
}>();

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
  <section class="stage" :class="{ 'is-presenting': presentOpen }">
    <div ref="canvasWrapRef" class="canvas-wrap" :class="{ 'is-fullscreen': fullscreen.active.value }">
      <PowerCanvas
        v-if="doc && layout"
        ref="canvasRef"
        :doc="doc"
        :layout="layout"
        :view="cardView"
        :mono="mono"
        :selection="selection"
        :panel="panel"
        @panel-action="emit('panelAction', $event)"
        @spot-menu="(p, s) => emit('spotMenu', p, s)"
        @move="(id, x, y) => emit('move', id, x, y)"
        @move-many="emit('moveMany', $event)"
        @expand-team="emit('expandTeam', $event)"
        @pick="(t, a) => emit('pick', t, a)"
        @inspect="emit('inspect', $event)"
        @marquee="(s, a) => emit('marquee', s, a)"
        @context="(t, p, s) => emit('context', t, p, s)"
        @link="(from, to) => emit('link', from, to)"
        @route="(id, via) => emit('route', id, via)"
        @waypoint="(id, i) => emit('waypoint', id, i)"
        @waypoint-remove="(id, i) => emit('waypointRemove', id, i)"
      />
      <p class="visually-hidden" role="status" aria-live="polite">{{ selectionAnnounce }}</p>
      <p v-if="notice" class="notice" role="status">{{ notice }}</p>
      <PresentationBar
        v-if="presentOpen"
        :playing="Boolean(presentPlaying)"
        :index="presentIndex ?? 0"
        :total="presentTotal ?? 0"
        :note="presentNote"
        :fullscreen="fullscreen.active.value"
        @play="emit('presentPlay')"
        @stop="emit('presentStop')"
        @prev="emit('presentPrev')"
        @next="emit('presentNext')"
        @regenerate="emit('presentRegenerate')"
        @fullscreen="fullscreen.toggle()"
        @export-gif="emit('presentExportGif')"
        @export-html="emit('presentExportHtml')"
      />
      <div v-if="!isSelectionEmpty(selection)" class="selection-bar" aria-label="Выделение">
        <span>{{ describeSelection(selection) }}</span>
        <button v-if="inspectTarget" type="button" :class="{ primary: coarsePointer }" @click="emit('openInspector')">
          Свойства
        </button>
        <button type="button" @click="emit('clearSelection')">Снять</button>
      </div>
      <div v-if="pendingDelete" class="confirm-bar">
        <span>
          Удалить{{ pendingDelete.cards.length ? ` карточек: ${pendingDelete.cards.length}` : "" }}{{ pendingDelete.cards.length && pendingDelete.edges.length ? " и" : "" }}{{ pendingDelete.edges.length ? ` связей: ${pendingDelete.edges.length}` : "" }}?
        </span>
        <button type="button" class="danger" @click="emit('doDelete')">Удалить</button>
        <button type="button" @click="emit('cancelDelete')">Отмена</button>
      </div>
      <div v-if="!doc" class="empty">
        <div class="empty-card">
          <p class="empty-title">Карта не загружена</p>
          <p class="empty-note">Откройте пример или вставьте Mermaid-схему во вкладке импорта.</p>
          <div class="empty-actions">
            <button type="button" class="btn btn-primary" data-testid="open-sample" @click="emit('startSample')">Открыть пример</button>
            <button type="button" class="btn" @click="emit('openImport')">Импорт</button>
          </div>
        </div>
      </div>
    </div>

    <PresentationEditor
      v-if="presentOpen && !fullscreen.active.value"
      :track="presentTrack ?? null"
      :index="presentIndex ?? 0"
      @select="emit('presentSelect', $event)"
      @dwell="(id, s) => emit('presentDwell', id, s)"
      @transition-ms="(id, s) => emit('presentTransition', id, s)"
      @path="(id, kind) => emit('presentPath', id, kind)"
      @note="(id, text) => emit('presentNoteEdit', id, text)"
      @capture="emit('presentCapture')"
      @update-frame="emit('presentUpdateFrame')"
      @remove="emit('presentRemove')"
      @move="emit('presentMove', $event)"
    />

    <InspectorPanel
      v-else-if="doc && panelOpen && (inspectorPeople.length || inspectorRelation)"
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
      @duplicate="emit('duplicate')"
      @unpin="emit('unpin', $event)"
      @add-relation="(from, to, kind) => emit('addRelation', from, to, kind)"
      @photo-upload="emit('photoUpload', $event)"
      @photo-reset="emit('photoReset')"
      @close="emit('closeInspector')"
    />
  </section>
</template>
