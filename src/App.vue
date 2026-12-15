<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onScopeDispose, ref, watch } from "vue";
import AppSidebar from "@/components/shell/AppSidebar.vue";
import ExportSizeDialog from "@/components/shell/ExportSizeDialog.vue";
import GuideLink from "@/components/shell/GuideLink.vue";
import HeaderPrefs from "@/components/shell/HeaderPrefs.vue";
import MapExportShortcuts from "@/components/shell/MapExportShortcuts.vue";
import TooltipHost from "@/components/TooltipHost.vue";
import { getAppLocale, useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";
import AppStage from "@/components/shell/AppStage.vue";
import AppDialogs from "@/components/shell/AppDialogs.vue";
import { useDocumentSession } from "@/composables/useDocumentSession";
import { useEditorChrome } from "@/composables/useEditorChrome";
import { useEditorSelection } from "@/composables/useEditorSelection";
import { useContextActions } from "@/composables/useContextActions";
import { usePwaInstall } from "@/composables/usePwaInstall";
import { usePhotoImport } from "@/composables/usePhotoImport";
import { usePresentationMode } from "@/composables/usePresentationMode";
import { useFileIo } from "@/composables/useFileIo";
import { useLibraryBackup } from "@/composables/useLibraryBackup";
import { useLibraryTree } from "@/composables/useLibraryTree";
import { useImageSize } from "@/composables/useImageSize";
import { EXPORT_PADDING, EXPORT_PIXEL_SCALE } from "@/core/export/size";
import { measureExportSize } from "@/core/render/svg";
import { useMapExport } from "@/composables/useMapExport";
import { parseMermaid } from "@/core/parse/adapter";
import { needsSceneCoordinates } from "@/core/files/mmd-profile";
import { exportMermaid, exportSceneMermaid } from "@/core/parse/mermaid-export";
import { computeLayout, type CardView } from "@/core/layout";
import { updatePerson } from "@/core/edit/ops";
import { switchCardView } from "@/core/edit/view-layout";
import { processPhoto } from "@/core/photo/process";
import { loadDoc, putAsset } from "@/data/idb/store";
import { ShortcutRegistry, isTypingEvent } from "@/core/shortcuts";
import { emptySelection } from "@/core/selection";
import { registerNudgeShortcuts } from "@/composables/useCanvasNudge";
import { docHasPresentationTracks } from "@/core/library/presentation-flag";
import type { ExtParseError } from "@/core/import-issues";
import type { ImportDiff, ImportIssue } from "@/core/import";
import { downloadTextFile, safeFileBase } from "@/core/files";
import { newDoc, type PowerMapDoc, type Relation } from "@/core/model/doc";
import { applyMapProps, exportMapProps, type MapProps } from "@/core/model/mapProps";
import { SAMPLE_TEAMS, sampleSource } from "@/samples";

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

function onCardView(next: CardView): void {
  if (next === cardView.value) return;
  if (doc.value) {
    applyDoc(
      switchCardView(doc.value, cardView.value, next, layout.value?.cards ?? []),
      "вид карточек",
    );
  }
  cardView.value = next;
}

watch(
  () => doc.value?.activeView,
  (view) => {
    if ((view === "full" || view === "compact") && view !== cardView.value) cardView.value = view;
  },
);

const editor = useEditorSelection({ doc, layout, coarsePointer, say });
const {
  selection, pickedWaypoint, panelOpen, inspectorPeople, inspectorRelation, inspectorWaypoint,
  inspectorAt, clearSelection, onPick, onMarquee, onWaypointPick,
  openInspector, openInspectorFor, closeInspector, setSelection,
} = editor;

const actions = useContextActions({
  doc, layout, selection, setSelection, clearSelection, onPick, openInspector, applyDoc, say,
  themeTokens, cardView, getCanvas: () => stageRef.value, focusPersonId: () => stageRef.value?.focusPersonId(),
  pickedWaypoint, coarsePointer,
});
const {
  pendingDelete, teamDialog, teamDelete, groupFile, pendingGroups, panel, pinnedNow,
  patchPerson, patchMany, patchRelation, onMove, onMoveMany, onRoute, onWaypointDelete, askDelete, doDelete,
  deleteRelationsOnly, addLink, relayoutAll, unpin, copySelected, pasteHere, expandTeam,
  saveTeam, deleteGroup, onGroupFile, insertGroups, onPanelAction, onContext, onSpotMenu, dismissSpot, dismissPanel,
  onStripUpdate, toggleComms, toggleLegend,
  consumeLinkPick, cancelAddLink, cancelLabelMove, finishLabelMove, labelMoveEdge,
} = actions;

const issues = ref<ExtParseError[]>([]);
const importOpen = ref(false);
const importText = ref(SAMPLE_TEAMS);
const stripBuilderOpen = ref(false);
const mapPropsOpen = ref(false);
const sourceOpen = ref(false);
const excelOpen = ref(false);
const photos = usePhotoImport({ doc, applyDoc, say });
const {
  photosOpen, photoMatchOpen, photoIndex, photoError,
  openPhotos, onPhotosIndexed, backPhotoMatch, onPhotoMatchApply, newAssetId,
} = photos;
const present = usePresentationMode({
  doc, layout, themeTokens, cardView, applyDoc, say,
  getTarget: () => stageRef.value,
  canUndo, canRedo,
  undo: () => { if (!stageRef.value?.isDragging()) session.undo(); },
  redo: () => { if (!stageRef.value?.isDragging()) session.redo(); },
});
const sourceText = computed(() => {
  const current = doc.value;
  const placed = layout.value;
  if (!current || !placed) return "";
  if (!needsSceneCoordinates(current)) return exportMermaid(current);
  return exportSceneMermaid(
    current,
    placed.cards.map((card) => ({ id: card.id, x: card.x, y: card.y, pinned: card.pinned })),
  );
});
const files = useFileIo({
  doc,
  replaceDoc,
  clearSelection,
  say,
  sceneMermaid: () => sourceText.value,
});
const {
  mmdDialogOpen, mmdProfile, openMmdDialog, saveMmd, savePowermapJson, openPowermapJson,
} = files;
const library = useLibraryBackup({ replaceDoc, clearSelection, refreshDocs: session.refreshDocs, say });
const { backupLibraryZip, restoreLibraryZip } = library;
const libraryTreeApi = useLibraryTree(docs, {
  refreshDocs: session.refreshDocs,
  say,
  applyDoc,
  activeDocId: computed(() => doc.value?.meta.id ?? null),
  clearActiveDoc: () => {
    replaceDoc(null);
    clearSelection();
  },
});
const {
  folders: libraryFolders,
  tree: libraryTree,
  rootMaps: libraryRootMaps,
  unlockedFolderIds,
  saveFolder,
  removeFolder,
  moveFolderItem,
  moveMap,
  moveMaps,
  removeMap,
  removeMaps,
  duplicateMaps,
  duplicateFolder,
  renameMap,
  lockFolder,
  unlockFolder,
  refresh: refreshLibrary,
} = libraryTreeApi;
const mapExport = useMapExport({ doc, layout, themeTokens, cardView, say });
const exportDiagram = computed(() => {
  if (!doc.value || !layout.value) return { width: 800, height: 600 };
  return measureExportSize(doc.value, layout.value, {
    theme: themeTokens.value,
    view: cardView.value,
    padding: EXPORT_PADDING,
    legend: true,
  });
});
const imageSize = useImageSize(exportDiagram, EXPORT_PIXEL_SCALE);
function downloadSvg(): void {
  void mapExport.exportSvg({
    scale: EXPORT_PIXEL_SCALE,
    transparent: imageSize.transparent.value,
    size: imageSize.override.value,
  });
}
function downloadPng(): void {
  void mapExport.exportPng({
    scale: EXPORT_PIXEL_SCALE,
    transparent: imageSize.transparent.value,
    size: imageSize.override.value,
  });
}
function copyPng(): void {
  void mapExport.copyPng({
    scale: EXPORT_PIXEL_SCALE,
    transparent: imageSize.transparent.value,
    size: imageSize.override.value,
  });
}
function downloadComms(): void {
  mapExport.exportCommsXlsx(locale.value);
}
const exportSizeOpen = ref(false);
function openExportSize(): void {
  if (!doc.value) return;
  exportSizeOpen.value = true;
}
const hasPresentationTracks = computed(() =>
  doc.value ? docHasPresentationTracks(doc.value) : false,
);

async function onRenameDoc(docId: string, title: string): Promise<void> {
  const current = doc.value?.meta.id === docId ? doc.value : (await loadDoc(docId))?.doc;
  if (!current) return;
  await renameMap(current, title);
  if (doc.value?.meta.id === docId) drawerOpen.value = false;
}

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
  photoMatchOpen.value = false;
}
function openPhotosUi(): void {
  openPhotos(() => {
    excelOpen.value = false;
    importOpen.value = false;
  });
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
function startNew(): void {
  replaceDoc(newDoc());
  clearSelection();
  issues.value = [];
  drawerOpen.value = false;
}
function startSample(): void {
  const loc = getAppLocale();
  const res = parseMermaid(sampleSource(loc));
  if (!res.ok || !res.doc) {
    issues.value = res.errors;
    return;
  }
  res.doc.meta.locale = loc;
  issues.value = [];
  replaceDoc(res.doc);
  clearSelection();
}
function openLibrary(): void {
  drawerOpen.value = true;
  void nextTick(() => {
    document.querySelector<HTMLElement>(".panel.library")?.scrollIntoView({ block: "nearest" });
  });
}
function undo(): void { if (!stageRef.value?.isDragging()) session.undo(); }
function redo(): void { if (!stageRef.value?.isDragging()) session.redo(); }
async function openSavedDoc(id: string): Promise<void> {
  if (await openDoc(id)) {
    clearSelection();
    issues.value = [];
    drawerOpen.value = false;
  }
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
function setExportSizeWidth(v: number): void { imageSize.setWidth(v); }
function setExportSizeHeight(v: number): void { imageSize.setHeight(v); }
function setExportSizeTransparent(v: boolean): void { imageSize.setTransparent(v); }
function resetExportSize(): void { imageSize.resetSize(); }

const { locale } = useAppLocale();

const shortcuts = new ShortcutRegistry();
shortcuts.register({ id: "undo", label: "Отменить", combo: "Ctrl+Z", run: () => undo() });
shortcuts.register({ id: "redo", label: "Повторить", combo: "Ctrl+Shift+Z", run: () => redo() });
shortcuts.register({ id: "redo-alt", label: "Повторить (альтернатива)", combo: "Ctrl+Y", run: () => redo() });
shortcuts.register({ id: "delete", label: "Удалить выбранное", combo: "Delete", run: () => askDelete() });
shortcuts.register({ id: "delete-backspace", label: "Удалить выбранное", combo: "Backspace", run: () => askDelete() });
shortcuts.register({ id: "relayout", label: "Выровнять неперемещённые", combo: "L", run: () => void relayoutAll(true) });
shortcuts.register({ id: "copy", label: "Копировать в буфер", combo: "Ctrl+C", run: () => copySelected() });
shortcuts.register({ id: "paste", label: "Вставить", combo: "Ctrl+V", run: () => pasteHere() });
registerNudgeShortcuts(shortcuts, {
  selection,
  layout,
  presentOpen: computed(() => present.open.value || present.panelOpen.value),
  isLocked: () => Boolean(stageRef.value?.isLocked?.()),
  onMoveMany,
});

function onCanvasPick(target: Parameters<typeof onPick>[0], additive: boolean): void {
  if (consumeLinkPick(target)) return;
  // Смена выделения сбрасывает режим «Передвинуть подпись».
  if (labelMoveEdge.value && (!target || target.kind !== "edge" || target.id !== labelMoveEdge.value)) {
    cancelLabelMove();
  }
  onPick(target, additive);
  stageRef.value?.focusCanvas?.();
}

function onCanvasInspect(target: Parameters<typeof openInspectorFor>[0]): void {
  if (consumeLinkPick(target)) return;
  openInspectorFor(target);
}

shortcuts.register({
  id: "escape", label: "Снять выделение / закрыть диалог", combo: "Escape",
  run: () => {
    if (cancelAddLink()) return;
    if (cancelLabelMove()) return;
    if (dismissSpot()) return;
    if (dismissPanel()) return;
    if (exportSizeOpen.value) { exportSizeOpen.value = false; return; }
    if (sourceOpen.value) { sourceOpen.value = false; return; }
    if (mapPropsOpen.value) return;
    if (stripBuilderOpen.value) { stripBuilderOpen.value = false; return; }
    if (drawerOpen.value) { drawerOpen.value = false; return; }
    if (importOpen.value) { importOpen.value = false; return; }
    if (excelOpen.value) { excelOpen.value = false; return; }
    if (photoMatchOpen.value) { photoMatchOpen.value = false; return; }
    if (photosOpen.value) { photosOpen.value = false; return; }
    if (present.open.value || present.panelOpen.value) { present.stop(); return; }
    if (mmdDialogOpen.value) { mmdDialogOpen.value = false; return; }
    if (pendingDelete.value) { pendingDelete.value = null; return; }
    setSelection(emptySelection());
  },
});
present.bindShortcuts((item) => shortcuts.register(item));

const SHORTCUT_LABEL_KEYS: Record<string, string> = {
  undo: "shell.sc.undo",
  redo: "shell.sc.redo",
  "redo-alt": "shell.sc.redoAlt",
  delete: "shell.sc.delete",
  "delete-backspace": "shell.sc.delete",
  relayout: "shell.sc.relayout",
  copy: "shell.sc.copy",
  paste: "shell.sc.paste",
  escape: "shell.sc.escape",
  present: "shell.sc.present",
};

const shortcutItems = computed(() =>
  shortcuts.list().map((item) => {
    const nudgeLarge = item.id.startsWith("nudge-shift-Arrow");
    const nudge = item.id.startsWith("nudge-Arrow");
    const dir = item.id.replace(/^nudge-(shift-)?Arrow/, "");
    const key = SHORTCUT_LABEL_KEYS[item.id];
    const label = nudgeLarge
      ? tt("shell.sc.nudgeLarge", locale.value, { dir })
      : nudge
        ? tt("shell.sc.nudge", locale.value, { dir })
        : key
          ? tt(key, locale.value)
          : item.label;
    return { ...item, label };
  }),
);

function onKeyDown(e: KeyboardEvent): void {
  if (present.handlePlayerKey(e)) return;
  if (e.key === "Enter" && pendingDelete.value && !isTypingEvent(e)) {
    e.preventDefault();
    doDelete();
    return;
  }
  shortcuts.handle(e);
}
onMounted(() => window.addEventListener("keydown", onKeyDown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeyDown));
onScopeDispose(() => { if (validateTimer) clearTimeout(validateTimer); });

const undoTitle = computed(() =>
  undoLabel.value
    ? tt("sidebar.undoNamed", locale.value, { action: undoLabel.value, combo: shortcuts.comboLabel("undo") })
    : tt("sidebar.undoEmpty", locale.value),
);
const redoTitle = computed(() =>
  redoLabel.value
    ? tt("sidebar.redoNamed", locale.value, { action: redoLabel.value, combo: shortcuts.comboLabel("redo") })
    : tt("sidebar.redoEmpty", locale.value),
);

function setGroupFile(el: HTMLInputElement | null): void {
  groupFile.value = el;
}

function onMapProps(props: MapProps, relations?: Relation[]): void {
  if (!doc.value) return;
  const next = applyMapProps(doc.value, props);
  applyDoc(relations ? { ...next, relations } : next, "свойства карты");
  const themeName = props.meta?.theme;
  if (themeName) theme.value = themeName;
}

function onMapPropsExport(): void {
  if (!doc.value) return;
  const text = JSON.stringify(exportMapProps(doc.value), null, 2);
  const name = `${safeFileBase(doc.value.meta.title, "karta")}.settings.json`;
  downloadTextFile(text, name, "application/json");
  say("Настройки карты сохранены");
}
</script>

<template>
  <main class="app" :class="{ 'drawer-open': drawerOpen }">
    <header class="mobile-bar">
      <div class="mb-main">
        <button type="button" class="mb-btn" :aria-label="tt('shell.menu', locale)" @click="drawerOpen = true">☰</button>
        <div v-if="!doc" class="mb-brand">
          <span class="mb-brand-name">PowerMap Studio</span>
          <span class="mb-ver" :title="appVersionTitle">{{ appVersion }}</span>
        </div>
        <span v-if="doc" class="mb-title">{{ doc.meta.title || tt("sidebar.mapFallback", locale) }}</span>
        <GuideLink test-id="mobile-guide" />
        <HeaderPrefs
          test-prefix="mobile"
          :theme="theme"
          :show-install="showInstall"
          :ios-tip-open="iosTipOpen"
          @update:theme="theme = $event"
          @install="installPwa"
          @dismiss-ios-tip="dismissIosTip"
        />
      </div>
      <div class="mb-actions">
        <button type="button" class="mb-btn" :aria-label="tt('shell.undo', locale)" :disabled="!canUndo" @click="undo">↶</button>
        <button type="button" class="mb-btn" :aria-label="tt('shell.redo', locale)" :disabled="!canRedo" @click="redo">↷</button>
        <span class="icon-split" aria-hidden="true" />
        <MapExportShortcuts
          :disabled="!doc"
          @download-svg="downloadSvg"
          @download-png="downloadPng"
          @copy-png="copyPng"
          @download-comms="downloadComms"
          @open-size="openExportSize"
        />
      </div>
    </header>
    <!-- pointerdown, не click: иначе после модалки библиотеки ghost-click закрывает drawer -->
    <div v-if="drawerOpen" class="scrim" @pointerdown="drawerOpen = false" />

    <AppSidebar
      :doc="doc" :docs="docs" :library-tree="libraryTree" :library-root-maps="libraryRootMaps"
      :library-folders="libraryFolders" :unlocked-folder-ids="unlockedFolderIds" :unlock-folder="unlockFolder"
      :theme="theme" :card-view="cardView"
      :save-state="saveState" :can-undo="canUndo" :can-redo="canRedo" :undo-label="undoLabel" :redo-label="redoLabel"
      :undo-title="undoTitle" :redo-title="redoTitle" :pinned-now="pinnedNow"
      :present-open="present.open.value || present.panelOpen.value" :has-presentation-tracks="hasPresentationTracks"
      :shortcuts="shortcutItems"
      :app-version="appVersion" :app-version-title="appVersionTitle"
      :show-install="showInstall" :ios-tip-open="iosTipOpen"
      @sidebar-act="onSidebarAct" @close-drawer="drawerOpen = false" @start-new="startNew"
      @toggle-import="toggleImport" @open-excel="openExcel" @open-photos="openPhotosUi"
      @download-svg="downloadSvg" @download-png="downloadPng"
      @copy-png="copyPng" @download-comms="downloadComms" @open-export-size="openExportSize"
      :active-size="imageSize.activeSize.value" :size-custom="imageSize.isCustom.value" :size-transparent="imageSize.transparent.value"
      @export-size-width="setExportSizeWidth" @export-size-height="setExportSizeHeight"
      @export-size-transparent="setExportSizeTransparent" @export-size-reset="resetExportSize"
      @present="present.start(); drawerOpen = false" @present-edit="present.startEdit(); drawerOpen = false" @present-stop="present.stop()"
      @present-export-gif="present.session.onExportGif()" @present-export-html="present.session.onExportHtml()"
      @present-rebuild="present.regenerate()"
      @save-mmd="openMmdDialog(); drawerOpen = false" @save-json="savePowermapJson(); drawerOpen = false"
      @open-json="openPowermapJson(); drawerOpen = false"
      @backup-zip="backupLibraryZip()" @restore-zip="restoreLibraryZip().then(() => refreshLibrary())"
      @undo="undo" @redo="redo"
      @update:theme="theme = $event" @update:card-view="onCardView"
      @toggle-comms="toggleComms" @toggle-legend="toggleLegend"
      @open-strip-builder="stripBuilderOpen = true; drawerOpen = false"
      @open-map-props="mapPropsOpen = true; drawerOpen = false"
      @open-mermaid="sourceOpen = true; drawerOpen = false"
      @relayout="relayoutAll" @open-doc="openSavedDoc"
      @save-folder="saveFolder" @delete-folder="removeFolder"
      @move-folder="moveFolderItem" @move-doc="moveMap" @move-docs="moveMaps"
      @rename-doc="onRenameDoc" @delete-doc="removeMap" @delete-docs="removeMaps"
      @duplicate-docs="duplicateMaps" @duplicate-folder="duplicateFolder"
      @lock-folder="lockFolder"
      @install-pwa="installPwa" @dismiss-ios-tip="dismissIosTip"
    />

    <AppStage
      ref="stageRef" :doc="doc" :layout="layout" :card-view="cardView" :mono="theme === 'mono'"
      :selection="selection" :panel="panel" :label-move-edge="labelMoveEdge" :notice="notice"
      :panel-open="panelOpen" :inspector-people="inspectorPeople"
      :inspector-relation="inspectorRelation" :inspector-at="inspectorAt" :inspector-waypoint="inspectorWaypoint"
      :photo-error="photoError" :pending-delete="pendingDelete"
      :present-open="present.open.value || present.panelOpen.value" :present-session="present.session"
      :library-empty="docs.length === 0"
      :can-undo="canUndo" :can-redo="canRedo" :undo-title="undoTitle" :redo-title="redoTitle"
      @panel-action="onPanelAction" @spot-menu="onSpotMenu" @move="onMove" @move-many="onMoveMany"
      @expand-team="expandTeam" @pick="onCanvasPick" @inspect="onCanvasInspect" @marquee="onMarquee"
      @context="onContext" @link="(from, to) => addLink(from, to, 'influence')" @route="onRoute"
      @label-move="finishLabelMove"
      @waypoint="onWaypointPick" @waypoint-remove="onWaypointDelete"
      @do-delete="doDelete" @cancel-delete="pendingDelete = null"
      @start-new="startNew" @open-library="openLibrary" @start-sample="startSample"
      @open-import="importOpen = true" @patch="patchPerson" @patch-many="patchMany"
      @relation-patch="patchRelation"
      @waypoint-remove-in-panel="(i) => inspectorRelation && onWaypointDelete(inspectorRelation.id, i)"
      @waypoint-pick-in-panel="(i) => inspectorRelation && onWaypointPick(inspectorRelation.id, i)"
      @select-relation="(id) => setSelection({ cards: [], edges: [id], teams: [] })"
      @delete-relations="deleteRelationsOnly" @ask-delete="askDelete" @copy="copySelected"
      @unpin="unpin" @add-relation="addLink" @photo-upload="uploadPhoto" @photo-reset="resetPhoto"
      @close-inspector="closeInspector"
      @present-stop="present.stop()" @present-regenerate="present.regenerate()"
      @undo="undo" @redo="redo"
    />

    <ExportSizeDialog
      :open="exportSizeOpen"
      :active-size="imageSize.activeSize.value"
      :is-custom="imageSize.isCustom.value"
      :transparent="imageSize.transparent.value"
      @close="exportSizeOpen = false"
      @set-width="setExportSizeWidth"
      @set-height="setExportSizeHeight"
      @set-transparent="setExportSizeTransparent"
      @reset="resetExportSize"
    />

    <TooltipHost />

    <AppDialogs
      :team-dialog="teamDialog" :team-delete="teamDelete"
      :pending-groups="pendingGroups" :doc="doc" :import-open="importOpen" :import-text="importText"
      :issues="issues" :source-text="sourceText" :source-open="sourceOpen" :strip-builder-open="stripBuilderOpen" :map-props-open="mapPropsOpen" :excel-open="excelOpen" :photos-open="photosOpen"
      :photo-match-open="photoMatchOpen" :photo-index="photoIndex"
      :mmd-dialog-open="mmdDialogOpen" :mmd-profile="mmdProfile"
      @group-file="onGroupFile"
      @set-group-file="setGroupFile" @save-team="saveTeam" @close-team="teamDialog = null"
      @confirm-groups="insertGroups" @close-groups="pendingGroups = null" @delete-group="deleteGroup"
      @clear-team-delete="teamDelete = null" @update:import-text="onImportText" @close-import="importOpen = false"
      @submit-import="loadSource(importText)" @strip-update="onStripUpdate"
      @close-strip-builder="stripBuilderOpen = false"
      @map-props="onMapProps" @map-props-export="onMapPropsExport" @close-map-props="mapPropsOpen = false"
      @close-source="sourceOpen = false"
      @close-excel="excelOpen = false" @excel-apply="onExcelApply"
      @close-photos="photosOpen = false" @photos-indexed="onPhotosIndexed"
      @close-photo-match="photoMatchOpen = false" @back-photo-match="backPhotoMatch"
      @photo-match-apply="onPhotoMatchApply"
      @close-mmd="mmdDialogOpen = false" @update:mmd-profile="mmdProfile = $event" @save-mmd="saveMmd"
    />
  </main>
</template>
