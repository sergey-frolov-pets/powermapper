<script setup lang="ts">
import PersonCard from "./PersonCard.vue";
import TeamFrameNode from "./canvas/TeamFrameNode.vue";
import TeamFrameLabel from "./canvas/TeamFrameLabel.vue";
import LinkEdge from "./canvas/LinkEdge.vue";
import EdgeHits from "./canvas/EdgeHits.vue";
import EdgeWaypoints from "./canvas/EdgeWaypoints.vue";
import CanvasLegend from "./canvas/CanvasLegend.vue";
import MiniMap from "./canvas/MiniMap.vue";
import CommsTable from "./canvas/CommsTable.vue";
import ActionPanel from "./ActionPanel.vue";
import type { PanelSpec } from "@/core/edit/panel";
import type { LayoutResult } from "@/core/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import type { CardView } from "@/core/layout";
import { photoHref } from "@/core/render/avatar";
import type { Selection } from "@/core/selection";
import { usePowerCanvas } from "@/composables/usePowerCanvas";

const props = defineProps<{
  doc: PowerMapDoc;
  layout: LayoutResult;
  view?: CardView;
  mono?: boolean;
  selection?: Selection;
  picked?: { edge: string; index: number } | null;
  panel?: PanelSpec | null;
}>();

const emit = defineEmits<{
  pick: [target: import("@/core/selection").Target | null, additive: boolean];
  marquee: [selection: Selection, additive: boolean];
  move: [id: string, x: number, y: number];
  moveMany: [moves: { id: string; x: number; y: number }[]];
  context: [
    target: import("@/core/selection").Target | null,
    point: { x: number; y: number },
    screen: { x: number; y: number },
  ];
  link: [from: string, to: string];
  inspect: [target: import("@/core/selection").Target];
  route: [id: string, via: { x: number; y: number }[]];
  waypoint: [id: string, index: number];
  waypointRemove: [id: string, index: number];
  panelAction: [id: string];
  spotMenu: [point: { x: number; y: number }, screen: { x: number; y: number }];
  expandTeam: [teamId: string];
}>();

const {
  host, svg, size, pan, locked, toggleLock, legendVisible, selectedCards, selectedEdges, selectedTeams,
  waypointEdges, linkEdges, comms, commsY, marqueeRect, orderedFrames, orderedCards,
  linking, linkTarget, spaceDown, dragging, panelPos, fit, isDragging, pointerWorld,
  onWheel, onMiniNavigate, onContextMenu, onCanvasTouchDown, onBackgroundDown, onLinkStart,
  onCardDown, onEdgeDown, onFrameDown, onWaypointGrab, onWaypointRemove, onPointerMove,
  onPointerUp, onPointerCancel,
} = usePowerCanvas(props, emit);

defineExpose({ fit, isDragging, locked, toggleLock, pointerWorld });
</script>

<template>
  <div ref="host" class="canvas-host">
    <svg
      ref="svg"
      :width="size.w"
      :height="size.h"
      :class="{ grab: spaceDown }"
      @wheel="onWheel"
      @pointerdown.capture="onCanvasTouchDown"
      @contextmenu.prevent="onContextMenu"
      @pointerdown="onBackgroundDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
    >
      <defs>
        <marker id="pm-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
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
          />
        </g>
        <EdgeHits :edges="linkEdges" @press="onEdgeDown" />
        <EdgeWaypoints
          :edges="waypointEdges"
          :picked="picked ?? null"
          @grab="onWaypointGrab"
          @remove="onWaypointRemove"
        />
        <CommsTable v-if="comms" :block="comms" :y="commsY" />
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
        <!-- Подписи поверх карточек: иначе заголовок команды перекрывается (BL-151). -->
        <g class="frame-labels">
          <TeamFrameLabel
            v-for="f in orderedFrames"
            :key="'label-' + f.id"
            :frame="f"
            :selected="selectedTeams.has(f.id)"
          />
        </g>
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
      v-if="panel && !locked"
      :left="panelPos.left"
      :top="panelPos.top"
      :actions="panel.actions"
      @action="(id) => emit('panelAction', id)"
    />
    <CanvasLegend :visible="legendVisible" :sections="doc.strip.sections" />
    <MiniMap
      :layout="layout"
      :scale="pan.scale.value"
      :tx="pan.tx.value"
      :ty="pan.ty.value"
      :view-width="size.w"
      :view-height="size.h"
      @navigate="onMiniNavigate"
    />
    <div class="tools">
      <button
        type="button"
        class="lock"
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
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4">
          <rect x="3.2" y="7" width="9.6" height="6.6" rx="1.4" />
          <path
            :d="locked ? 'M5.6 7V5.1a2.4 2.4 0 0 1 4.8 0V7' : 'M6.6 7V5.1a2.4 2.4 0 0 1 4.8 0'"
            stroke-linecap="round"
          />
        </svg>
        <span class="lock-text">Замок</span>
      </button>
      <button type="button" @click="fit">Вписать</button>
      <button type="button" @click="pan.reset()">100%</button>
      <span class="zoom">{{ Math.round(pan.scale.value * 100) }}%</span>
    </div>
    <p v-if="locked" class="hint hint-mouse">замок включён: элементы зафиксированы · протяжка — панорама · Shift+протяжка — рамка выделения</p>
    <p v-else class="hint hint-mouse">рамка — выделение · Shift — добавить · пробел или средняя кнопка — панорама</p>
    <p v-if="locked" class="hint hint-touch">замок включён: тап — выделить · тяните — панорама · два пальца — зум</p>
    <p v-else class="hint hint-touch">тап — выделить · второй тап — свойства · тяните карточку · два пальца — зум</p>
  </div>
</template>

