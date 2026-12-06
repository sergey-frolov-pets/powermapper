<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onScopeDispose, ref, watch } from "vue";
import AppSidebar from "@/components/shell/AppSidebar.vue";
import AppStage from "@/components/shell/AppStage.vue";
import AppDialogs from "@/components/shell/AppDialogs.vue";
import { useDocumentSession } from "@/composables/useDocumentSession";
import { useEditorChrome } from "@/composables/useEditorChrome";
import { useEditorSelection } from "@/composables/useEditorSelection";
import { useContextActions } from "@/composables/useContextActions";
import { usePwaInstall } from "@/composables/usePwaInstall";
import { parseMermaid } from "@/core/parse/adapter";
import { exportMermaid } from "@/core/parse/mermaid-export";
import { computeLayout } from "@/core/layout";
import { updatePerson } from "@/core/edit/ops";
import { processPhoto } from "@/core/photo/process";
import { renderSvg } from "@/core/render/svg";
import { putAsset } from "@/data/idb/store";
import { ShortcutRegistry } from "@/core/shortcuts";
import { emptySelection } from "@/core/selection";
import type { ExtParseError } from "@/core/import-issues";
import type { ImportDiff, ImportIssue } from "@/core/import";
import type { PowerMapDoc } from "@/core/model/doc";
import type { PhotoIndex } from "@/core/photo/index-files";
import { entryByPath, type PhotoMatchPlan } from "@/core/photo/match";
import { SAMPLE_TEAMS } from "@/samples";

const appVersion = __APP_VERSION__;
const appVersionTitle = `сборка ${__APP_BUILD__.build} · коммит ${__APP_BUILD__.sha} · ${__APP_BUILD__.date} МСК`;

const session = useDocumentSession();
const { doc, docs, saveState, canUndo, canRedo, undoLabel, redoLabel, applyDoc, replaceDoc, openDoc } = session;
const chrome = useEditorChrome();
const { theme, themeTokens, cardView, drawerOpen, coarsePointer, notice, say, onSidebarAct } = chrome;
const pwa = usePwaInstall();
const { showInstall, iosTipOpen, install: installPwa, dismissIosTip } = pwa;

const stageRef = ref<InstanceType<typeof AppStage> | null>(null);
const layout = computed(() =>
  doc.value ? computeLayout(doc.value, themeTokens.value, cardView.value) : null,
);

const editor = useEditorSelection({ doc, layout, coarsePointer, say });
const {
  selection, pickedWaypoint, panelOpen, inspectorPeople, inspectorRelation, inspectorWaypoint,
  inspectorAt, clearSelection, onPick, onMarquee, onWaypointPick, inspectTarget,
  openInspector, openInspectorFor, closeInspector, setSelection,
} = editor;

const actions = useContextActions({
  doc, layout, selection, setSelection, clearSelection, onPick, openInspector, applyDoc, say,
  themeTokens, cardView, getCanvas: () => stageRef.value, focusPersonId: () => stageRef.value?.focusPersonId(),
  pickedWaypoint,
});
const {
  pendingDelete, teamDialog, teamDelete, groupFile, pendingGroups, ctxMenu, ctxItems, panel, pinnedNow,
  patchPerson, patchMany, patchRelation, onMove, onMoveMany, onRoute, onWaypointDelete, askDelete, doDelete,
  deleteRelationsOnly, duplicateSelection, addLink, relayoutAll, unpin, copySelected, pasteHere, expandTeam,
  saveTeam, deleteGroup, onGroupFile, insertGroups, onPanelAction, onContext, onSpotMenu, onCtxPick,
  onStripUpdate, addLinkType, patchLinkType, deleteLinkType, toggleComms,
  consumeLinkPick, cancelAddLink,
} = actions;

const issues = ref<ExtParseError[]>([]);
const importOpen = ref(false);
const importText = ref(SAMPLE_TEAMS);
const stripBuilderOpen = ref(false);
const excelOpen = ref(false);
const photosOpen = ref(false);
const photoMatchOpen = ref(false);
const photoIndex = ref<PhotoIndex | null>(null);
const photoError = ref<string | null>(null);
const sourceText = computed(() => (doc.value ? exportMermaid(doc.value) : ""));

watch(doc, async (next) => {
  if (!next) return;
  await nextTick();
  stageRef.value?.fit();
});

let validateTimer: ReturnType<typeof setTimeout> | undefined;
function validateNow(): void {
  if (validateTimer) clearTimeout(validateTimer);
  validateTimer = undefined;
  const res = parseMermaid(importText.value);
  issues.value = res.ok || !res.doc ? res.errors : [];
}
function onImportText(value: string): void {
  importText.value = value;
  if (validateTimer) clearTimeout(validateTimer);
  validateTimer = setTimeout(validateNow, 250);
}
function toggleImport(): void {
  importOpen.value = !importOpen.value;
  if (importOpen.value) {
    excelOpen.value = false;
    validateNow();
  }
}
function openExcel(): void {
  excelOpen.value = true;
  importOpen.value = false;
  photosOpen.value = false;
}
function openPhotos(): void {
  photosOpen.value = true;
  photoMatchOpen.value = false;
  excelOpen.value = false;
  importOpen.value = false;
}
function onPhotosIndexed(index: PhotoIndex): void {
  photoIndex.value = index;
  photosOpen.value = false;
  if (!doc.value?.people.length) {
    say(`Индекс фото: ${index.entries.length}. Сначала откройте карту с карточками.`);
    return;
  }
  photoMatchOpen.value = true;
}
function backPhotoMatch(): void {
  photoMatchOpen.value = false;
  photosOpen.value = true;
}
async function onPhotoMatchApply(plan: PhotoMatchPlan): Promise<void> {
  if (!doc.value || !photoIndex.value) return;
  const index = photoIndex.value;
  let next = doc.value;
  const assets = { ...next.assets };
  let ok = 0;
  let fail = 0;
  for (const row of plan.rows) {
    if (!row.photoPath) continue;
    const entry = entryByPath(index, row.photoPath);
    if (!entry) {
      fail += 1;
      continue;
    }
    try {
      const shot = await processPhoto(entry.blob, undefined, entry.mime, entry.fileName);
      const assetId = newAssetId();
      await putAsset({
        id: assetId,
        blob: shot.blob,
        width: shot.width,
        height: shot.height,
        createdAt: Date.now(),
      });
      const person = next.people.find((p) => p.id === row.personId);
      if (person?.photo) delete assets[person.photo.assetId];
      assets[assetId] = {
        kind: "photo",
        width: shot.width,
        height: shot.height,
        dataUrl: shot.dataUrl,
      };
      next = updatePerson(
        { ...next, assets },
        row.personId,
        { photo: { assetId, mode: "photo" }, photoUrl: undefined },
      );
      ok += 1;
    } catch {
      fail += 1;
    }
  }
  applyDoc(next, "фото из папки/ZIP");
  photoMatchOpen.value = false;
  photoError.value = fail ? `Не удалось обработать ${fail} файл(ов)` : null;
  say(`Фото: применено ${ok}${fail ? `, ошибок ${fail}` : ""}`);
}
function onExcelApply(payload: { doc: PowerMapDoc; issues: ImportIssue[]; diff: ImportDiff }): void {
  replaceDoc(payload.doc);
  clearSelection();
  excelOpen.value = false;
  const { added, updated, removed } = payload.diff.summary;
  const errors = payload.issues.filter((i) => i.level === "error").length;
  const warns = payload.issues.filter((i) => i.level === "warning").length;
  const notes =
    errors || warns ? ` · замечаний ${errors}/${warns}` : "";
  say(
    `Excel (${payload.diff.strategy}): +${added} ~${updated} −${removed} · ${payload.doc.people.length} чел.${notes}`,
  );
}
function loadSource(text: string): void {
  const res = parseMermaid(text);
  if (!res.ok || !res.doc) { issues.value = res.errors; return; }
  issues.value = [];
  replaceDoc(res.doc);
  clearSelection();
  importOpen.value = false;
}
function startSample(): void { loadSource(SAMPLE_TEAMS); }
function undo(): void { if (!stageRef.value?.isDragging()) session.undo(); }
function redo(): void { if (!stageRef.value?.isDragging()) session.redo(); }
async function openSavedDoc(id: string): Promise<void> {
  if (await openDoc(id)) { clearSelection(); issues.value = []; }
}

function newAssetId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `ph-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
async function uploadPhoto(file: File): Promise<void> {
  if (!doc.value) return;
  const id = inspectorPeople.value[0]?.id;
  if (!id) return;
  try {
    const shot = await processPhoto(file);
    const assetId = newAssetId();
    await putAsset({ id: assetId, blob: shot.blob, width: shot.width, height: shot.height, createdAt: Date.now() });
    const person = doc.value.people.find((p) => p.id === id);
    const assets = { ...doc.value.assets };
    if (person?.photo) delete assets[person.photo.assetId];
    assets[assetId] = { kind: "photo", width: shot.width, height: shot.height, dataUrl: shot.dataUrl };
    applyDoc(updatePerson({ ...doc.value, assets }, id, { photo: { assetId, mode: "photo" }, photoUrl: undefined }), "фото карточки");
    photoError.value = null;
  } catch (err) {
    photoError.value = err instanceof Error ? err.message : "Не удалось загрузить фото";
  }
}
function resetPhoto(): void {
  if (!doc.value) return;
  const id = inspectorPeople.value[0]?.id;
  if (!id) return;
  const person = doc.value.people.find((p) => p.id === id);
  const assets = { ...doc.value.assets };
  if (person?.photo) delete assets[person.photo.assetId];
  photoError.value = null;
  applyDoc(updatePerson({ ...doc.value, assets }, id, { photo: undefined, photoUrl: undefined }), "сброс фото");
}
function downloadSvg(): void {
  if (!doc.value || !layout.value) return;
  const svg = renderSvg(doc.value, layout.value, {
    theme: themeTokens.value, padding: 24, background: true, selection: selection.value, view: cardView.value, legend: true,
  });
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${doc.value.meta.title || "powermap"}.svg`;
  link.click();
  URL.revokeObjectURL(url);
}

const shortcuts = new ShortcutRegistry();
shortcuts.register({ id: "undo", label: "Отменить", combo: "Ctrl+Z", run: () => undo() });
shortcuts.register({ id: "redo", label: "Повторить", combo: "Ctrl+Shift+Z", run: () => redo() });
shortcuts.register({ id: "redo-alt", label: "Повторить (альтернатива)", combo: "Ctrl+Y", run: () => redo() });
shortcuts.register({ id: "delete", label: "Удалить выбранное", combo: "Delete", run: () => askDelete() });
shortcuts.register({ id: "delete-backspace", label: "Удалить выбранное", combo: "Backspace", run: () => askDelete() });
shortcuts.register({ id: "relayout", label: "Авто-раскладка", combo: "L", run: () => void relayoutAll(true) });
shortcuts.register({ id: "duplicate", label: "Дублировать карточку", combo: "Ctrl+D", run: () => duplicateSelection() });
shortcuts.register({ id: "copy", label: "Скопировать карточки", combo: "Ctrl+C", run: () => copySelected() });
shortcuts.register({ id: "paste", label: "Вставить карточки", combo: "Ctrl+V", run: () => pasteHere() });
function onCanvasPick(target: Parameters<typeof onPick>[0], additive: boolean): void {
  if (consumeLinkPick(target)) return;
  onPick(target, additive);
}

function onCanvasInspect(target: Parameters<typeof openInspectorFor>[0]): void {
  if (consumeLinkPick(target)) return;
  openInspectorFor(target);
}

shortcuts.register({
  id: "escape", label: "Снять выделение / закрыть диалог", combo: "Escape",
  run: () => {
    if (cancelAddLink()) return;
    if (ctxMenu.value) { ctxMenu.value = null; return; }
    if (stripBuilderOpen.value) { stripBuilderOpen.value = false; return; }
    if (drawerOpen.value) { drawerOpen.value = false; return; }
    if (importOpen.value) { importOpen.value = false; return; }
    if (excelOpen.value) { excelOpen.value = false; return; }
    if (photoMatchOpen.value) { photoMatchOpen.value = false; return; }
    if (photosOpen.value) { photosOpen.value = false; return; }
    if (pendingDelete.value) { pendingDelete.value = null; return; }
    setSelection(emptySelection());
  },
});

function onKeyDown(e: KeyboardEvent): void { shortcuts.handle(e); }
onMounted(() => window.addEventListener("keydown", onKeyDown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeyDown));
onScopeDispose(() => { if (validateTimer) clearTimeout(validateTimer); });

const undoTitle = computed(() =>
  undoLabel.value ? `Отменить: ${undoLabel.value} (${shortcuts.comboLabel("undo")})` : "Нечего отменять",
);
const redoTitle = computed(() =>
  redoLabel.value ? `Повторить: ${redoLabel.value} (${shortcuts.comboLabel("redo")})` : "Нечего повторять",
);

function setGroupFile(el: HTMLInputElement | null): void {
  groupFile.value = el;
}
</script>

<template>
  <main class="app" :class="{ 'drawer-open': drawerOpen }">
    <header class="mobile-bar">
      <button type="button" class="mb-btn" aria-label="Меню" @click="drawerOpen = true">☰</button>
      <span class="mb-title">
        {{ doc ? doc.meta.title || "Карта" : "PowerMap Studio" }}
        <span class="app-ver" :title="appVersionTitle">{{ appVersion }}</span>
      </span>
      <button type="button" class="mb-btn" aria-label="Отменить" :disabled="!canUndo" @click="undo">↶</button>
      <button type="button" class="mb-btn" aria-label="Повторить" :disabled="!canRedo" @click="redo">↷</button>
    </header>
    <div v-if="drawerOpen" class="scrim" @click="drawerOpen = false" />

    <AppSidebar
      :doc="doc" :docs="docs" :theme="theme" :card-view="cardView" :save-state="saveState"
      :can-undo="canUndo" :can-redo="canRedo" :undo-label="undoLabel" :redo-label="redoLabel"
      :undo-title="undoTitle" :redo-title="redoTitle" :pinned-now="pinnedNow" :shortcuts="shortcuts.list()"
      :app-version="appVersion" :app-version-title="appVersionTitle"
      :show-install="showInstall" :ios-tip-open="iosTipOpen"
      @sidebar-act="onSidebarAct" @close-drawer="drawerOpen = false" @start-sample="startSample"
      @toggle-import="toggleImport" @open-excel="openExcel" @open-photos="openPhotos"
      @download-svg="downloadSvg" @undo="undo" @redo="redo"
      @update:theme="theme = $event" @update:card-view="cardView = $event" @toggle-comms="toggleComms"
      @open-strip-builder="stripBuilderOpen = true; drawerOpen = false"
      @add-link-type="addLinkType" @patch-link-type="patchLinkType" @delete-link-type="deleteLinkType"
      @relayout="relayoutAll" @open-doc="openSavedDoc"
      @install-pwa="installPwa" @dismiss-ios-tip="dismissIosTip"
    />

    <AppStage
      ref="stageRef" :doc="doc" :layout="layout" :card-view="cardView" :mono="theme === 'mono'"
      :selection="selection" :panel="panel" :notice="notice" :coarse-pointer="coarsePointer"
      :inspect-target="inspectTarget" :panel-open="panelOpen" :inspector-people="inspectorPeople"
      :inspector-relation="inspectorRelation" :inspector-at="inspectorAt" :inspector-waypoint="inspectorWaypoint"
      :photo-error="photoError" :pending-delete="pendingDelete"
      @panel-action="onPanelAction" @spot-menu="onSpotMenu" @move="onMove" @move-many="onMoveMany"
      @expand-team="expandTeam" @pick="onCanvasPick" @inspect="onCanvasInspect" @marquee="onMarquee"
      @context="onContext" @link="(from, to) => addLink(from, to, 'influence')" @route="onRoute"
      @waypoint="onWaypointPick" @waypoint-remove="onWaypointDelete" @open-inspector="openInspector"
      @clear-selection="clearSelection" @do-delete="doDelete" @cancel-delete="pendingDelete = null"
      @start-sample="startSample" @open-import="importOpen = true" @patch="patchPerson" @patch-many="patchMany"
      @relation-patch="patchRelation"
      @waypoint-remove-in-panel="(i) => inspectorRelation && onWaypointDelete(inspectorRelation.id, i)"
      @waypoint-pick-in-panel="(i) => inspectorRelation && onWaypointPick(inspectorRelation.id, i)"
      @select-relation="(id) => setSelection({ cards: [], edges: [id], teams: [] })"
      @delete-relations="deleteRelationsOnly" @ask-delete="askDelete" @duplicate="duplicateSelection"
      @unpin="unpin" @add-relation="addLink" @photo-upload="uploadPhoto" @photo-reset="resetPhoto"
      @close-inspector="closeInspector"
    />

    <AppDialogs
      :ctx-menu="ctxMenu" :ctx-items="ctxItems" :team-dialog="teamDialog" :team-delete="teamDelete"
      :pending-groups="pendingGroups" :doc="doc" :import-open="importOpen" :import-text="importText"
      :issues="issues" :source-text="sourceText" :strip-builder-open="stripBuilderOpen" :excel-open="excelOpen" :photos-open="photosOpen"
      :photo-match-open="photoMatchOpen" :photo-index="photoIndex"
      @ctx-pick="onCtxPick" @close-ctx="ctxMenu = null" @group-file="onGroupFile"
      @set-group-file="setGroupFile" @save-team="saveTeam" @close-team="teamDialog = null"
      @confirm-groups="insertGroups" @close-groups="pendingGroups = null" @delete-group="deleteGroup"
      @clear-team-delete="teamDelete = null" @update:import-text="onImportText" @close-import="importOpen = false"
      @submit-import="loadSource(importText)" @strip-update="onStripUpdate"
      @close-strip-builder="stripBuilderOpen = false"
      @close-excel="excelOpen = false" @excel-apply="onExcelApply"
      @close-photos="photosOpen = false" @photos-indexed="onPhotosIndexed"
      @close-photo-match="photoMatchOpen = false" @back-photo-match="backPhotoMatch"
      @photo-match-apply="onPhotoMatchApply"
    />
  </main>
</template>
