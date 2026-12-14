/**
 * Выделение на холсте и производные для панели свойств (R1b / BL-170).
 */
import { computed, ref, watch, type ComputedRef, type Ref } from "vue";
import type { LayoutResult } from "@/core/layout";
import type { Person, PowerMapDoc, Relation } from "@/core/model/doc";
import {
  emptySelection,
  filterCardsByTeam,
  isSelectionEmpty,
  plainCardClick,
  setSingle,
  toggleTarget,
  type Selection,
  type Target,
} from "@/core/selection";

export interface EditorSelection {
  selection: Ref<Selection>;
  pickedWaypoint: Ref<{ edge: string; index: number } | null>;
  panelOpen: Ref<boolean>;
  inspectorPeople: ComputedRef<Person[]>;
  inspectorRelation: ComputedRef<Relation | null>;
  inspectorWaypoint: ComputedRef<number | null>;
  inspectorAt: ComputedRef<{ x: number; y: number } | null>;
  inspectTarget: ComputedRef<Target | null>;
  clearSelection: () => void;
  onPick: (target: Target | null, additive: boolean) => void;
  onMarquee: (found: Selection, additive: boolean) => void;
  onWaypointPick: (edge: string, index: number) => void;
  openInspector: () => void;
  openInspectorFor: (target: Target | null) => void;
  closeInspector: () => void;
  setSelection: (next: Selection) => void;
}

export function useEditorSelection(options: {
  doc: Ref<PowerMapDoc | null> | { value: PowerMapDoc | null };
  layout: Ref<LayoutResult | null> | { value: LayoutResult | null };
  coarsePointer: Ref<boolean> | { value: boolean };
  say: (text: string) => void;
}): EditorSelection {
  const selection = ref<Selection>(emptySelection());
  const pickedWaypoint = ref<{ edge: string; index: number } | null>(null);
  const panelOpen = ref(false);

  function clearSelection(): void {
    selection.value = emptySelection();
    pickedWaypoint.value = null;
  }

  function setSelection(next: Selection): void {
    selection.value = next;
  }

  function onPick(target: Target | null, additive: boolean): void {
    // Снимаем узел, только если ушли с этой связи (иначе tap по via сбрасывал pick).
    if (
      !target ||
      target.kind !== "edge" ||
      !pickedWaypoint.value ||
      pickedWaypoint.value.edge !== target.id
    ) {
      pickedWaypoint.value = null;
    }
    const d = options.doc.value;
    if (
      d &&
      !additive &&
      target?.kind === "card" &&
      plainCardClick(selection.value, target.id) === "keep"
    ) {
      return;
    }
    const addCard =
      Boolean(d && !additive && target?.kind === "card" && plainCardClick(selection.value, target.id) === "add");
    if (!d || (!additive && !addCard) || !target) {
      selection.value = setSingle(target);
      return;
    }
    if (target.kind === "card") {
      const current = selection.value;
      if (current.cards.includes(target.id)) {
        selection.value = { ...current, cards: current.cards.filter((id) => id !== target.id) };
        return;
      }
      const res = filterCardsByTeam(d, current.cards, [target.id]);
      if (res.dropped) options.say("нельзя выделять карточки из разных групп");
      selection.value = { ...current, cards: res.cards };
      return;
    }
    selection.value = toggleTarget(selection.value, target);
  }

  function onWaypointPick(edge: string, index: number): void {
    selection.value = setSingle({ kind: "edge", id: edge });
    pickedWaypoint.value = { edge, index };
    // Инспектор только по кнопке «Свойства» на ActionPanel — не открываем сами.
  }

  function onMarquee(found: Selection, additive: boolean): void {
    const d = options.doc.value;
    if (!d) return;
    const base = additive ? selection.value : emptySelection();
    const res = filterCardsByTeam(d, base.cards, found.cards);
    const allowed = new Set(res.cards);
    const edges = found.cards.length
      ? found.edges.filter((id) => {
          const rel = d.relations.find((r) => r.id === id);
          return Boolean(rel && allowed.has(rel.from) && allowed.has(rel.to));
        })
      : found.edges;
    const teams = additive ? [...new Set([...base.teams, ...found.teams])] : found.teams;
    selection.value = { cards: res.cards, edges, teams };
    if (res.dropped) options.say("в рамку попали карточки из разных групп — оставлены карточки одной группы");
  }

  const inspectTarget = computed<Target | null>(() => {
    const s = selection.value;
    if (s.teams.length || s.cards.length + s.edges.length !== 1) return null;
    if (s.cards.length === 1) return { kind: "card", id: s.cards[0] };
    return { kind: "edge", id: s.edges[0] };
  });

  function openInspector(): void {
    if (inspectTarget.value) panelOpen.value = true;
  }

  function openInspectorFor(target: Target | null): void {
    if (!target) return;
    onPick(target, false);
    panelOpen.value = true;
  }

  function closeInspector(): void {
    // Только закрыть свойства; снять выделение — тапом вне объекта.
    panelOpen.value = false;
  }

  watch(selection, () => {
    if (isSelectionEmpty(selection.value)) panelOpen.value = false;
    // Не открываем инспектор сами: кнопка «Свойства» на панели действий.
  });

  const inspectorPeople = computed(() => {
    const d = options.doc.value;
    if (!d) return [] as Person[];
    return d.people.filter((p) => selection.value.cards.includes(p.id));
  });

  const inspectorRelation = computed<Relation | null>(() => {
    const d = options.doc.value;
    if (!d) return null;
    if (inspectorPeople.value.length) return null;
    if (selection.value.edges.length !== 1) return null;
    return d.relations.find((r) => r.id === selection.value.edges[0]) ?? null;
  });

  const inspectorWaypoint = computed<number | null>(() => {
    const picked = pickedWaypoint.value;
    const relation = inspectorRelation.value;
    if (!picked || !relation || picked.edge !== relation.id) return null;
    return picked.index < (relation.via?.length ?? 0) ? picked.index : null;
  });

  const inspectorAt = computed(() => {
    if (inspectorPeople.value.length !== 1 || !options.layout.value) return null;
    const card = options.layout.value.cards.find((c) => c.id === inspectorPeople.value[0].id);
    return card ? { x: card.x, y: card.y } : null;
  });

  return {
    selection,
    pickedWaypoint,
    panelOpen,
    inspectorPeople,
    inspectorRelation,
    inspectorWaypoint,
    inspectorAt,
    inspectTarget,
    clearSelection,
    onPick,
    onMarquee,
    onWaypointPick,
    openInspector,
    openInspectorFor,
    closeInspector,
    setSelection,
  };
}
