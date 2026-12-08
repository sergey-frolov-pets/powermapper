/**
 * CRUD, панели действий и команды раскладки (R1d / BL-170 / BL-227).
 */
import { computed, nextTick, onScopeDispose, ref, watch, type ComputedRef, type Ref } from "vue";
import {
  addLinkStyle,
  addPerson,
  addRelation,
  addRelative,
  assignTeam,
  copySelection,
  copyTeam,
  createTeam,
  dissolveTeam,
  expandTeamLevel,
  groupCards,
  importGroups,
  pasteClipboard,
  removeLinkStyle,
  removePeople,
  removeRelations,
  routePatch,
  uniqueLinkStyleName,
  updateLinkStyle,
  updatePerson,
  updateRelation,
  updateTeam,
  type ClipboardPayload,
  type RelativeKind,
} from "@/core/edit/ops";
import {
  edgePanelAt,
  emptySpotActions,
  type ImportGroupOption,
  type PanelAction,
  type PanelSpec,
} from "@/core/edit/panel";
import { COMMS_DRAG_ID, LEGEND_DRAG_ID } from "@/core/render/legend";
import {
  withPinned,
  withPinnedMany,
  withUnpinned,
  autoRelayout,
  pinnedCount,
  type CardView,
  type LayoutResult,
} from "@/core/layout";
import type { LinkStyleDef, Person, PowerMapDoc, Relation } from "@/core/model/doc";
import { parseMermaid } from "@/core/parse/adapter";
import { commonTeam, type Selection, type Target } from "@/core/selection";
import type { Theme } from "@/core/theme";

const RELATIVE_TITLES: Record<RelativeKind, string> = {
  boss: "начальник",
  colleague: "коллега",
  subordinate: "подчинённый",
};

export interface CanvasHost {
  fit: () => void;
  pointerWorld: () => { x: number; y: number } | null;
}

export interface ContextActionsDeps {
  doc: Ref<PowerMapDoc | null> | { value: PowerMapDoc | null };
  layout: ComputedRef<LayoutResult | null> | { value: LayoutResult | null };
  selection: Ref<Selection>;
  setSelection: (next: Selection) => void;
  clearSelection: () => void;
  onPick: (target: Target | null, additive: boolean) => void;
  openInspector: () => void;
  applyDoc: (next: PowerMapDoc, label: string) => void;
  say: (text: string) => void;
  themeTokens: ComputedRef<Theme> | { value: Theme };
  cardView: Ref<CardView> | { value: CardView };
  getCanvas: () => CanvasHost | null;
  focusPersonId: () => void;
  pickedWaypoint: Ref<{ edge: string; index: number } | null>;
  /** Тач-устройство: панель открывается только долгим тапом, не тапом. */
  coarsePointer: Ref<boolean> | { value: boolean };
}

export function useContextActions(deps: ContextActionsDeps) {
  const pendingDelete = ref<{ cards: string[]; edges: string[] } | null>(null);
  let deleteTimer: ReturnType<typeof setTimeout> | undefined;
  const clipboard = ref<ClipboardPayload | null>(null);
  /** Точка тапа/ПКМ по пустому месту — всплывающая ActionPanel (создать / вставить). */
  const spotAt = ref<{ x: number; y: number } | null>(null);
  const teamDialog = ref<{ mode: "create" | "edit"; teamId?: string; parent?: string } | null>(null);
  const teamDelete = ref<string | null>(null);
  const importAt = ref<{ x: number; y: number } | null>(null);
  const groupFile = ref<HTMLInputElement | null>(null);
  const pendingGroups = ref<{ fileName: string; parsed: PowerMapDoc; options: ImportGroupOption[] } | null>(
    null,
  );
  /**
   * Панель действий, открытая жестом (ПКМ / долгий тап): точка привязки и объект.
   * Пока выделение совпадает с target — панель стоит в точке жеста, а не у объекта.
   */
  const panelAnchor = ref<{ x: number; y: number; target: Target | null } | null>(null);
  /** Панель открыта жестом — на тач-устройстве это единственный способ её показать. */
  const pressPanel = ref(false);
  /** Номер открытия: смена ключа сбрасывает смещение драга панели. */
  const panelSeq = ref(0);
  /** Режим «Добавить связь»: ждём клик по целевой карточке. */
  const linkFrom = ref<string | null>(null);
  /** Режим «Передвинуть подпись»: id связи, у которой двигаем текст. */
  const labelMoveEdge = ref<string | null>(null);

  onScopeDispose(() => {
    if (deleteTimer) clearTimeout(deleteTimer);
  });

  // Выделение объекта снимает панель по пустому месту; уход выделения с объекта
  // закрывает панель, открытую жестом (ПКМ / долгий тап).
  watch(
    () => deps.selection.value,
    (s) => {
      if (s.cards.length || s.edges.length || s.teams.length) spotAt.value = null;
      const anchor = panelAnchor.value;
      if (anchor?.target && !selectionHas(s, anchor.target)) closePressPanel();
    },
  );

  function selectionHas(s: Selection, target: Target): boolean {
    if (target.kind === "card") return s.cards.includes(target.id);
    if (target.kind === "edge") return s.edges.includes(target.id);
    return s.teams.includes(target.id);
  }

  function closePressPanel(): void {
    panelAnchor.value = null;
    pressPanel.value = false;
  }

  /** Escape / «закрыть»: снять панель жеста и панель по пустому месту. */
  function dismissPanel(): boolean {
    const had = Boolean(panelAnchor.value) || Boolean(spotAt.value);
    closePressPanel();
    spotAt.value = null;
    return had;
  }

  const pinnedNow = computed(() => (deps.doc.value ? pinnedCount(deps.doc.value) : 0));
  const clipboardReady = computed(
    () => Boolean(clipboard.value?.people.length || clipboard.value?.teams?.length),
  );

  const basePanel = computed<PanelSpec | null>(() => {
    const d = deps.doc.value;
    const l = deps.layout.value;
    if (!d || !l) return null;
    const s = deps.selection.value;

    // Тап по пустому: новая карточка / группа / .mmd (+ «Вставить» при буфере).
    if (spotAt.value && !s.cards.length && !s.edges.length && !s.teams.length) {
      return {
        at: spotAt.value,
        actions: emptySpotActions(clipboardReady.value),
      };
    }

    if (s.teams.length === 1 && !s.cards.length && !s.edges.length) {
      const frame = l.frames.find((f) => f.id === s.teams[0]);
      if (!frame) return null;
      const actions: PanelAction[] = [
        { id: "team-props", title: "Свойства группы", icon: "props" },
        { id: "team-subgroup", title: "Вложенная группа", icon: "subgroup" },
        { id: "team-copy", title: "Копировать в буфер", icon: "copy" },
        { id: "team-delete", title: "Удалить группу", icon: "trash", danger: true },
      ];
      return { at: { x: frame.x + frame.width, y: frame.y + frame.height / 2 }, actions };
    }

    // Связь: добавить/удалить узел вручную, удалить связь — без подтверждения.
    if (s.edges.length === 1 && !s.cards.length && !s.teams.length) {
      const edgeId = s.edges[0];
      const link = l.links.find((x) => x.id === edgeId);
      const relation = d.relations.find((r) => r.id === edgeId);
      if (!link || !relation) return null;
      const picked = deps.pickedWaypoint.value;
      const hasPicked = Boolean(picked && picked.edge === edgeId);
      const hasLabel = Boolean(relation.label?.trim());
      const actions: PanelAction[] = [
        {
          id: "edge-add-node",
          title: "Добавить узел",
          icon: "plus",
          disabled: relation.line === "straight",
        },
        {
          id: "edge-remove-node",
          title: "Удалить выделенный узел",
          icon: "minus",
          disabled: !hasPicked,
        },
      ];
      if (hasLabel) {
        actions.push({ id: "edge-move-label", title: "Передвинуть подпись", icon: "text-move" });
      }
      actions.push(
        { id: "props", title: "Свойства связи", icon: "props" },
        { id: "edge-delete", title: "Удалить связь", icon: "trash", danger: true },
      );
      const otherPaths = l.links
        .filter((other) => other.id !== link.id)
        .map((other) => other.points);
      return {
        at: edgePanelAt(link, l.cards, actions.length, { otherPaths }),
        actions,
        place: "topLeft",
      };
    }

    if (!s.cards.length || s.edges.length || s.teams.length) return null;
    const first = l.cards.find((c) => c.id === s.cards[0]);
    if (!first) return null;
    const single = s.cards.length === 1;
    const actions: PanelAction[] = [];
    if (single) {
      actions.push(
        { id: "boss", title: "Добавить начальника (над карточкой)", icon: "boss" },
        { id: "colleague", title: "Добавить коллегу (справа)", icon: "colleague" },
        { id: "subordinate", title: "Добавить подчинённого (под карточкой)", icon: "subordinate" },
        { id: "add-link", title: "Добавить связь", icon: "link" },
      );
    }
    actions.push(
      { id: "copy", title: "Копировать в буфер", icon: "copy" },
      { id: "group", title: "Создать группу из выделенных", icon: "group" },
      { id: "delete", title: "Удалить", icon: "trash", danger: true },
    );
    if (single) actions.push({ id: "props", title: "Свойства", icon: "props" });
    return {
      at: single
        ? { x: first.x + first.width, y: first.y + first.height / 2 }
        : { x: first.x + first.width, y: first.y },
      actions,
    };
  });

  /**
   * Ключ текущего объекта для панели: смена выделения сбрасывает смещение драга,
   * поэтому каждая панель открывается у своего объекта.
   */
  const selectionKey = computed(() => {
    const s = deps.selection.value;
    if (s.teams.length === 1 && !s.cards.length && !s.edges.length) return `team:${s.teams[0]}`;
    if (s.edges.length === 1 && !s.cards.length && !s.teams.length) return `edge:${s.edges[0]}`;
    if (s.cards.length) return `cards:${s.cards.join(",")}`;
    return "spot";
  });

  /**
   * Панель для холста. Жест (ПКМ / долгий тап) ставит её в точку нажатия;
   * на тач-устройстве тап панель не показывает вовсе — только выделение.
   */
  const panel = computed<PanelSpec | null>(() => {
    const spec = basePanel.value;
    const anchor = panelAnchor.value;
    if (anchor) {
      if (!spec) return null;
      return {
        ...spec,
        at: { x: anchor.x, y: anchor.y },
        place: "topLeft",
        key: `${spec.key ?? "panel"}:press:${panelSeq.value}`,
      };
    }
    if (!spec) return null;
    if (deps.coarsePointer.value && !pressPanel.value) return null;
    return { ...spec, key: selectionKey.value };
  });

  function patchPerson(id: string, patch: Partial<Person>): void {
    if (!deps.doc.value) return;
    const next = updatePerson(deps.doc.value, id, patch);
    if (next !== deps.doc.value) deps.applyDoc(next, "правка карточки");
  }

  function patchMany(ids: string[], patch: Partial<Person>): void {
    if (!deps.doc.value) return;
    const next = patch.team ? assignTeam(deps.doc.value, ids, patch.team) : deps.doc.value;
    if (next !== deps.doc.value) {
      deps.applyDoc(next, ids.length > 1 ? `правка ${ids.length} карточек` : "правка карточки");
    }
  }

  function patchRelation(id: string, patch: Partial<Relation>): void {
    if (!deps.doc.value) return;
    const next = updateRelation(deps.doc.value, id, patch);
    if (next !== deps.doc.value) deps.applyDoc(next, "правка связи");
  }

  function onMove(id: string, x: number, y: number, prev?: { x: number; y: number }): void {
    if (!deps.doc.value) return;
    const doc = deps.doc.value;
    if (id === LEGEND_DRAG_ID) {
      deps.applyDoc(
        { ...doc, legend: { ...doc.legend, x: Math.round(x), y: Math.round(y) } },
        "перемещение легенды",
      );
      return;
    }
    if (id === COMMS_DRAG_ID) {
      deps.applyDoc(
        { ...doc, commsAt: { x: Math.round(x), y: Math.round(y) } },
        "перемещение таблицы",
      );
      return;
    }
    deps.applyDoc(withPinned(doc, id, x, y, prev), "перемещение карточки");
  }

  function onMoveMany(moves: { id: string; x: number; y: number; prev?: { x: number; y: number } }[]): void {
    if (!deps.doc.value) return;
    let next = deps.doc.value;
    const cards: { id: string; x: number; y: number; prev?: { x: number; y: number } }[] = [];
    for (const m of moves) {
      if (m.id === LEGEND_DRAG_ID) {
        next = { ...next, legend: { ...next.legend, x: Math.round(m.x), y: Math.round(m.y) } };
        continue;
      }
      if (m.id === COMMS_DRAG_ID) {
        next = { ...next, commsAt: { x: Math.round(m.x), y: Math.round(m.y) } };
        continue;
      }
      cards.push(m);
    }
    // Один проход: via/labelAt не сдвигаются дважды на оба конца связи.
    if (cards.length) next = withPinnedMany(next, cards);
    deps.applyDoc(next, `перемещение команды (${moves.length})`);
  }

  function onRoute(
    id: string,
    via: { x: number; y: number }[],
    sides?: {
      fromSide?: "top" | "bottom" | "left" | "right";
      toSide?: "top" | "bottom" | "left" | "right";
      fromAlong?: number;
      toAlong?: number;
    },
  ): void {
    const relation = deps.doc.value?.relations.find((r) => r.id === id);
    patchRelation(
      id,
      relation
        ? routePatch(relation, via, sides)
        : {
            via: via.length ? via : undefined,
            ...(sides?.fromSide !== undefined ? { fromSide: sides.fromSide } : {}),
            ...(sides?.toSide !== undefined ? { toSide: sides.toSide } : {}),
            ...(sides?.fromAlong !== undefined ? { fromAlong: sides.fromAlong } : {}),
            ...(sides?.toAlong !== undefined ? { toAlong: sides.toAlong } : {}),
          },
    );
  }

  function onWaypointDelete(edge: string, index: number): void {
    const relation = deps.doc.value?.relations.find((r) => r.id === edge);
    if (!relation?.via?.length) return;
    const via = relation.via.filter((_, i) => i !== index);
    patchRelation(edge, routePatch(relation, via));
    const left = deps.pickedWaypoint.value;
    deps.pickedWaypoint.value =
      left && left.edge === edge ? (via.length ? { edge, index: Math.min(index, via.length - 1) } : null) : left;
  }

  function deleteTargets(): { cards: string[]; edges: string[] } {
    const cards = [...deps.selection.value.cards];
    const edges = new Set(deps.selection.value.edges);
    if (deps.doc.value && cards.length) {
      for (const r of deps.doc.value.relations) {
        if (cards.includes(r.from) || cards.includes(r.to)) edges.add(r.id);
      }
    }
    return { cards, edges: [...edges] };
  }

  function askDelete(): void {
    const targets = deleteTargets();
    if (!targets.cards.length && !targets.edges.length) return;
    pendingDelete.value = targets;
    if (deleteTimer) clearTimeout(deleteTimer);
    deleteTimer = setTimeout(() => (pendingDelete.value = null), 6000);
  }

  function doDelete(): void {
    const targets = pendingDelete.value;
    pendingDelete.value = null;
    if (deleteTimer) clearTimeout(deleteTimer);
    if (!deps.doc.value || !targets) return;
    let next = deps.doc.value;
    if (targets.edges.length) next = removeRelations(next, targets.edges);
    if (targets.cards.length) next = removePeople(next, targets.cards);
    if (next === deps.doc.value) return;
    deps.applyDoc(
      next,
      targets.cards.length ? `удаление карточек (${targets.cards.length})` : "удаление связей",
    );
    deps.clearSelection();
  }

  function deleteRelationsOnly(ids: string[]): void {
    if (!deps.doc.value || !ids.length) return;
    const next = removeRelations(deps.doc.value, ids);
    if (next === deps.doc.value) return;
    deps.applyDoc(next, ids.length > 1 ? `удаление связей (${ids.length})` : "удаление связи");
    deps.setSelection({ ...deps.selection.value, edges: [] });
  }

  async function createAt(point: { x: number; y: number }, team?: string): Promise<void> {
    if (!deps.doc.value) return;
    const res = addPerson(deps.doc.value, { name: "Новая карточка", at: point, team });
    deps.applyDoc(res.doc, "новая карточка");
    deps.setSelection({ cards: [res.id], edges: [], teams: [] });
    await nextTick();
    deps.focusPersonId();
  }

  function addLink(from: string, to: string, kind: Relation["kind"], linkType?: string): void {
    if (!deps.doc.value) return;
    const type =
      linkType ??
      (kind === "influence" ? deps.doc.value.linkStyles[0]?.name : undefined);
    const res = addRelation(deps.doc.value, { from, to, kind, linkType: type });
    if (!res) {
      deps.say("такая связь уже есть");
      return;
    }
    deps.applyDoc(res.doc, "новая связь");
    deps.setSelection({ cards: [], edges: [res.id], teams: [] });
  }

  function beginAddLink(): void {
    const id = deps.selection.value.cards[0];
    if (!id) return;
    linkFrom.value = id;
    deps.say("Выберите карточку для связи · Esc — отмена");
  }

  function cancelAddLink(): boolean {
    if (!linkFrom.value) return false;
    linkFrom.value = null;
    deps.say("создание связи отменено");
    return true;
  }

  /**
   * Клик в режиме «Добавить связь»: цель — новая связь, иначе false
   * (обычное выделение).
   */
  function consumeLinkPick(target: Target | null): boolean {
    const from = linkFrom.value;
    if (!from) return false;
    if (!target || target.kind !== "card") {
      cancelAddLink();
      return true;
    }
    if (target.id === from) {
      deps.say("выберите другую карточку");
      return true;
    }
    linkFrom.value = null;
    addLink(from, target.id, "influence");
    return true;
  }

  async function relayoutAll(keepPins = true): Promise<void> {
    if (!deps.doc.value) return;
    const next = autoRelayout(deps.doc.value, deps.themeTokens.value, {
      keepPins,
      view: deps.cardView.value,
    });
    if (next === deps.doc.value) return;
    deps.applyDoc(next, keepPins ? "авто-раскладка" : "раскладка заново");
    await nextTick();
    deps.getCanvas()?.fit();
  }

  function unpin(id: string): void {
    if (!deps.doc.value) return;
    const next = withUnpinned(deps.doc.value, id);
    if (next !== deps.doc.value) deps.applyDoc(next, "возврат в раскладку");
  }

  function addRelativeCard(kind: RelativeKind): void {
    const d = deps.doc.value;
    const l = deps.layout.value;
    const id = deps.selection.value.cards[0];
    if (!d || !l || !id) return;
    const card = l.cards.find((c) => c.id === id);
    if (!card) return;
    const res = addRelative(d, id, kind, {
      x: card.x,
      y: card.y,
      width: card.width,
      height: card.height,
    });
    if (!res) return;
    deps.applyDoc(res.doc, `новый ${RELATIVE_TITLES[kind]}`);
    deps.setSelection({ cards: [res.id], edges: [], teams: [] });
  }

  function layoutPositionsOf(ids: Iterable<string>): Record<string, { x: number; y: number }> {
    const want = new Set(ids);
    const positions: Record<string, { x: number; y: number }> = {};
    for (const card of deps.layout.value?.cards ?? []) {
      if (want.has(card.id)) positions[card.id] = { x: card.x, y: card.y };
    }
    return positions;
  }

  function announceCopy(payload: ClipboardPayload): void {
    const n = payload.people.length;
    const links = payload.relations.length;
    const groups = payload.teams?.length ?? 0;
    if (groups) {
      deps.say(
        links
          ? `скопировано групп: ${groups}, карточек: ${n}, связей: ${links} — тапните свободное место`
          : `скопировано групп: ${groups}, карточек: ${n} — тапните свободное место`,
      );
      return;
    }
    deps.say(
      links
        ? `скопировано карточек: ${n}, связей внутри: ${links} — тапните свободное место`
        : `скопировано карточек: ${n} — тапните свободное место`,
    );
  }

  function copyGroup(teamId: string): void {
    if (!deps.doc.value || !teamId) return;
    const positions: Record<string, { x: number; y: number }> = {};
    for (const card of deps.layout.value?.cards ?? []) {
      positions[card.id] = { x: card.x, y: card.y };
    }
    const payload = copyTeam(deps.doc.value, teamId, positions);
    if (!payload.teams?.length && !payload.people.length) return;
    clipboard.value = payload;
    spotAt.value = null;
    announceCopy(payload);
  }

  function copySelected(): void {
    const d = deps.doc.value;
    if (!d) return;
    const s = deps.selection.value;
    if (s.teams.length === 1 && !s.cards.length && !s.edges.length) {
      copyGroup(s.teams[0]);
      return;
    }
    if (!s.cards.length) return;
    clipboard.value = copySelection(d, s.cards, layoutPositionsOf(s.cards));
    spotAt.value = null;
    announceCopy(clipboard.value);
  }

  function pasteHere(at?: { x: number; y: number }): void {
    const d = deps.doc.value;
    const payload = clipboard.value;
    if (!d || !payload) return;
    const point =
      at ??
      spotAt.value ??
      deps.getCanvas()?.pointerWorld() ??
      deps.layout.value?.origin ??
      { x: 40, y: 40 };
    spotAt.value = null;
    const res = pasteClipboard(d, payload, point);
    if (!res.ids.length && !res.teamIds.length) return;
    deps.applyDoc(
      res.doc,
      res.teamIds.length ? `вставка группы (${res.ids.length})` : `вставка (${res.ids.length})`,
    );
    if (res.teamIds.length) {
      deps.setSelection({ cards: [], edges: [], teams: [res.teamIds[0]] });
    } else {
      deps.setSelection({ cards: res.ids, edges: [], teams: [] });
    }
    deps.say(
      payload.relations.length
        ? `вставлено карточек: ${res.ids.length}, связей: ${payload.relations.length}`
        : `вставлено карточек: ${res.ids.length}`,
    );
  }

  function createGroupFromSelection(): void {
    const d = deps.doc.value;
    const ids = [...deps.selection.value.cards];
    if (!d || !ids.length) return;
    const parent = commonTeam(d, ids);
    const res = groupCards(d, ids, { parent });
    if (!res.id) return;
    deps.applyDoc(res.doc, `группа из выделенных (${ids.length})`);
    deps.setSelection({ cards: [], edges: [], teams: [res.id] });
    teamDialog.value = { mode: "edit", teamId: res.id };
  }

  async function createGroupAt(at: { x: number; y: number }): Promise<void> {
    const d = deps.doc.value;
    if (!d) return;
    const team = createTeam(d, {});
    const card = addPerson(team.doc, { name: "Новая карточка", at, team: team.id });
    deps.applyDoc(card.doc, "новая группа");
    deps.setSelection({ cards: [], edges: [], teams: [team.id] });
    await nextTick();
    teamDialog.value = { mode: "edit", teamId: team.id };
  }

  function expandTeam(teamId: string): void {
    const d = deps.doc.value;
    if (!d || !teamId) return;
    const next = expandTeamLevel(d, teamId);
    if (next !== d) deps.applyDoc(next, "раскрыт уровень группы");
  }

  function saveTeam(value: { label: string; parent?: string; levels?: number }): void {
    const d = deps.doc.value;
    const dialog = teamDialog.value;
    if (!d || !dialog) return;
    if (dialog.mode === "edit" && dialog.teamId) {
      const next = updateTeam(d, dialog.teamId, value);
      if (next !== d) deps.applyDoc(next, "правка группы");
    } else {
      const res = createTeam(d, { ...value, parent: value.parent ?? dialog.parent });
      deps.applyDoc(res.doc, "новая группа");
      deps.setSelection({ cards: [], edges: [], teams: [res.id] });
    }
    teamDialog.value = null;
  }

  function deleteGroup(mode: "keep" | "people"): void {
    const d = deps.doc.value;
    const id = teamDelete.value;
    teamDelete.value = null;
    if (!d || !id) return;
    const next = dissolveTeam(d, id, mode);
    if (next === d) return;
    deps.applyDoc(next, mode === "people" ? "удаление группы с людьми" : "роспуск группы");
    deps.clearSelection();
  }

  async function onGroupFile(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const text = await file.text();
    const res = parseMermaid(text);
    if (!res.ok || !res.doc) {
      deps.say(`файл не разобран: ошибок ${res.errors.length}`);
      return;
    }
    const parsed = res.doc;
    const options: ImportGroupOption[] = parsed.teams
      .map((t) => ({
        id: t.id,
        label: t.label || t.id,
        parent: t.parent,
        count: parsed.people.filter((p) => p.team === t.id).length,
      }))
      .filter((g) => g.count > 0);
    if (!options.length) {
      deps.say("в файле нет групп, к которым приписаны люди");
      return;
    }
    pendingGroups.value = { fileName: file.name, parsed, options };
  }

  function insertGroups(ids: string[]): void {
    const d = deps.doc.value;
    const pending = pendingGroups.value;
    pendingGroups.value = null;
    if (!d || !pending) return;
    const at = importAt.value ?? deps.layout.value?.origin ?? { x: 0, y: 0 };
    const res = importGroups(d, pending.parsed, ids, at);
    if (!res.teams) {
      deps.say("в выбранных группах нет людей");
      return;
    }
    deps.applyDoc(res.doc, `импорт групп (${res.teams})`);
    deps.setSelection({ cards: [], edges: [], teams: res.teamId ? [res.teamId] : [] });
    deps.say(`вставлено групп: ${res.teams}, карточек: ${res.ids.length}`);
  }

  /** Добавить via в середину выделенной связи и выделить новый узел. */
  function addEdgeNode(): void {
    const edgeId = deps.selection.value.edges[0];
    if (!edgeId || !deps.doc.value) return;
    const relation = deps.doc.value.relations.find((r) => r.id === edgeId);
    if (!relation || relation.line === "straight") return;
    const link = deps.layout.value?.links.find((l) => l.id === edgeId);
    const via = (relation.via ?? []).map((p) => ({ ...p }));
    let point = link
      ? {
          x: Math.round((link.from.x + link.to.x) / 2),
          y: Math.round((link.from.y + link.to.y) / 2),
        }
      : { x: 0, y: 0 };
    if (link && link.points.length >= 2) {
      // Вставка на середину самого длинного сегмента пути.
      let best = 0;
      let bestLen = -1;
      for (let i = 0; i < link.points.length - 1; i += 1) {
        const a = link.points[i];
        const b = link.points[i + 1];
        const len = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
        if (len > bestLen) {
          bestLen = len;
          best = i;
          point = {
            x: Math.round((a.x + b.x) / 2),
            y: Math.round((a.y + b.y) / 2),
          };
        }
      }
      // Индекс в via: сегмент 0 = до первого via, последний = после последнего.
      const slot = Math.min(best, via.length);
      via.splice(slot, 0, point);
      patchRelation(edgeId, routePatch(relation, via));
      deps.pickedWaypoint.value = { edge: edgeId, index: slot };
      return;
    }
    via.push(point);
    patchRelation(edgeId, routePatch(relation, via));
    deps.pickedWaypoint.value = { edge: edgeId, index: via.length - 1 };
  }

  function onPanelAction(id: string): void {
    const at = spotAt.value;
    // Клик по кнопке закрывает панель жеста: дальше работает выделение/диалог.
    closePressPanel();
    if (id === "boss" || id === "colleague" || id === "subordinate") addRelativeCard(id);
    else if (id === "add-link") beginAddLink();
    else if (id === "copy") copySelected();
    else if (id === "paste") pasteHere();
    else if (id === "new" && at) void createAt(at);
    else if (id === "new-group" && at) void createGroupAt(at);
    else if (id === "group-import" && at) {
      importAt.value = at;
      spotAt.value = null;
      groupFile.value?.click();
    } else if (id === "group") createGroupFromSelection();
    else if (id === "delete") askDelete();
    else if (id === "props") deps.openInspector();
    else if (id === "edge-add-node") addEdgeNode();
    else if (id === "edge-remove-node") {
      const picked = deps.pickedWaypoint.value;
      if (picked) onWaypointDelete(picked.edge, picked.index);
    } else if (id === "edge-delete") {
      const edges = [...deps.selection.value.edges];
      if (edges.length) deleteRelationsOnly(edges);
    } else if (id === "edge-move-label") {
      const edgeId = deps.selection.value.edges[0];
      if (edgeId) {
        labelMoveEdge.value = edgeId;
        deps.say("перетащите подпись на новое место");
      }
    } else if (id === "team-props") teamDialog.value = { mode: "edit", teamId: deps.selection.value.teams[0] };
    else if (id === "team-subgroup") {
      teamDialog.value = { mode: "create", parent: deps.selection.value.teams[0] };
    } else if (id === "team-copy") copyGroup(deps.selection.value.teams[0]);
    else if (id === "team-delete") teamDelete.value = deps.selection.value.teams[0];
  }

  function addLinkType(): void {
    if (!deps.doc.value) return;
    const name = uniqueLinkStyleName(deps.doc.value, "link");
    const res = addLinkStyle(deps.doc.value, { name, label: name });
    if (!res) return;
    deps.applyDoc(res.doc, "новый тип связи");
  }

  function patchLinkType(name: string, patch: Partial<LinkStyleDef>): void {
    if (!deps.doc.value) return;
    const next = updateLinkStyle(deps.doc.value, name, patch);
    if (!next || next === deps.doc.value) {
      if (patch.name) deps.say("имя типа занято или недопустимо");
      return;
    }
    const label =
      patch.name && patch.name !== name
        ? `переименование типа связи`
        : "правка типа связи";
    deps.applyDoc(next, label);
  }

  function deleteLinkType(name: string): void {
    if (!deps.doc.value) return;
    const next = removeLinkStyle(deps.doc.value, name);
    if (next === deps.doc.value) return;
    deps.applyDoc(next, "удаление типа связи");
  }

  /** ПКМ и долгий тап: панель действий в точке жеста (замена контекстному меню). */
  function onContext(
    target: Target | null,
    point: { x: number; y: number },
    _screen: { x: number; y: number },
  ): void {
    panelSeq.value += 1;
    pressPanel.value = true;
    if (target) {
      deps.onPick(target, false);
      spotAt.value = null;
      panelAnchor.value = { x: point.x, y: point.y, target };
      return;
    }
    deps.clearSelection();
    panelAnchor.value = null;
    spotAt.value = point;
  }

  /**
   * Тап по пустому месту: «создать / вставить». На таче тап панель только
   * снимает (pressPanel = false), показывается она лишь после долгого тапа.
   */
  function onSpotMenu(point: { x: number; y: number }, _screen: { x: number; y: number }): void {
    deps.clearSelection();
    panelAnchor.value = null;
    pressPanel.value = false;
    spotAt.value = point;
  }

  function dismissSpot(): boolean {
    if (!spotAt.value) return false;
    spotAt.value = null;
    return true;
  }

  function onStripUpdate(strip: PowerMapDoc["strip"]): void {
    if (!deps.doc.value) return;
    deps.applyDoc({ ...deps.doc.value, strip }, "полоса свойств");
  }

  function toggleComms(event: Event): void {
    if (!deps.doc.value) return;
    const on = (event.target as HTMLInputElement).checked;
    deps.applyDoc(
      { ...deps.doc.value, comms: on },
      on ? "показать коммуникации" : "скрыть коммуникации",
    );
  }

  function toggleLegend(): void {
    if (!deps.doc.value) return;
    const on = !deps.doc.value.legend.on;
    deps.applyDoc(
      { ...deps.doc.value, legend: { ...deps.doc.value.legend, on } },
      on ? "показать легенду" : "скрыть легенду",
    );
  }

  return {
    pendingDelete,
    teamDialog,
    teamDelete,
    groupFile,
    pendingGroups,
    panel,
    pinnedNow,
    patchPerson,
    patchMany,
    patchRelation,
    onMove,
    onMoveMany,
    onRoute,
    onWaypointDelete,
    askDelete,
    doDelete,
    deleteRelationsOnly,
    createAt,
    addLink,
    relayoutAll,
    unpin,
    copySelected,
    pasteHere,
    expandTeam,
    saveTeam,
    deleteGroup,
    onGroupFile,
    insertGroups,
    onPanelAction,
    onContext,
    onSpotMenu,
    dismissSpot,
    dismissPanel,
    onStripUpdate,
    addLinkType,
    patchLinkType,
    deleteLinkType,
    toggleComms,
    toggleLegend,
    linkFrom,
    labelMoveEdge,
    consumeLinkPick,
    cancelAddLink,
    cancelLabelMove: (): boolean => {
      if (!labelMoveEdge.value) return false;
      labelMoveEdge.value = null;
      deps.say("перемещение подписи отменено");
      return true;
    },
    finishLabelMove: (id: string, at: { x: number; y: number }) => {
      if (labelMoveEdge.value !== id) return;
      patchRelation(id, { labelAt: { x: Math.round(at.x), y: Math.round(at.y) } });
      labelMoveEdge.value = null;
      deps.say("подпись сдвинута");
    },
  };
}
