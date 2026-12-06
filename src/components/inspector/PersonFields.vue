<script setup lang="ts">
import type { Person, PowerMapDoc, Relation } from "@/core/model/doc";
import type { StripSection } from "@/core/model/strip";

defineProps<{
  doc: PowerMapDoc;
  draft: Person;
  issues: { errors: Record<string, string>; warnings: Record<string, string> };
  errorCount: number;
  teams: { id: string; label: string }[];
  extraSections: StripSection[];
  links: Relation[];
  photoSrc: string | null;
  photoInitials: string;
  hasPhoto: boolean;
  photoError?: string | null;
  confirmDelete: boolean;
  newFrom: string;
  newTo: string;
  newKind: Relation["kind"];
}>();

const emit = defineEmits<{
  field: [key: keyof Person, event: Event];
  check: [key: keyof Person, event: Event];
  flush: [];
  setExtra: [field: string, raw: string];
  pickPhoto: [];
  photoFile: [event: Event];
  avatarCheck: [event: Event];
  photoReset: [];
  selectRelation: [id: string];
  deleteRelation: [id: string];
  "update:newFrom": [value: string];
  "update:newTo": [value: string];
  "update:newKind": [value: Relation["kind"]];
  addRelation: [];
  duplicate: [];
  askDelete: [];
  setFileInput: [el: HTMLInputElement | null];
}>();

function nameOf(people: Person[], id: string): string {
  return people.find((p) => p.id === id)?.name ?? id;
}
</script>

<template>
  <section>
    <h3>Карточка</h3>
    <label class="f" :class="{ bad: issues.errors.id }">
      <span>id</span>
      <input id="insp-id" :value="draft.id" @input="emit('field', 'id', $event)" />
      <small v-if="issues.errors.id">{{ issues.errors.id }}</small>
    </label>
    <label class="f" :class="{ bad: issues.errors.name }">
      <span>Имя</span>
      <input :value="draft.name" @input="emit('field', 'name', $event)" @keydown.enter="emit('flush')" />
      <small v-if="issues.errors.name">{{ issues.errors.name }}</small>
      <small v-else-if="issues.warnings.name" class="warn">{{ issues.warnings.name }}</small>
    </label>
    <label class="f">
      <span>Должность</span>
      <input :value="draft.title ?? ''" @input="emit('field', 'title', $event)" @keydown.enter="emit('flush')" />
      <small v-if="issues.warnings.title" class="warn">{{ issues.warnings.title }}</small>
    </label>
  </section>

  <section>
    <h3>Круг</h3>
    <div class="grid2">
      <label class="f">
        <span>Роль</span>
        <select :value="draft.role ?? ''" @change="emit('field', 'role', $event)">
          <option value="">—</option>
          <option v-for="v in ['E', 'D', 'A', 'U', 'C']" :key="v" :value="v">{{ v }}</option>
        </select>
      </label>
      <label class="f">
        <span>Влияние</span>
        <select :value="draft.influence ?? ''" @change="emit('field', 'influence', $event)">
          <option value="">—</option>
          <option v-for="v in ['L', 'M', 'S']" :key="v" :value="v">{{ v }}</option>
        </select>
      </label>
      <label class="f">
        <span>Действие</span>
        <select :value="draft.action ?? ''" @change="emit('field', 'action', $event)">
          <option value="">—</option>
          <option v-for="v in ['U', 'S', 'M']" :key="v" :value="v">{{ v }}</option>
        </select>
      </label>
      <label class="f">
        <span>Отношение</span>
        <select :value="draft.attitude ?? ''" @change="emit('field', 'attitude', $event)">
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
        <select :value="draft.gender ?? ''" @change="emit('field', 'gender', $event)">
          <option value="">—</option>
          <option value="m">муж</option>
          <option value="f">жен</option>
          <option value="?">?</option>
        </select>
      </label>
      <label class="f">
        <span>Команда</span>
        <select :value="draft.team ?? ''" @change="emit('field', 'team', $event)">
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
        @input="emit('field', 'counterpart', $event)"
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
          :value="draft.fields?.[section.field] ?? ''"
          @change="emit('setExtra', section.field, ($event.target as HTMLSelectElement).value)"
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
          :value="draft.fields?.[section.field] ?? ''"
          @input="emit('setExtra', section.field, ($event.target as HTMLInputElement).value)"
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
        <button type="button" class="mini" @click="emit('pickPhoto')">Загрузить фото…</button>
        <button type="button" class="mini" :disabled="!hasPhoto" @click="emit('photoReset')">Сбросить</button>
        <small class="hint">JPG, PNG или WebP до 8 МБ — уменьшу до 160 px</small>
        <small v-if="photoError" class="warn">{{ photoError }}</small>
      </div>
    </div>
    <input
      :ref="(el) => emit('setFileInput', el as HTMLInputElement | null)"
      class="file-hidden"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      @change="emit('photoFile', $event)"
    />
    <label class="check">
      <input type="checkbox" :checked="draft.avatar !== false" @change="emit('avatarCheck', $event)" />
      <span>Показывать аватар</span>
    </label>
    <label class="f" :class="{ bad: issues.errors.photoUrl }">
      <span>Фото (ссылка)</span>
      <input :value="draft.photoUrl ?? ''" placeholder="https://…" @input="emit('field', 'photoUrl', $event)" />
      <small v-if="issues.errors.photoUrl">{{ issues.errors.photoUrl }}</small>
      <small v-else-if="draft.photo" class="hint">Загруженный файл: {{ draft.photo.assetId }}</small>
    </label>
  </section>

  <section>
    <h3>Оформление</h3>
    <label class="f" :class="{ bad: issues.errors.color }">
      <span>Цвет</span>
      <span class="color-row">
        <input type="color" :value="draft.color ?? '#ffffff'" @input="emit('field', 'color', $event)" />
        <input :value="draft.color ?? ''" placeholder="#rrggbb" @input="emit('field', 'color', $event)" />
      </span>
      <small v-if="issues.errors.color">{{ issues.errors.color }}</small>
    </label>
    <label class="f">
      <span>Заметки</span>
      <textarea rows="3" :value="draft.notes ?? ''" @input="emit('field', 'notes', $event)" />
      <small v-if="issues.warnings.notes" class="warn">{{ issues.warnings.notes }}</small>
    </label>
  </section>

  <section>
    <h3>Связи ({{ links.length }})</h3>
    <ul class="links">
      <li v-for="r in links" :key="r.id" class="chip">
        <button type="button" class="link" :title="r.label || undefined" @click="emit('selectRelation', r.id)">
          <span class="dir">{{ r.from === draft.id ? "→" : "←" }} {{ r.from === draft.id ? nameOf(doc.people, r.to) : nameOf(doc.people, r.from) }}</span>
          <span class="kind">{{ r.kind === "reports" ? "подч." : "влияние" }}</span>
        </button>
        <button type="button" class="icon chip-x" title="Удалить связь" @click.stop="emit('deleteRelation', r.id)">×</button>
      </li>
      <li v-if="!links.length" class="chip-empty">связей нет</li>
    </ul>
    <div class="new-link">
      <select :value="newFrom" @change="emit('update:newFrom', ($event.target as HTMLSelectElement).value)">
        <option v-for="p in doc.people" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select>
      <select :value="newKind" @change="emit('update:newKind', ($event.target as HTMLSelectElement).value as Relation['kind'])">
        <option value="influence">влияние</option>
        <option value="reports">подчинение</option>
      </select>
      <select :value="newTo" @change="emit('update:newTo', ($event.target as HTMLSelectElement).value)">
        <option value="">— кому —</option>
        <option v-for="p in doc.people" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select>
      <button type="button" class="primary" :disabled="!newFrom || !newTo" @click="emit('addRelation')">+</button>
    </div>
  </section>

  <footer>
    <button type="button" @click="emit('duplicate')">Дублировать</button>
    <button type="button" class="danger" :class="{ confirm: confirmDelete }" @click="emit('askDelete')">
      {{ confirmDelete ? "Точно удалить?" : "Удалить" }}
    </button>
  </footer>
  <p v-if="errorCount" class="hint bad-hint">Исправьте поля с ошибкой — правка не сохраняется.</p>
</template>
