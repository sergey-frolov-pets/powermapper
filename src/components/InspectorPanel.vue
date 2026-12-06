<script setup lang="ts">
/**
 * Панель свойств (BL-98): карточка со всеми атрибутами, связи, позиция.
 *
 * Правки идут черновиком: поле с ошибкой в документ не попадает, остальные
 * применяются сразу — предпросмотр на холсте живой, история пишет шаги.
 */
import { computed, nextTick, ref, watch } from "vue";
import type { Person, PowerMapDoc, Relation } from "@/core/model/doc";
import { relationsOf, validatePerson } from "@/core/edit/ops";
import { initials } from "@/core/layout/card";
import { photoHref } from "@/core/render/avatar";

const props = defineProps<{
  doc: PowerMapDoc;
  people: Person[];
  relation: Relation | null;
  /** Позиция выбранной карточки на холсте — для блока «положение». */
  at: { x: number; y: number } | null;
  /** Выделенный узел связи (индекс в relation.via); null — узел не выбран. */
  waypoint?: number | null;
  /** Ошибка загрузки фото из App: файл не картинка, слишком большой и т.п. */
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
  (e: "new-relation"): void;
  (e: "add-relation", from: string, to: string, kind: Relation["kind"]): void;
  /** Файл выбран в диалоге — уменьшение и хранение делает App. */
  (e: "photo-upload", file: File): void;
  (e: "photo-reset"): void;
  (e: "close"): void;
}>();

/** Нижний лист на телефоне: свайп вниз закрывает, подложка тоже. */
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

const draft = ref<Person | null>(null);
const dirty = ref(false);
/** Второй клик по «Удалить» — подтверждение, живёт 3 секунды. */
const confirmDelete = ref(false);
const confirmTimer = ref<ReturnType<typeof setTimeout>>();

const single = computed(() => (props.people.length === 1 ? props.people[0] : null));
const multi = computed(() => props.people.length > 1);

const issues = computed(() =>
  draft.value ? validatePerson(props.doc, draft.value, single.value?.id) : { errors: {}, warnings: {} },
);
const errorCount = computed(() => Object.keys(issues.value.errors).length);

const nameOf = (id: string): string => props.doc.people.find((p) => p.id === id)?.name ?? id;
const links = computed(() => (single.value ? relationsOf(props.doc, single.value.id) : []));
/** Ручная позиция есть — предложение «вернуть в раскладку» уместно. */
const isPinned = computed(() => Boolean(single.value && props.doc.positions[single.value.id]));
const teams = computed(() => props.doc.teams.map((t) => ({ id: t.id, label: t.label || t.id })));

/** Поля полосы, которые в панели уже есть отдельными контролами. */
const NATIVE_FIELDS = new Set([
  "id",
  "name",
  "title",
  "role",
  "influence",
  "action",
  "attitude",
  "counterpart",
  "team",
  "gender",
]);

/** Секции полосы с произвольным полем — их значения правятся здесь же (BL-167). */
const extraSections = computed(() =>
  props.doc.strip.sections.filter((s) => !NATIVE_FIELDS.has(s.field)),
);

function extraValue(field: string): string {
  return draft.value?.fields?.[field] ?? "";
}

/** Значение произвольного поля полосы: пусто — ключ из `fields` убираем. */
function setExtra(field: string, raw: string): void {
  const fields = { ...(draft.value?.fields ?? {}) };
  if (raw === "") delete fields[field];
  else fields[field] = raw;
  set("fields", Object.keys(fields).length ? fields : undefined);
}

/** Человек в документе мог смениться извне (undo) — тогда черновик перечитываем. */
watch(
  () => [single.value?.id, JSON.stringify(single.value)] as const,
  ([id, json]) => {
    if (!id) {
      draft.value = null;
      dirty.value = false;
      return;
    }
    const current = draft.value ? JSON.stringify(draft.value) : "";
    if (!dirty.value || current !== json) {
      draft.value = single.value ? { ...single.value } : null;
      dirty.value = false;
    }
  },
  { immediate: true },
);

watch(
  () => props.people.map((p) => p.id).join(","),
  () => {
    confirmDelete.value = false;
    dirty.value = false;
  },
);

const applyTimer = ref<ReturnType<typeof setTimeout>>();

/** Поле без ошибки уходит в документ сразу, но не чаще раза в 150 мс. */
function set<K extends keyof Person>(key: K, value: Person[K]): void {
  if (!draft.value) return;
  draft.value = { ...draft.value, [key]: value };
  if (issues.value.errors[key as string]) return;
  dirty.value = true;
  if (applyTimer.value) clearTimeout(applyTimer.value);
  applyTimer.value = setTimeout(flushDraft, 150);
}

function flushDraft(): void {
  if (applyTimer.value) clearTimeout(applyTimer.value);
  applyTimer.value = undefined;
  const person = draft.value;
  if (!person || !single.value) return;
  const patch: Partial<Person> = {};
  const original = single.value as unknown as Record<string, unknown>;
  const typed = person as unknown as Record<string, unknown>;
  for (const key of Object.keys(person)) {
    if (JSON.stringify(typed[key]) !== JSON.stringify(original[key])) {
      (patch as Record<string, unknown>)[key] = typed[key];
    }
  }
  if (Object.keys(patch).length) emit("patch", single.value.id, patch);
  dirty.value = false;
}

function onField(key: keyof Person, event: Event): void {
  const el = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  const value = el.value;
  set(key, (value === "" ? undefined : value) as Person[typeof key]);
}

function onCheck(key: keyof Person, event: Event): void {
  const el = event.target as HTMLInputElement;
  set(key, (el.checked ? true : undefined) as Person[typeof key]);
}

/** Миниатюра в панели: ссылка из текста или уже уменьшенный снимок из документа. */
const photoSrc = computed(() => (draft.value ? photoHref(props.doc, draft.value) : null));
const photoInitials = computed(() => (draft.value ? initials(draft.value.name) : ""));
const hasPhoto = computed(() => Boolean(draft.value?.photo || draft.value?.photoUrl));

const fileInput = ref<HTMLInputElement | null>(null);

function pickPhoto(): void {
  fileInput.value?.click();
}

function onPhotoFile(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) emit("photo-upload", file);
  // Один и тот же файл можно выбрать повторно — поле чистим.
  input.value = "";
}

/** Аватар включён по умолчанию: `avatar=false` — единственное «выключено». */
function onAvatarCheck(event: Event): void {
  const on = (event.target as HTMLInputElement).checked;
  set("avatar", on ? undefined : false);
}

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

async function focusId(): Promise<void> {
  await nextTick();
  const el = document.querySelector<HTMLInputElement>("#insp-id");
  el?.focus();
  el?.select();
}

const newFrom = ref("");
const newTo = ref("");
const newKind = ref<Relation["kind"]>("influence");

watch(
  () => props.people.map((p) => p.id).join(","),
  () => {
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
        <h2>
          {{ !draft && !multi ? "Связь" : multi ? `Выбрано карточек: ${people.length}` : "Карточка" }}
        </h2>
        <p v-if="draft && !multi" class="head-sub">
          <span v-if="at" class="pos-val">x {{ Math.round(at.x) }} · y {{ Math.round(at.y) }}</span>
          <span v-else class="hint">авто-раскладка</span>
          <button v-if="at && isPinned" type="button" class="mini" @click="emit('unpin', draft.id)">
            В раскладку
          </button>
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

    <template v-if="draft && !multi">
      <section>
        <h3>Карточка</h3>

        <label class="f" :class="{ bad: issues.errors.id }">
          <span>id</span>
          <input id="insp-id" :value="draft.id" @input="onField('id', $event)" />
          <small v-if="issues.errors.id">{{ issues.errors.id }}</small>
        </label>

        <label class="f" :class="{ bad: issues.errors.name }">
          <span>Имя</span>
          <input :value="draft.name" @input="onField('name', $event)" @keydown.enter="flushDraft" />
          <small v-if="issues.errors.name">{{ issues.errors.name }}</small>
          <small v-else-if="issues.warnings.name" class="warn">{{ issues.warnings.name }}</small>
        </label>

        <label class="f">
          <span>Должность</span>
          <input :value="draft.title ?? ''" @input="onField('title', $event)" @keydown.enter="flushDraft" />
          <small v-if="issues.warnings.title" class="warn">{{ issues.warnings.title }}</small>
        </label>
      </section>

      <section>
        <h3>Круг</h3>

        <div class="grid2">
          <label class="f">
            <span>Роль</span>
            <select :value="draft.role ?? ''" @change="onField('role', $event)">
              <option value="">—</option>
              <option v-for="v in ['E', 'D', 'A', 'U', 'C']" :key="v" :value="v">{{ v }}</option>
            </select>
          </label>
          <label class="f">
            <span>Влияние</span>
            <select :value="draft.influence ?? ''" @change="onField('influence', $event)">
              <option value="">—</option>
              <option v-for="v in ['L', 'M', 'S']" :key="v" :value="v">{{ v }}</option>
            </select>
          </label>
          <label class="f">
            <span>Действие</span>
            <select :value="draft.action ?? ''" @change="onField('action', $event)">
              <option value="">—</option>
              <option v-for="v in ['U', 'S', 'M']" :key="v" :value="v">{{ v }}</option>
            </select>
          </label>
          <label class="f">
            <span>Отношение</span>
            <select :value="draft.attitude ?? ''" @change="onField('attitude', $event)">
              <option value="">—</option>
              <option v-for="v in ['++', '+', '0', '-', '--']" :key="v" :value="v">{{ v }}</option>
            </select>
          </label>
        </div>
      </section>

      <section>
        <h3>Принадлежность</h3>

        <div class="grid2">
          <label class="f">
            <span>Пол</span>
            <select :value="draft.gender ?? ''" @change="onField('gender', $event)">
              <option value="">—</option>
              <option value="m">муж</option>
              <option value="f">жен</option>
              <option value="?">?</option>
            </select>
          </label>
          <label class="f">
            <span>Команда</span>
            <select :value="draft.team ?? ''" @change="onField('team', $event)">
              <option value="">—</option>
              <option v-for="t in teams" :key="t.id" :value="t.id">{{ t.label }}</option>
            </select>
          </label>
        </div>

        <label class="f" :class="{ bad: issues.errors.counterpart }">
          <span>Визави</span>
          <input
            :value="draft.counterpart ?? ''"
            list="people-ids"
            placeholder="id или имя"
            @input="onField('counterpart', $event)"
          />
          <datalist id="people-ids">
            <option v-for="p in doc.people" :key="p.id" :value="p.id">{{ p.name }}</option>
          </datalist>
          <small v-if="issues.warnings.counterpart" class="warn">{{ issues.warnings.counterpart }}</small>
        </label>
      </section>

      <section v-if="extraSections.length">
        <h3>Свойства полосы</h3>
        <template v-for="section in extraSections" :key="section.id">
          <label class="f">
            <span>{{ section.label || section.field }}</span>
            <select
              v-if="section.kind === 'codes'"
              :value="extraValue(section.field)"
              @change="setExtra(section.field, ($event.target as HTMLSelectElement).value)"
            >
              <option value="">—</option>
              <option v-for="code in section.codes" :key="code.code" :value="code.code">
                {{ code.code }} · {{ code.label || section.label }}
              </option>
            </select>
            <input
              v-else
              type="number"
              :min="section.min"
              :max="section.max"
              :step="section.digits === undefined ? 'any' : Math.pow(10, -section.digits)"
              :value="extraValue(section.field)"
              @input="setExtra(section.field, ($event.target as HTMLInputElement).value)"
            />
          </label>
        </template>
      </section>

      <section>
        <h3>Фото</h3>

        <div class="photo-row">
          <div class="photo-thumb" :class="{ empty: !photoSrc }">
            <img v-if="photoSrc" :src="photoSrc" alt="" />
            <span v-else>{{ photoInitials }}</span>
          </div>
          <div class="photo-actions">
            <button type="button" class="mini" @click="pickPhoto">Загрузить фото…</button>
            <button type="button" class="mini" :disabled="!hasPhoto" @click="emit('photo-reset')">
              Сбросить
            </button>
            <small class="hint">JPG, PNG или WebP до 8 МБ — уменьшу до 160 px</small>
            <small v-if="photoError" class="warn">{{ photoError }}</small>
          </div>
        </div>
        <input
          ref="fileInput"
          class="file-hidden"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          @change="onPhotoFile"
        />

        <label class="check">
          <input type="checkbox" :checked="draft.avatar !== false" @change="onAvatarCheck" />
          <span>Показывать аватар</span>
        </label>

        <label class="f" :class="{ bad: issues.errors.photoUrl }">
          <span>Фото (ссылка)</span>
          <input :value="draft.photoUrl ?? ''" placeholder="https://…" @input="onField('photoUrl', $event)" />
          <small v-if="issues.errors.photoUrl">{{ issues.errors.photoUrl }}</small>
          <small v-else-if="draft.photo" class="hint">Загруженный файл: {{ draft.photo.assetId }}</small>
        </label>
      </section>

      <section>
        <h3>Оформление</h3>

        <label class="f" :class="{ bad: issues.errors.color }">
          <span>Цвет</span>
          <span class="color-row">
            <input
              type="color"
              :value="draft.color ?? '#ffffff'"
              @input="onField('color', $event)"
            />
            <input :value="draft.color ?? ''" placeholder="#rrggbb" @input="onField('color', $event)" />
          </span>
          <small v-if="issues.errors.color">{{ issues.errors.color }}</small>
        </label>


        <label class="f">
          <span>Заметки</span>
          <textarea rows="3" :value="draft.notes ?? ''" @input="onField('notes', $event)" />
          <small v-if="issues.warnings.notes" class="warn">{{ issues.warnings.notes }}</small>
        </label>
      </section>

      <section>
        <h3>Связи ({{ links.length }})</h3>
        <ul class="links">
          <li v-for="r in links" :key="r.id" class="chip">
            <button type="button" class="link" :title="r.label || undefined" @click="emit('select-relation', r.id)">
              <span class="dir">{{ r.from === draft.id ? "→" : "←" }} {{ r.from === draft.id ? nameOf(r.to) : nameOf(r.from) }}</span>
              <span class="kind">{{ r.kind === "reports" ? "подч." : "влияние" }}</span>
            </button>
            <button type="button" class="icon chip-x" title="Удалить связь" @click.stop="emit('delete-relations', [r.id])">×</button>
          </li>
          <li v-if="!links.length" class="chip-empty">связей нет</li>
        </ul>
        <div class="new-link">
          <select v-model="newFrom">
            <option v-for="p in doc.people" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
          <select v-model="newKind">
            <option value="influence">влияние</option>
            <option value="reports">подчинение</option>
          </select>
          <select v-model="newTo">
            <option value="">— кому —</option>
            <option v-for="p in doc.people" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
          <button type="button" class="primary" :disabled="!newFrom || !newTo" @click="addRelation">+</button>
        </div>
      </section>

      <footer>
        <button type="button" @click="emit('duplicate')">Дублировать</button>
        <button type="button" class="danger" :class="{ confirm: confirmDelete }" @click="askDelete">
          {{ confirmDelete ? "Точно удалить?" : "Удалить" }}
        </button>
      </footer>
      <p v-if="errorCount" class="hint bad-hint">Исправьте поля с ошибкой — правка не сохраняется.</p>
    </template>

      <section v-else-if="relation">
        <h3>Связь</h3>
        <label class="f">
          <span>Откуда → Куда</span>
          <div class="ends">
            <select :value="relation.from" @change="emit('relation-patch', relation.id, { from: (($event.target as HTMLSelectElement).value) })">
              <option v-for="p in doc.people" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
            <span>→</span>
            <select :value="relation.to" @change="emit('relation-patch', relation.id, { to: (($event.target as HTMLSelectElement).value) })">
              <option v-for="p in doc.people" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
          </div>
        </label>
        <div class="grid2">
          <label class="f">
            <span>Тип</span>
            <select :value="relation.kind" @change="emit('relation-patch', relation.id, { kind: (($event.target as HTMLSelectElement).value) as Relation['kind'] })">
              <option value="influence">влияние</option>
              <option value="reports">подчинение</option>
            </select>
          </label>
          <label class="f">
            <span>Линия</span>
            <select
              :value="relation.line ?? ''"
              @change="emit('relation-patch', relation.id, { line: ((($event.target as HTMLSelectElement).value) || undefined) as Relation['line'] })"
            >
              <option value="">по типу связи</option>
              <option value="straight">прямая</option>
              <option value="elbow">ломаная</option>
              <option value="curve">кривая</option>
            </select>
          </label>
          <label class="f">
            <span>Стиль</span>
            <select :value="relation.style ?? ''" @change="emit('relation-patch', relation.id, { style: ((($event.target as HTMLSelectElement).value) || undefined) as Relation['style'] })">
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
            <input :value="relation.label ?? ''" @input="emit('relation-patch', relation.id, { label: ((($event.target as HTMLInputElement).value) || undefined) })" />
          </label>
          <label class="f">
            <span>Толщина</span>
            <input
              :value="relation.width ?? ''"
              inputmode="decimal"
              placeholder="1"
              @input="emit('relation-patch', relation.id, { width: Number(($event.target as HTMLInputElement).value) || undefined })"
            />
          </label>
        </div>
        <label class="check">
          <input
            type="checkbox"
            :checked="relation.both === true"
            @change="emit('relation-patch', relation.id, { both: ($event.target as HTMLInputElement).checked || undefined })"
          />
          <span>Стрелка в обе стороны</span>
        </label>
        <div v-if="relation.via?.length" class="wp-block">
          <span class="wp-title">Узлы связи: {{ relation.via.length }}</span>
          <ul class="wp-list">
            <li v-for="(p, i) in relation.via" :key="i" :class="{ picked: waypoint === i }">
              <button type="button" class="wp-name" @click="emit('waypoint-pick', i)">
                Узел {{ i + 1 }} · {{ Math.round(p.x) }}, {{ Math.round(p.y) }}
              </button>
              <button type="button" class="wp-del" @click="emit('waypoint-remove', i)">Удалить</button>
            </li>
          </ul>
        </div>
        <button
          v-if="waypoint != null"
          type="button"
          class="danger"
          @click="emit('waypoint-remove', waypoint)"
        >
          Удалить узел {{ waypoint + 1 }}
        </button>
        <button type="button" class="danger" @click="emit('delete-relations', [relation.id])">
          Удалить связь
        </button>
      </section>

  </aside>
</template>

<style scoped>
.wp-block {
  display: grid;
  gap: 6px;
  padding: 8px 0 2px;
}
.wp-title {
  font-size: 12px;
  font-weight: 600;
  opacity: 0.75;
}
.wp-list {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.wp-list li {
  display: flex;
  gap: 6px;
  align-items: center;
  border-radius: 8px;
  padding: 2px;
}
.wp-list li.picked {
  background: color-mix(in srgb, var(--pm-selection, #0969da) 12%, transparent);
}
.wp-name {
  flex: 1;
  min-height: 32px;
  text-align: left;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  background: transparent;
  cursor: pointer;
}
.wp-del {
  min-height: 32px;
  padding: 4px 10px;
  border-radius: 6px;
  cursor: pointer;
}
.wp-list li.picked .wp-name {
  font-weight: 600;
}

/* Панель свойств — на токенах обвязки (BL-161), тёмная тема работает вместе с холстом. */
.inspector {
  width: 288px;
  min-width: 0;
  flex: none;
  overflow: auto;
  padding: var(--ui-s3) var(--ui-s3) var(--ui-s5);
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-md);
  box-shadow: var(--ui-shadow-1);
  font: var(--ui-text-sm) / 1.45 var(--ui-font);
  color: var(--ui-ink);
  display: flex;
  flex-direction: column;
  gap: var(--ui-s3);
}
header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--ui-s2);
  padding-bottom: var(--ui-s2);
  border-bottom: 1px solid var(--ui-border);
}
.head-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.head-sub {
  margin: 0;
  display: flex;
  align-items: center;
  gap: var(--ui-s1);
  font-size: var(--ui-text-xs);
  color: var(--ui-ink-3);
  font-variant-numeric: tabular-nums;
}
button.mini {
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  border-color: var(--ui-border);
  background: var(--ui-surface-2);
  color: var(--ui-ink-2);
  font-size: var(--ui-text-xs);
}
h2 {
  margin: 0;
  font-size: var(--ui-text-md);
  font-weight: 600;
}
h3 {
  margin: 0 0 var(--ui-s1);
  font-size: var(--ui-text-xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ui-ink-3);
}
section {
  display: flex;
  flex-direction: column;
  gap: var(--ui-s2);
}
.f {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.f > span:first-child {
  color: var(--ui-ink-2);
  font-size: var(--ui-text-xs);
}
input,
select,
textarea {
  font: inherit;
  padding: 4px 6px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  width: 100%;
  box-sizing: border-box;
}
input:hover,
select:hover,
textarea:hover {
  border-color: var(--ui-ink-3);
}
textarea {
  resize: vertical;
}
.f.bad input,
.f.bad select {
  border-color: var(--ui-danger);
  background: var(--ui-danger-soft);
}
small {
  color: var(--ui-danger);
}
small.warn {
  color: var(--ui-warn);
}
.photo-row {
  display: flex;
  gap: var(--ui-s2);
  align-items: flex-start;
}
.photo-thumb {
  width: 56px;
  height: 56px;
  flex: none;
  border-radius: var(--ui-r-sm);
  border: 1px solid var(--ui-border-strong);
  background: var(--ui-surface-2);
  overflow: hidden;
  display: grid;
  place-items: center;
  font: 600 14px var(--ui-font);
  color: var(--ui-ink-3);
}
.photo-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.photo-actions {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
  min-width: 0;
}
.photo-actions small {
  font-size: var(--ui-text-xs);
}
.file-hidden {
  display: none;
}
.check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--ui-text-xs);
  color: var(--ui-ink-2);
}
.check input {
  width: auto;
  margin: 0;
}
.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.color-row {
  display: flex;
  gap: var(--ui-s1);
  align-items: center;
}
.color-row input[type="color"] {
  width: 30px;
  padding: 0;
  height: 24px;
  flex: none;
}
.row {
  display: flex;
  gap: 6px;
}
.row > * {
  flex: 1;
}
button {
  height: var(--ui-control-sm);
  padding: 0 9px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font: 500 var(--ui-text-xs) var(--ui-font);
  cursor: pointer;
  transition: background var(--ui-transition), border-color var(--ui-transition);
}
button:hover:not(:disabled) {
  background: var(--ui-surface-2);
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
button.primary {
  background: var(--ui-accent);
  border-color: var(--ui-accent);
  color: var(--ui-accent-ink);
}
button.primary:hover:not(:disabled) {
  background: var(--ui-accent-hover);
  border-color: var(--ui-accent-hover);
}
button.danger {
  border-color: var(--ui-danger);
  color: var(--ui-danger);
  background: transparent;
}
button.danger:hover:not(:disabled) {
  background: var(--ui-danger-soft);
}
button.danger.confirm {
  background: var(--ui-danger);
  border-color: var(--ui-danger);
  color: #fff;
}
button.icon {
  border: none;
  background: none;
  padding: 0 var(--ui-s1);
  height: auto;
  font-size: 15px;
  line-height: 1;
  color: var(--ui-ink-2);
}
button.icon:hover {
  color: var(--ui-ink);
  background: none;
}
.links {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--ui-s1);
}
.links li.chip {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: var(--ui-surface-2);
  overflow: hidden;
}
.links li.chip:hover,
.links li.chip:focus-within {
  border-color: var(--ui-border-strong);
  background: var(--ui-accent-soft);
}
.link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  border: none;
  border-radius: 0;
  background: transparent;
  padding: 1px 4px 1px 9px;
  text-align: left;
}
.link:hover,
.link:focus-visible {
  border: none;
  background: none;
}
button.icon.chip-x {
  flex: none;
  padding: 0 7px 0 2px;
  color: var(--ui-ink-3);
}
button.icon.chip-x:hover {
  color: var(--ui-danger);
}
.kind {
  color: var(--ui-ink-3);
  font-size: var(--ui-text-xs);
  flex: none;
}
.dir {
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chip-empty {
  color: var(--ui-ink-3);
  font-size: var(--ui-text-xs);
  padding: 2px 0;
}
.new-link {
  display: grid;
  grid-template-columns: 1fr auto 1fr auto;
  gap: var(--ui-s1);
  align-items: center;
}
footer {
  display: flex;
  gap: 6px;
  padding-top: var(--ui-s2);
  border-top: 1px solid var(--ui-border);
}
footer > * {
  flex: 1;
}
.hint {
  color: var(--ui-ink-3);
  font-size: var(--ui-text-xs);
  margin: 0;
}
.bad-hint {
  color: var(--ui-danger);
}
.ends {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  gap: var(--ui-s1);
  align-items: center;
}
.check {
  display: flex;
  align-items: center;
  gap: 6px;
}
.check input {
  width: auto;
  accent-color: var(--ui-accent);
}
.bulk {
  display: flex;
  flex-direction: column;
  gap: var(--ui-s2);
}

.grip,
.sheet-backdrop {
  display: none;
}

/* --- Телефон (≤900 px): панель свойств — нижний лист поверх холста --- */
@media (max-width: 900px) {
  .inspector {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    width: auto;
    max-height: min(70dvh, 560px);
    z-index: 45;
    transition: transform 180ms ease;
    padding: 0 calc(var(--ui-s3) + env(safe-area-inset-right)) calc(var(--ui-s4) + env(safe-area-inset-bottom))
      calc(var(--ui-s3) + env(safe-area-inset-left));
    border-radius: var(--ui-r-lg) var(--ui-r-lg) 0 0;
    border-left: none;
    border-right: none;
    border-bottom: none;
    box-shadow: 0 -10px 30px rgba(13, 17, 23, 0.22);
    gap: var(--ui-s2);
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
  }
  /* Ручка-«хват» сверху листа: за неё лист тянется вниз и закрывается. */
  .grip {
    display: flex;
    flex: none;
    justify-content: center;
    align-items: center;
    height: 24px;
    margin: -10px 0 -4px;
    touch-action: none;
    cursor: grab;
  }
  .grip::before {
    content: "";
    width: 44px;
    height: 4px;
    border-radius: 2px;
    background: var(--ui-border-strong);
  }
  /* Подложка: тап мимо листа закрывает его, холст под ней виден, но не ловит касания. */
  .sheet-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 44;
    background: rgba(13, 17, 23, 0.28);
  }
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--ui-surface);
    padding: var(--ui-s1) 0 var(--ui-s2);
  }
  /* Поля 44 px и 16 px шрифта: иначе iOS зумит страницу при фокусе. */
  input,
  select,
  textarea {
    min-height: 44px;
    font-size: 16px;
    padding: 8px 10px;
  }
  textarea {
    min-height: 88px;
  }
  button {
    height: 44px;
    padding: 0 var(--ui-s3);
    font-size: var(--ui-text-sm);
  }
  button.icon {
    width: 44px;
    height: 44px;
    padding: 0;
    font-size: 20px;
    border-radius: 50%;
    background: var(--ui-surface-2);
  }
  .photo-row {
  display: flex;
  gap: var(--ui-s2);
  align-items: flex-start;
}
.photo-thumb {
  width: 56px;
  height: 56px;
  flex: none;
  border-radius: var(--ui-r-sm);
  border: 1px solid var(--ui-border-strong);
  background: var(--ui-surface-2);
  overflow: hidden;
  display: grid;
  place-items: center;
  font: 600 14px var(--ui-font);
  color: var(--ui-ink-3);
}
.photo-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.photo-actions {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
  min-width: 0;
}
.photo-actions small {
  font-size: var(--ui-text-xs);
}
.file-hidden {
  display: none;
}
.check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--ui-text-xs);
  color: var(--ui-ink-2);
}
.check input {
  width: auto;
  margin: 0;
}
.grid2 {
    gap: var(--ui-s2);
  }
  .link {
    min-height: 40px;
  }
  .color-row input[type="color"] {
    width: 44px;
    height: 40px;
  }
  .check {
    min-height: 44px;
  }
}
</style>
