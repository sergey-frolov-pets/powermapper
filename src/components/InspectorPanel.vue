<script setup lang="ts">
/**
 * Панель свойств (BL-98 / R3): оболочка листа + PersonFields / RelationFields.
 */
import { computed, nextTick, ref, toRef, watch } from "vue";
import type { Person, PowerMapDoc, Relation } from "@/core/model/doc";
import { relationsOf } from "@/core/edit/ops";
import { usePersonDraft } from "@/composables/usePersonDraft";
import PersonFields from "@/components/inspector/PersonFields.vue";
import RelationFields from "@/components/inspector/RelationFields.vue";

const props = defineProps<{
  doc: PowerMapDoc;
  people: Person[];
  relation: Relation | null;
  at: { x: number; y: number } | null;
  waypoint?: number | null;
  photoError?: string | null;
}>();

const emit = defineEmits<{
  (e: "patch", id: string, patch: Partial<Person>): void;
  (e: "patch-many", ids: string[], patch: Partial<Person>): void;
  (e: "relation-patch", id: string, patch: Partial<Relation>): void;
  (e: "waypoint-pick", index: number): void;
  (e: "waypoint-remove", index: number): void;
  (e: "select-relation", id: string): void;
  (e: "delete-relations", ids: string[]): void;
  (e: "delete"): void;
  (e: "duplicate"): void;
  (e: "unpin", id: string): void;
  (e: "add-relation", from: string, to: string, kind: Relation["kind"]): void;
  (e: "photo-upload", file: File): void;
  (e: "photo-reset"): void;
  (e: "close"): void;
}>();

const sheetDy = ref(0);
let swipe: { y: number; id: number; at: number } | null = null;
const sheetStyle = computed(() =>
  sheetDy.value ? { transform: `translateY(${sheetDy.value}px)`, transition: "none" } : undefined,
);

function onGripDown(e: PointerEvent): void {
  if (e.pointerType === "mouse") return;
  swipe = { y: e.clientY, id: e.pointerId, at: Date.now() };
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
}
function onGripMove(e: PointerEvent): void {
  if (!swipe || e.pointerId !== swipe.id) return;
  sheetDy.value = Math.max(0, e.clientY - swipe.y);
}
function onGripUp(e: PointerEvent): void {
  if (!swipe || e.pointerId !== swipe.id) return;
  const dy = sheetDy.value;
  const fast = Date.now() - swipe.at < 260;
  swipe = null;
  sheetDy.value = 0;
  if (dy > 96 || (fast && dy > 36)) emit("close");
}

const confirmDelete = ref(false);
const confirmTimer = ref<ReturnType<typeof setTimeout>>();
function askDelete(): void {
  if (!confirmDelete.value) {
    confirmDelete.value = true;
    if (confirmTimer.value) clearTimeout(confirmTimer.value);
    confirmTimer.value = setTimeout(() => (confirmDelete.value = false), 3000);
    return;
  }
  confirmDelete.value = false;
  emit("delete");
}

const draftApi = usePersonDraft({
  doc: toRef(props, "doc"),
  people: toRef(props, "people"),
  onPatch: (id, patch) => emit("patch", id, patch),
  onPhotoUpload: (file) => emit("photo-upload", file),
});
const {
  draft, single, multi, issues, errorCount, photoSrc, photoInitials, hasPhoto, fileInput,
  flushDraft, onField, onCheck, pickPhoto, onPhotoFile, onAvatarCheck, setExtra,
} = draftApi;

const NATIVE_FIELDS = new Set(["id", "name", "title", "role", "influence", "action", "attitude", "counterpart", "team", "gender"]);
const extraSections = computed(() => props.doc.strip.sections.filter((s) => !NATIVE_FIELDS.has(s.field)));
const links = computed(() => (single.value ? relationsOf(props.doc, single.value.id) : []));
const isPinned = computed(() => Boolean(single.value && props.doc.positions[single.value.id]));
const teams = computed(() => props.doc.teams.map((t) => ({ id: t.id, label: t.label || t.id })));

const newFrom = ref("");
const newTo = ref("");
const newKind = ref<Relation["kind"]>("influence");
watch(
  () => props.people.map((p) => p.id).join(","),
  () => {
    confirmDelete.value = false;
    newFrom.value = props.people[0]?.id ?? "";
    newTo.value = "";
  },
  { immediate: true },
);

function addRelation(): void {
  if (!newFrom.value || !newTo.value) return;
  emit("add-relation", newFrom.value, newTo.value, newKind.value);
  newTo.value = "";
}

async function focusId(): Promise<void> {
  await nextTick();
  const el = document.querySelector<HTMLInputElement>("#insp-id");
  el?.focus();
  el?.select();
}
defineExpose({ focusId });
</script>

<template>
  <div class="sheet-backdrop" aria-hidden="true" @click="emit('close')" />
  <aside
    v-if="draft || relation || multi"
    class="inspector"
    :style="sheetStyle"
    @keydown.esc.stop="emit('close')"
  >
    <div
      class="grip"
      aria-hidden="true"
      @pointerdown="onGripDown"
      @pointermove="onGripMove"
      @pointerup="onGripUp"
      @pointercancel="onGripUp"
    />
    <header>
      <div class="head-main">
        <h2>{{ !draft && !multi ? "Связь" : multi ? `Выбрано карточек: ${people.length}` : "Карточка" }}</h2>
        <p v-if="draft && !multi" class="head-sub">
          <span v-if="at" class="pos-val">x {{ Math.round(at.x) }} · y {{ Math.round(at.y) }}</span>
          <span v-else class="hint">авто-раскладка</span>
          <button v-if="at && isPinned" type="button" class="mini" @click="emit('unpin', draft.id)">В раскладку</button>
        </p>
      </div>
      <button type="button" class="icon" title="Закрыть (Esc)" @click="emit('close')">×</button>
    </header>

    <div v-if="multi" class="bulk">
      <label>
        Команда
        <select @change="(e) => emit('patch-many', people.map((p) => p.id), { team: (e.target as HTMLSelectElement).value || undefined })">
          <option value="">— без команды —</option>
          <option v-for="t in teams" :key="t.id" :value="t.id">{{ t.label }}</option>
        </select>
      </label>
      <div class="row">
        <button type="button" @click="emit('duplicate')">Дублировать</button>
        <button type="button" class="danger" :class="{ confirm: confirmDelete }" @click="askDelete">
          {{ confirmDelete ? "Точно удалить?" : "Удалить" }}
        </button>
      </div>
      <p class="hint">Правка полей доступна при выборе одной карточки.</p>
    </div>

    <PersonFields
      v-if="draft && !multi"
      :doc="doc"
      :draft="draft"
      :issues="issues"
      :error-count="errorCount"
      :teams="teams"
      :extra-sections="extraSections"
      :links="links"
      :photo-src="photoSrc"
      :photo-initials="photoInitials"
      :has-photo="hasPhoto"
      :photo-error="photoError"
      :confirm-delete="confirmDelete"
      :new-from="newFrom"
      :new-to="newTo"
      :new-kind="newKind"
      @field="onField"
      @check="onCheck"
      @flush="flushDraft"
      @set-extra="setExtra"
      @pick-photo="pickPhoto"
      @photo-file="onPhotoFile"
      @avatar-check="onAvatarCheck"
      @photo-reset="emit('photo-reset')"
      @select-relation="emit('select-relation', $event)"
      @delete-relation="emit('delete-relations', [$event])"
      @update:new-from="newFrom = $event"
      @update:new-to="newTo = $event"
      @update:new-kind="newKind = $event"
      @add-relation="addRelation"
      @duplicate="emit('duplicate')"
      @ask-delete="askDelete"
      @set-file-input="(el) => { fileInput = el }"
    />

    <RelationFields
      v-else-if="relation"
      :doc="doc"
      :relation="relation"
      :waypoint="waypoint"
      @patch="(id, patch) => emit('relation-patch', id, patch)"
      @waypoint-pick="emit('waypoint-pick', $event)"
      @waypoint-remove="emit('waypoint-remove', $event)"
      @delete-relation="emit('delete-relations', [$event])"
    />
  </aside>
</template>
