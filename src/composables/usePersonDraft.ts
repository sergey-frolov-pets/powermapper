/**
 * Черновик карточки в панели свойств: валидация и отложенный flush (R3 / BL-172).
 */
import { computed, ref, watch, type Ref } from "vue";
import type { Person, PowerMapDoc } from "@/core/model/doc";
import { validatePerson } from "@/core/edit/ops";
import { initials } from "@/core/layout/card";
import { photoHref } from "@/core/render/avatar";

export function usePersonDraft(options: {
  doc: Ref<PowerMapDoc> | { value: PowerMapDoc };
  people: Ref<Person[]> | { value: Person[] };
  onPatch: (id: string, patch: Partial<Person>) => void;
  onPhotoUpload: (file: File) => void;
}) {
  const draft = ref<Person | null>(null);
  const dirty = ref(false);
  const applyTimer = ref<ReturnType<typeof setTimeout>>();
  const fileInput = ref<HTMLInputElement | null>(null);

  const single = computed(() => (options.people.value.length === 1 ? options.people.value[0] : null));
  const multi = computed(() => options.people.value.length > 1);

  const issues = computed(() =>
    draft.value ? validatePerson(options.doc.value, draft.value, single.value?.id) : { errors: {}, warnings: {} },
  );
  const errorCount = computed(() => Object.keys(issues.value.errors).length);

  const photoSrc = computed(() => (draft.value ? photoHref(options.doc.value, draft.value) : null));
  const photoInitials = computed(() => (draft.value ? initials(draft.value.name) : ""));
  const hasPhoto = computed(() => Boolean(draft.value?.photo || draft.value?.photoUrl));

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
    () => options.people.value.map((p) => p.id).join(","),
    () => {
      dirty.value = false;
    },
  );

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
    if (Object.keys(patch).length) options.onPatch(single.value.id, patch);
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

  function pickPhoto(): void {
    fileInput.value?.click();
  }

  function onPhotoFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) options.onPhotoUpload(file);
    input.value = "";
  }

  function onAvatarCheck(event: Event): void {
    const on = (event.target as HTMLInputElement).checked;
    set("avatar", on ? undefined : false);
  }

  function extraValue(field: string): string {
    return draft.value?.fields?.[field] ?? "";
  }

  function setExtra(field: string, raw: string): void {
    const fields = { ...(draft.value?.fields ?? {}) };
    if (raw === "") delete fields[field];
    else fields[field] = raw;
    set("fields", Object.keys(fields).length ? fields : undefined);
  }

  return {
    draft,
    dirty,
    single,
    multi,
    issues,
    errorCount,
    photoSrc,
    photoInitials,
    hasPhoto,
    fileInput,
    set,
    flushDraft,
    onField,
    onCheck,
    pickPhoto,
    onPhotoFile,
    onAvatarCheck,
    extraValue,
    setExtra,
  };
}
