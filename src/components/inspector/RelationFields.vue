<script setup lang="ts">
import type { PowerMapDoc, Relation } from "@/core/model/doc";

defineProps<{
  doc: PowerMapDoc;
  relation: Relation;
  waypoint?: number | null;
}>();

const emit = defineEmits<{
  patch: [id: string, patch: Partial<Relation>];
  waypointPick: [index: number];
  waypointRemove: [index: number];
  deleteRelation: [id: string];
}>();
</script>

<template>
  <section>
    <h3>Связь</h3>
    <label class="f">
      <span>Откуда → Куда</span>
      <div class="ends">
        <select
          :value="relation.from"
          @change="emit('patch', relation.id, { from: ($event.target as HTMLSelectElement).value })"
        >
          <option v-for="p in doc.people" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
        <span>→</span>
        <select
          :value="relation.to"
          @change="emit('patch', relation.id, { to: ($event.target as HTMLSelectElement).value })"
        >
          <option v-for="p in doc.people" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
      </div>
    </label>
    <div class="grid2">
      <label class="f">
        <span>Тип</span>
        <select
          :value="relation.kind"
          @change="emit('patch', relation.id, { kind: ($event.target as HTMLSelectElement).value as Relation['kind'] })"
        >
          <option value="influence">влияние</option>
          <option value="reports">подчинение</option>
        </select>
      </label>
      <label v-if="relation.kind === 'influence'" class="f">
        <span>Тип связи</span>
        <select
          :value="relation.linkType ?? ''"
          @change="emit('patch', relation.id, { linkType: ($event.target as HTMLSelectElement).value || undefined })"
        >
          <option value="">— не задан —</option>
          <option v-for="l in doc.linkStyles" :key="l.name" :value="l.name">
            {{ l.label || l.name }}
          </option>
          <option
            v-if="relation.linkType && !doc.linkStyles.some((l) => l.name === relation.linkType)"
            :value="relation.linkType"
          >
            {{ relation.linkType }}
          </option>
        </select>
      </label>
      <label class="f">
        <span>Линия</span>
        <select
          :value="relation.line ?? ''"
          @change="emit('patch', relation.id, { line: (($event.target as HTMLSelectElement).value || undefined) as Relation['line'] })"
        >
          <option value="">по типу связи</option>
          <option value="straight">прямая</option>
          <option value="elbow">ломаная</option>
          <option value="curve">кривая</option>
        </select>
      </label>
      <label class="f">
        <span>Стиль</span>
        <select
          :value="relation.style ?? ''"
          @change="emit('patch', relation.id, { style: (($event.target as HTMLSelectElement).value || undefined) as Relation['style'] })"
        >
          <option value="">по умолчанию</option>
          <option value="solid">сплошная</option>
          <option value="dash">пунктир</option>
          <option value="dot">точки</option>
          <option value="dashdot">штрих-пунктир</option>
        </select>
      </label>
    </div>
    <div class="grid2">
      <label class="f">
        <span>Подпись</span>
        <input
          :value="relation.label ?? ''"
          @input="emit('patch', relation.id, { label: ($event.target as HTMLInputElement).value || undefined })"
        />
      </label>
      <label class="f">
        <span>Толщина</span>
        <input
          :value="relation.width ?? ''"
          inputmode="decimal"
          placeholder="1"
          @input="emit('patch', relation.id, { width: Number(($event.target as HTMLInputElement).value) || undefined })"
        />
      </label>
    </div>
    <label class="check">
      <input
        type="checkbox"
        :checked="relation.both === true"
        @change="emit('patch', relation.id, { both: ($event.target as HTMLInputElement).checked || undefined })"
      />
      <span>Стрелка в обе стороны</span>
    </label>
    <div v-if="relation.via?.length" class="wp-block">
      <span class="wp-title">Узлы связи: {{ relation.via.length }}</span>
      <ul class="wp-list">
        <li v-for="(p, i) in relation.via" :key="i" :class="{ picked: waypoint === i }">
          <button type="button" class="wp-name" @click="emit('waypointPick', i)">
            Узел {{ i + 1 }} · {{ Math.round(p.x) }}, {{ Math.round(p.y) }}
          </button>
          <button type="button" class="wp-del" @click="emit('waypointRemove', i)">Удалить</button>
        </li>
      </ul>
    </div>
    <button
      v-if="waypoint != null"
      type="button"
      class="danger"
      @click="emit('waypointRemove', waypoint)"
    >
      Удалить узел {{ waypoint + 1 }}
    </button>
    <button type="button" class="danger" @click="emit('deleteRelation', relation.id)">Удалить связь</button>
  </section>
</template>
