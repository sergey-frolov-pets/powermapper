<script setup lang="ts">
import PersonCard from "./PersonCard.vue";
import TeamFrameNode from "./canvas/TeamFrameNode.vue";
import TeamFrameLabel from "./canvas/TeamFrameLabel.vue";
import LinkEdge from "./canvas/LinkEdge.vue";
import EdgeHits from "./canvas/EdgeHits.vue";
import EdgeWaypoints from "./canvas/EdgeWaypoints.vue";
import EdgeAnchors from "./canvas/EdgeAnchors.vue";
import CanvasLegend from "./canvas/CanvasLegend.vue";
import MiniMap from "./canvas/MiniMap.vue";
import CommsTable from "./canvas/CommsTable.vue";
import ActionPanel from "./ActionPanel.vue";
import ActionIcon from "./icons/ActionIcon.vue";
import type { PanelSpec } from "@/core/edit/panel";
import type { LayoutResult } from "@/core/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import type { CardView } from "@/core/layout";
import { photoHref } from "@/core/render/avatar";
import { COMMS_DRAG_ID, LEGEND_DRAG_ID } from "@/core/render/legend";
import type { Selection } from "@/core/selection";
import { computed, nextTick, ref, watch } from "vue";
import { usePowerCanvas } from "@/composables/usePowerCanvas";
import { canvasAriaLabel } from "@/core/a11y/announce";
import { parseZoomPercent } from "@/composables/usePanZoom";

const props = defineProps<{
  doc: PowerMapDoc;
  layout: LayoutResult;
  view?: CardView;
  mono?: boolean;
  selection?: Selection;
  picked?: { edge: string; index: number } | null;
  panel?: PanelSpec | null;
  labelMoveEdge?: string | null;
  /** Скрыть подсказки и тулбар холста (режим презентации). */
  presenting?: boolean;
}>();

const hostAriaLabel = computed(() => canvasAriaLabel(props.doc));

const emit = defineEmits<{
  pick: [target: import("@/core/selection").Target | null, additive: boolean];
  marquee: [selection: Selection, additive: boolean];
  move: [id: string, x: number, y: number, prev?: { x: number; y: number }];
  moveMany: [moves: { id: string; x: number; y: number; prev?: { x: number; y: number } }[]];
  context: [
    target: import("@/core/selection").Target | null,
    point: { x: number; y: number },
    screen: { x: number; y: number },
  ];
  link: [from: string, to: string];
  inspect: [target: import("@/core/selection").Target];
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
  waypoint: [id: string, index: number];
  waypointRemove: [id: string, index: number];
  panelAction: [id: string];
  spotMenu: [point: { x: number; y: number }, screen: { x: number; y: number }];
  expandTeam: [teamId: string];
  labelMove: [id: string, at: { x: number; y: number }];
}>();

const {
  host, svg, size, pan, locked, toggleLock, multiSelect, toggleMultiSelect, scoreLegend, legendAt,
  selectedCards, selectedEdges, selectedTeams,
  waypointEdges, anchorEdges, linkEdges, comms, commsAt, marqueeRect, orderedFrames, orderedCards,
  linking, linkTarget, spaceDown, dragging, panelPos, fit, applyCamera, getCamera, setPresentationLock,
  isDragging, gestureActive, pointerWorld, overlayDragOffset,
  onWheel, onMiniNavigate, onContextMenu, onCanvasTouchDown, onBackgroundDown, onLinkStart,
  onCardDown, onLegendDown, onCommsDown, onEdgeDown, onFrameDown, onLabelGrab, onWaypointGrab,
  onWaypointRemove, onAnchorGrab, onPointerMove, onPointerUp, onPointerCancel,
} = usePowerCanvas(props, emit);

defineExpose({
  fit,
  isDragging,
  locked,
  toggleLock,
  multiSelect,
  toggleMultiSelect,
  pointerWorld,
  applyCamera,
  getCamera,
  setPresentationLock,
  /** Реактивная камера для оверлеев презентации. */
  pan,
  viewSize: () => ({ w: size.value.w, h: size.value.h }),
  focusHost: () => host.value?.focus({ preventScroll: true }),
});

const zoomEditing = ref(false);
const zoomDraft = ref("");
const zoomPercent = computed(() => Math.round(pan.scale.value * 100));
const zoomDisplay = computed(() =>
  zoomEditing.value ? zoomDraft.value : `${zoomPercent.value}%`,
);

watch(zoomPercent, (next) => {
  if (!zoomEditing.value) zoomDraft.value = `${next}%`;
});

/** Кнопки «−»/«+»: шаг зума к центру холста, поле процента синхронизируется. */
function zoomStep(dir: 1 | -1): void {
  const factor = dir > 0 ? 1.25 : 1 / 1.25;
  pan.setScaleAt(size.value.w / 2, size.value.h / 2, pan.scale.value * factor);
  zoomDraft.value = String(Math.round(pan.scale.value * 100)) + "%";
}

function beginZoomEdit(event: FocusEvent): void {
  zoomEditing.value = true;
  zoomDraft.value = String(zoomPercent.value);
  const input = event.target as HTMLInputElement;
  void nextTick(() => input.select());
}

function commitZoomEdit(): void {
  if (!zoomEditing.value) return;
  zoomEditing.value = false;
  const next = parseZoomPercent(zoomDraft.value);
  if (next == null) {
    zoomDraft.value = `${zoomPercent.value}%`;
    return;
  }
  pan.setScaleAt(size.value.w / 2, size.value.h / 2, next);
  zoomDraft.value = `${Math.round(pan.scale.value * 100)}%`;
}

function onZoomKeydown(event: KeyboardEvent): void {
  if (event.key === "Enter") {
    event.preventDefault();
    (event.target as HTMLInputElement).blur();
  } else if (event.key === "Escape") {
    event.preventDefault();
    zoomEditing.value = false;
    zoomDraft.value = `${zoomPercent.value}%`;
    (event.target as HTMLInputElement).blur();
  }
}
</script>

<template>
  <div
    ref="host"
    class="canvas-host"
    tabindex="0"
    role="application"
    :aria-label="hostAriaLabel"
    data-testid="power-canvas"
  >
    <svg
      ref="svg"
      :width="size.w"
      :height="size.h"
      :class="{ grab: spaceDown }"
      aria-hidden="true"
      @wheel="onWheel"
      @dragstart.prevent
      @pointerdown.capture="onCanvasTouchDown"
      @contextmenu.prevent="onContextMenu"
      @pointerdown="onBackgroundDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
    >
      <defs>
        <marker
          id="pm-arrow"
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 8 4 L 0 8 z" fill="context-stroke" />
        </marker>
      </defs>
      <g :transform="pan.transform.value">
        <g class="frames">
          <TeamFrameNode
            v-for="f in orderedFrames"
            :key="f.id"
            :frame="f"
            :selected="selectedTeams.has(f.id)"
            @press="onFrameDown"
          />
        </g>
        <g v-if="layout.markers?.length" class="level-markers">
          <g
            v-for="m in layout.markers"
            :key="m.teamId"
            class="level-marker"
            @pointerdown.stop
            @click.stop="emit('expandTeam', m.teamId)"
          >
            <rect
              :x="m.x"
              :y="m.y"
              :width="m.width"
              :height="m.height"
              rx="11"
            />
            <text :x="m.x + m.width / 2" :y="m.y + m.height / 2 + 4" text-anchor="middle">
              ⋯ {{ m.hidden }}
            </text>
          </g>
        </g>
        <g class="edges">
          <LinkEdge
            v-for="p in linkEdges"
            :key="p.id"
            :link="p"
            :selected="selectedEdges.has(p.id)"
            :show-label="false"
          />
        </g>
        <!-- В режиме сдвига подписи убираем hit этой связи — иначе широкая полоса перекрывает текст. -->
        <EdgeHits
          :edges="labelMoveEdge ? linkEdges.filter((e) => e.id !== labelMoveEdge) : linkEdges"
          @press="onEdgeDown"
        />
        <EdgeAnchors
          v-if="!locked && !gestureActive && anchorEdges.length"
          :edges="anchorEdges"
          @grab="onAnchorGrab"
        />
        <EdgeWaypoints
          v-if="!gestureActive"
          :edges="waypointEdges"
          :picked="picked ?? null"
          @grab="onWaypointGrab"
          @remove="onWaypointRemove"
        />
        <g v-if="dragging && dragging.guides.length" class="guides" aria-hidden="true">
          <line
            v-for="g in dragging.guides"
            :key="`${g.axis}-${g.at}`"
            :x1="g.axis === 'x' ? g.at : g.from"
            :y1="g.axis === 'x' ? g.from : g.at"
            :x2="g.axis === 'x' ? g.at : g.to"
            :y2="g.axis === 'x' ? g.to : g.at"
          />
        </g>
        <PersonCard
          v-for="card in orderedCards"
          :key="card.id"
          :card="card"
          :view="view ?? 'full'"
          :mono="mono ?? false"
          :strip="doc.strip"
          :photo="photoHref(doc, card.person)"
          :selected="selectedCards.has(card.id)"
          :drag="dragging && dragging.items.some((i) => i.id === card.id) ? dragging.offset : null"
          :link-target="linkTarget === card.id"
          @pointerdown="onCardDown($event, card.id)"
          @link-start="onLinkStart($event, card.id)"
        />
        <!-- Подписи связей поверх карточек: иначе «релиз» уходит под людей (BL-194). -->
        <g class="edge-labels">
          <LinkEdge
            v-for="p in linkEdges"
            :key="'label-' + p.id"
            :link="p"
            :selected="selectedEdges.has(p.id)"
            :label-draggable="labelMoveEdge === p.id"
            :show-path="false"
            @label-grab="onLabelGrab"
          />
        </g>
        <!-- Подписи рамок поверх карточек: иначе заголовок команды перекрывается (BL-151). -->
        <g class="frame-labels">
          <TeamFrameLabel
            v-for="f in orderedFrames"
            :key="'label-' + f.id"
            :frame="f"
            :selected="selectedTeams.has(f.id)"
          />
        </g>
        <!-- Легенда и таблица поверх карточек, чтобы драг не прятал их под людьми. -->
        <CanvasLegend
          v-if="scoreLegend && legendAt"
          :box="scoreLegend"
          :x="legendAt.x"
          :y="legendAt.y"
          :drag="overlayDragOffset(LEGEND_DRAG_ID)"
          @press="onLegendDown"
        />
        <CommsTable
          v-if="comms && commsAt"
          :block="comms"
          :x="commsAt.x"
          :y="commsAt.y"
          :drag="overlayDragOffset(COMMS_DRAG_ID)"
          @press="onCommsDown"
        />
        <line
          v-if="linking"
          class="linking"
          :x1="linking.x1"
          :y1="linking.y1"
          :x2="linking.x2"
          :y2="linking.y2"
        />
        <rect
          v-if="marqueeRect"
          :x="marqueeRect.x"
          :y="marqueeRect.y"
          :width="marqueeRect.width"
          :height="marqueeRect.height"
          class="marquee"
          rx="2"
        />
      </g>
    </svg>

    <ActionPanel
      v-if="panel && !locked && !gestureActive && !multiSelect"
      :left="panelPos.left"
      :top="panelPos.top"
      :actions="panel.actions"
      @action="(id) => emit('panelAction', id)"
    />
    <template v-if="!presenting">
      <div class="tools">
        <MiniMap
          embedded
          :layout="layout"
          :scale="pan.scale.value"
          :tx="pan.tx.value"
          :ty="pan.ty.value"
          :view-width="size.w"
          :view-height="size.h"
          :width="148"
          @navigate="onMiniNavigate"
        />
        <div class="tools-row">
          <button
            type="button"
            class="tool-toggle"
            :class="{ on: locked }"
            :aria-pressed="locked"
            :aria-label="locked ? 'Снять замок: элементы снова двигаются' : 'Замок: зафиксировать элементы'"
            :title="
              locked
                ? 'Элементы зафиксированы: протяжка переносит холст, два пальца — зум'
                : 'Зафиксировать элементы, чтобы случайно не сдвинуть'
            "
            @click="toggleLock"
          >
            <!-- Heroicons outline lock-closed / lock-open, MIT © Tailwind Labs -->
            <svg
              v-if="locked"
              class="tool-icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path
                d="M16.5 10.5V6.75C16.5 4.26472 14.4853 2.25 12 2.25C9.51472 2.25 7.5 4.26472 7.5 6.75V10.5M6.75 21.75H17.25C18.4926 21.75 19.5 20.7426 19.5 19.5V12.75C19.5 11.5074 18.4926 10.5 17.25 10.5H6.75C5.50736 10.5 4.5 11.5074 4.5 12.75V19.5C4.5 20.7426 5.50736 21.75 6.75 21.75Z"
              />
            </svg>
            <svg
              v-else
              class="tool-icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path
                d="M13.5 10.5V6.75C13.5 4.26472 15.5147 2.25 18 2.25C20.4853 2.25 22.5 4.26472 22.5 6.75V10.5M3.75 21.75H14.25C15.4926 21.75 16.5 20.7426 16.5 19.5V12.75C16.5 11.5074 15.4926 10.5 14.25 10.5H3.75C2.50736 10.5 1.5 11.5074 1.5 12.75V19.5C1.5 20.7426 2.50736 21.75 3.75 21.75Z"
              />
            </svg>
            <span class="tool-text">Замок</span>
          </button>
          <button
            type="button"
            class="tool-toggle"
            :class="{ on: multiSelect }"
            :aria-pressed="multiSelect"
            :aria-label="
              multiSelect
                ? 'Выключить выбор нескольких: тап снова выделяет одну карточку'
                : 'Несколько: тапом добавлять и снимать карточки из выделения'
            "
            :title="
              multiSelect
                ? 'Режим «несколько»: тап добавляет или снимает карточку, протяжка — панорама'
                : 'Выбирать несколько карточек тапом (как Shift)'
            "
            @click="toggleMultiSelect"
          >
            <!-- Heroicons outline squares-plus, MIT © Tailwind Labs -->
            <svg
              class="tool-icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path
                d="M13.5 16.875H16.875M16.875 16.875H20.25M16.875 16.875V13.5M16.875 16.875V20.25M6 10.5H8.25C9.49264 10.5 10.5 9.49264 10.5 8.25V6C10.5 4.75736 9.49264 3.75 8.25 3.75H6C4.75736 3.75 3.75 4.75736 3.75 6V8.25C3.75 9.49264 4.75736 10.5 6 10.5ZM6 20.25H8.25C9.49264 20.25 10.5 19.2426 10.5 18V15.75C10.5 14.5074 9.49264 13.5 8.25 13.5H6C4.75736 13.5 3.75 14.5074 3.75 15.75V18C3.75 19.2426 4.75736 20.25 6 20.25ZM15.75 10.5H18C19.2426 10.5 20.25 9.49264 20.25 8.25V6C20.25 4.75736 19.2426 3.75 18 3.75H15.75C14.5074 3.75 13.5 4.75736 13.5 6V8.25C13.5 9.49264 14.5074 10.5 15.75 10.5Z"
              />
            </svg>
            <span class="tool-text">Несколько</span>
          </button>
          <button
            type="button"
            class="fit"
            aria-label="Вписать в окно"
            title="Вписать в окно"
            @click="fit"
          >
            <ActionIcon name="fit" />
          </button>
          <button
            type="button"
            class="zoom-step"
            aria-label="Уменьшить масштаб"
            title="Уменьшить масштаб"
            @click="zoomStep(-1)"
          >
            <ActionIcon name="zoom-out" />
          </button>
          <input
            class="zoom"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            spellcheck="false"
            aria-label="Масштаб в процентах"
            title="Масштаб, Enter — применить"
            :value="zoomDisplay"
            @focus="beginZoomEdit"
            @input="zoomDraft = ($event.target as HTMLInputElement).value"
            @blur="commitZoomEdit"
            @keydown="onZoomKeydown"
          />
          <button
            type="button"
            class="zoom-step"
            aria-label="Увеличить масштаб"
            title="Увеличить масштаб"
            @click="zoomStep(1)"
          >
            <ActionIcon name="zoom-in" />
          </button>
        </div>
      </div>
      <p v-if="multiSelect" class="hint hint-mouse">несколько: клик добавляет/снимает · протяжка — панорама · рамка — добавить</p>
      <p v-else-if="locked" class="hint hint-mouse">замок включён: элементы зафиксированы · протяжка — панорама · Shift+протяжка — рамка выделения</p>
      <p v-else class="hint hint-mouse">рамка — выделение · Shift — добавить · пробел или средняя кнопка — панорама</p>
      <p v-if="multiSelect" class="hint hint-touch">несколько: тап — добавить/снять · тяните — панорама · два пальца — зум</p>
      <p v-else-if="locked" class="hint hint-touch">замок включён: тап — выделить · тяните — панорама · два пальца — зум</p>
      <p v-else class="hint hint-touch">тап — выделить · второй тап — свойства · тяните карточку · два пальца — зум</p>
    </template>
  </div>
</template>

