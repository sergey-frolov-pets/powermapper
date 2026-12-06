/**
 * CRUD, панели действий, контекстное меню и команды раскладки (R1d / BL-170).
 */
import { computed, nextTick, onScopeDispose, ref, type ComputedRef, type Ref } from "vue";
import type { MenuItem } from "@/components/context-menu";
import {
  addLinkStyle,
  addPerson,
  addRelation,
  addRelative,
  assignTeam,
  copySelection,
  createTeam,
  dissolveTeam,
  duplicatePeople,
  expandTeamLevel,
  duplicateTeam,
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
import type { ImportGroupOption, PanelAction, PanelSpec } from "@/core/edit/panel";
import {
  withPinned,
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
}

export function useContextActions(deps: ContextActionsDeps) {
  const pendingDelete = ref<{ cards: string[]; edges: string[] } | null>(null);
  let deleteTimer: ReturnType<typeof setTimeout> | undefined;
  const clipboard = ref<ClipboardPayload | null>(null);
  const teamDialog = ref<{ mode: "create" | "edit"; teamId?: string; parent?: string } | null>(null);
  const teamDelete = ref<string | null>(null);
  const importAt = ref<{ x: number; y: number } | null>(null);
  const groupFile = ref<HTMLInputElement | null>(null);
  const pendingGroups = ref<{ fileName: string; parsed: PowerMapDoc; options: ImportGroupOption[] } | null>(
    null,
  );
  const ctxMenu = ref<{
    x: number;
    y: number;
    target: Target | null;
    point: { x: number; y: number };
    spot?: boolean;
  } | null>(null);
  /** Режим «Добавить связь»: ждём клик по целевой карточке. */
  const linkFrom = ref<string | null>(null);

  onScopeDispose(() => {
    if (deleteTimer) clearTimeout(deleteTimer);
  });

  const pinnedNow = computed(() => (deps.doc.value ? pinnedCount(deps.doc.value) : 0));

  const panel = computed<PanelSpec | null>(() => {
    const d = deps.doc.value;
    const l = deps.layout.value;
    if (!d || !l) return null;
    const s = deps.selection.value;

    if (s.teams.length === 1 && !s.cards.length && !s.edges.length) {
      const frame = l.frames.find((f) => f.id === s.teams[0]);
      if (!frame) return null;
      const actions: PanelAction[] = [
        { id: "team-props", title: "Свойства группы", icon: "props" },
        { id: "team-subgroup", title: "Вложенная группа", icon: "subgroup" },
        { id: "team-duplicate", title: "Дублировать группу", icon: "duplicate" },
        { id: "team-delete", title: "Удалить группу", icon: "trash", danger: true },
      ];
      return { at: { x: frame.x + frame.width, y: frame.y + frame.height / 2 }, actions };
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
      { id: "duplicate", title: "Дублировать", icon: "duplicate" },
      { id: "copy", title: "Скопировать", icon: "copy" },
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

  function onMove(id: string, x: number, y: number): void {
    if (!deps.doc.value) return;
    deps.applyDoc(withPinned(deps.doc.value, id, x, y), "перемещение карточки");
  }

  function onMoveMany(moves: { id: string; x: number; y: number }[]): void {
    if (!deps.doc.value) return;
    let next = deps.doc.value;
    for (const m of moves) next = withPinned(next, m.id, m.x, m.y);
    deps.applyDoc(next, `перемещение команды (${moves.length})`);
  }

  function onRoute(
    id: string,
    via: { x: number; y: number }[],
    sides?: { fromSide?: "top" | "bottom" | "left" | "right"; toSide?: "top" | "bottom" | "left" | "right" },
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

  function duplicateSelection(): void {
    if (!deps.doc.value || !deps.selection.value.cards.length) return;
    const positions: Record<string, { x: number; y: number }> = {};
    for (const card of deps.layout.value?.cards ?? []) positions[card.id] = { x: card.x, y: card.y };
    const res = duplicatePeople(deps.doc.value, deps.selection.value.cards, { positions });
    if (res.doc === deps.doc.value) return;
    deps.applyDoc(res.doc, `дублирование (${res.ids.length})`);
    deps.setSelection({ cards: res.ids, edges: [], teams: [] });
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

  function copySelected(): void {
    if (!deps.doc.value || !deps.selection.value.cards.length) return;
    clipboard.value = copySelection(deps.doc.value, deps.selection.value.cards);
    deps.say(`скопировано карточек: ${clipboard.value.people.length}`);
  }

  function pasteHere(): void {
    const d = deps.doc.value;
    const payload = clipboard.value;
    if (!d || !payload) return;
    const at = deps.getCanvas()?.pointerWorld() ?? deps.layout.value?.origin ?? { x: 40, y: 40 };
    const res = pasteClipboard(d, payload, at);
    if (!res.ids.length) return;
    deps.applyDoc(res.doc, `вставка (${res.ids.length})`);
    deps.setSelection({ cards: res.ids, edges: [], teams: [] });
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

  function duplicateGroup(teamId: string): void {
    const d = deps.doc.value;
    if (!d || !teamId) return;
    const positions: Record<string, { x: number; y: number }> = {};
    for (const card of deps.layout.value?.cards ?? []) positions[card.id] = { x: card.x, y: card.y };
    const res = duplicateTeam(d, teamId, { positions });
    if (!res.teamId) return;
    deps.applyDoc(res.doc, `дублирование группы (${res.ids.length})`);
    deps.setSelection({ cards: [], edges: [], teams: [res.teamId] });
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

  function onPanelAction(id: string): void {
    if (id === "boss" || id === "colleague" || id === "subordinate") addRelativeCard(id);
    else if (id === "add-link") beginAddLink();
    else if (id === "duplicate") duplicateSelection();
    else if (id === "copy") copySelected();
    else if (id === "group") createGroupFromSelection();
    else if (id === "delete") askDelete();
    else if (id === "props") deps.openInspector();
    else if (id === "team-props") teamDialog.value = { mode: "edit", teamId: deps.selection.value.teams[0] };
    else if (id === "team-subgroup") {
      teamDialog.value = { mode: "create", parent: deps.selection.value.teams[0] };
    } else if (id === "team-duplicate") duplicateGroup(deps.selection.value.teams[0]);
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

  function onContext(
    target: Target | null,
    point: { x: number; y: number },
    screen: { x: number; y: number },
  ): void {
    if (target) deps.onPick(target, false);
    ctxMenu.value = { x: screen.x, y: screen.y, target, point };
  }

  function onSpotMenu(point: { x: number; y: number }, screen: { x: number; y: number }): void {
    deps.clearSelection();
    ctxMenu.value = { x: screen.x, y: screen.y, target: null, point, spot: true };
  }

  const ctxItems = computed<MenuItem[]>(() => {
    const target = ctxMenu.value?.target;
    if (target?.kind === "card") {
      return [
        { id: "duplicate", label: "Дублировать" },
        { id: "delete", label: "Удалить карточку" },
        { id: "new", label: "Новая карточка здесь", before: true },
      ];
    }
    if (target?.kind === "edge") {
      const relation = deps.doc.value?.relations.find((r) => r.id === target.id);
      const items: MenuItem[] = [];
      const shape = relation?.line ?? (relation?.kind === "reports" ? "elbow" : "curve");
      const mark = (value: string): string => (shape === value ? "✓ " : "   ");
      items.push({ id: "line-straight", label: `${mark("straight")}Прямая линия` });
      items.push({ id: "line-elbow", label: `${mark("elbow")}Ломаная (обход карточек)` });
      items.push({ id: "line-curve", label: `${mark("curve")}Кривая линия` });
      if (relation?.via?.length) items.push({ id: "straighten", label: "Убрать изгибы", before: true });
      items.push({ id: "delete-edge", label: "Удалить связь", before: !relation?.via?.length });
      items.push({ id: "new", label: "Новая карточка здесь", before: true });
      return items;
    }
    if (ctxMenu.value?.spot) {
      return [
        { id: "new", label: "Новая карточка" },
        { id: "new-group", label: "Новая группа" },
        { id: "group-import", label: "Группа из .mmd…" },
      ];
    }
    return [
      { id: "new", label: "Новая карточка здесь" },
      { id: "relayout", label: "Авто-раскладка", before: true },
      { id: "fit", label: "Вписать в окно" },
    ];
  });

  function onCtxPick(id: string): void {
    const at = ctxMenu.value?.point;
    const target = ctxMenu.value?.target;
    ctxMenu.value = null;
    if (id === "duplicate") duplicateSelection();
    else if (id === "delete") askDelete();
    else if (id === "delete-edge") {
      pendingDelete.value = { cards: [], edges: [...deps.selection.value.edges] };
      doDelete();
    } else if (id === "straighten" && target?.kind === "edge") onRoute(target.id, []);
    else if (id.startsWith("line-") && target?.kind === "edge") {
      const line = id.replace("line-", "") as Relation["line"];
      patchRelation(target.id, { line });
    } else if (id === "new" && at) void createAt(at);
    else if (id === "new-group" && at) void createGroupAt(at);
    else if (id === "group-import" && at) {
      importAt.value = at;
      groupFile.value?.click();
    } else if (id === "relayout") void relayoutAll(true);
    else if (id === "fit") deps.getCanvas()?.fit();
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

  return {
    pendingDelete,
    teamDialog,
    teamDelete,
    groupFile,
    pendingGroups,
    ctxMenu,
    ctxItems,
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
    duplicateSelection,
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
    onCtxPick,
    onStripUpdate,
    addLinkType,
    patchLinkType,
    deleteLinkType,
    toggleComms,
    linkFrom,
    consumeLinkPick,
    cancelAddLink,
  };
}
