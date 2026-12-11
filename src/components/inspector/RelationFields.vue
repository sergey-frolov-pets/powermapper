<script setup lang="ts">
/**
 * Панель свойств связи. Со схемы 2.1 стрелки задаются на типе связи
 * (LinkStylesEditor), per-link наконечники из панели убраны.
 * Направление (откуда → куда) меняется драгом концов на канвасе.
 */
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
    </div>
    <div class="grid2">
      <label class="f">
        <span>Подпись</span>
        <input
          :value="relation.label ?? ''"
          @input="emit('patch', relation.id, { label: ($event.target as HTMLInputElement).value || undefined })"
        />
      </label>
    </div>
    <button type="button" class="danger" @click="emit('deleteRelation', relation.id)">Удалить связь</button>
  </section>
</template>
