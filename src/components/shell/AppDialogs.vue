<script setup lang="ts">
import { ref } from "vue";
import { downloadTextFile } from "@/core/files";
import SidebarIconButton from "@/components/shell/SidebarIconButton.vue";
import { useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";
import TeamDialog from "@/components/TeamDialog.vue";
import GroupImportDialog from "@/components/GroupImportDialog.vue";
import ImportDialog from "@/components/ImportDialog.vue";
import StripBuilder from "@/components/StripBuilder.vue";
import ExcelImportDialog from "@/components/ExcelImportDialog.vue";
import PhotoIndexDialog from "@/components/PhotoIndexDialog.vue";
import PhotoMatchDialog from "@/components/PhotoMatchDialog.vue";
import SaveMmdDialog from "@/components/SaveMmdDialog.vue";
import MapPropertiesDialog from "@/components/MapPropertiesDialog.vue";
import type { MapProps } from "@/core/model/mapProps";
import type { ImportGroupOption } from "@/core/edit/panel";
import type { PowerMapDoc, Relation } from "@/core/model/doc";
import type { ExtParseError } from "@/core/import-issues";
import type { ImportDiff, ImportIssue } from "@/core/import";
import type { PhotoIndex } from "@/core/photo/index-files";
import type { PhotoMatchPlan } from "@/core/photo/match";
import type { MmdProfile } from "@/core/files";

const sourceCopied = ref(false);
const { locale } = useAppLocale();
function tip(key: string): string {
  return tt(key, locale.value);
}

async function copySource(text: string | undefined): Promise<void> {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return;
  }
  sourceCopied.value = true;
  window.setTimeout(() => {
    sourceCopied.value = false;
  }, 1500);
}

defineProps<{
  teamDialog: { mode: "create" | "edit"; teamId?: string; parent?: string } | null;
  teamDelete: string | null;
  pendingGroups: { fileName: string; parsed: PowerMapDoc; options: ImportGroupOption[] } | null;
  doc: PowerMapDoc | null;
  importOpen: boolean;
  importText: string;
  issues: ExtParseError[];
  sourceText: string;
  sourceOpen: boolean;
  stripBuilderOpen: boolean;
  mapPropsOpen: boolean;
  excelOpen: boolean;
  photosOpen: boolean;
  photoMatchOpen: boolean;
  photoIndex: PhotoIndex | null;
  mmdDialogOpen?: boolean;
  mmdProfile?: MmdProfile;
}>();

const emit = defineEmits<{
  groupFile: [e: Event];
  saveTeam: [value: { label: string; parent?: string; levels?: number }];
  closeTeam: [];
  confirmGroups: [ids: string[]];
  closeGroups: [];
  deleteGroup: [mode: "keep" | "people"];
  clearTeamDelete: [];
  "update:importText": [value: string];
  closeImport: [];
  submitImport: [];
  setGroupFile: [el: HTMLInputElement | null];
  stripUpdate: [strip: PowerMapDoc["strip"]];
  closeStripBuilder: [];
  mapProps: [props: MapProps, relations?: Relation[]];
  mapPropsExport: [];
  closeMapProps: [];
  closeSource: [];
  closeExcel: [];
  excelApply: [payload: { doc: PowerMapDoc; issues: ImportIssue[]; diff: ImportDiff }];
  closePhotos: [];
  photosIndexed: [index: PhotoIndex];
  closePhotoMatch: [];
  backPhotoMatch: [];
  photoMatchApply: [plan: PhotoMatchPlan];
  closeMmd: [];
  "update:mmdProfile": [profile: MmdProfile];
  saveMmd: [profile: MmdProfile];
}>();
</script>

<template>
  <input
    :ref="(el) => emit('setGroupFile', el as HTMLInputElement | null)"
    type="file"
    accept=".mmd,.mermaid,.txt,.md"
    class="visually-hidden"
    @change="emit('groupFile', $event)"
  />

  <TeamDialog
    :open="Boolean(teamDialog)"
    :doc="doc"
    :mode="teamDialog?.mode ?? 'create'"
    :team-id="teamDialog?.teamId"
    @save="emit('saveTeam', $event)"
    @close="emit('closeTeam')"
  />

  <GroupImportDialog
    :open="Boolean(pendingGroups)"
    :file-name="pendingGroups?.fileName ?? ''"
    :groups="pendingGroups?.options ?? []"
    @confirm="emit('confirmGroups', $event)"
    @close="emit('closeGroups')"
  />

  <div v-if="teamDelete" class="overlay" @pointerdown.self="emit('clearTeamDelete')">
    <div class="dialog">
      <h2>Удалить группу</h2>
      <p class="dialog-note">Карточки внутри: {{ doc?.people.filter((p) => p.team === teamDelete).length ?? 0 }}.</p>
      <div class="dialog-actions">
        <button type="button" class="primary" @click="emit('deleteGroup', 'keep')">Распустить, люди остаются</button>
        <button type="button" class="danger" @click="emit('deleteGroup', 'people')">Удалить с людьми</button>
        <button type="button" @click="emit('clearTeamDelete')">Отмена</button>
      </div>
    </div>
  </div>

  <ImportDialog
    :open="importOpen"
    :text="importText"
    :issues="issues"
    @update:text="emit('update:importText', $event)"
    @close="emit('closeImport')"
    @submit="emit('submitImport')"
  />

  <StripBuilder
    v-if="doc"
    :open="stripBuilderOpen"
    :doc="doc"
    @update="emit('stripUpdate', $event)"
    @close="emit('closeStripBuilder')"
  />

  <MapPropertiesDialog
    v-if="doc"
    :open="mapPropsOpen"
    :doc="doc"
    @apply="(props, relations) => emit('mapProps', props, relations)"
    @strip="emit('stripUpdate', $event)"
    @export="emit('mapPropsExport')"
    @close="emit('closeMapProps')"
  />

  <ExcelImportDialog
    :open="excelOpen"
    :current-doc="doc"
    @close="emit('closeExcel')"
    @apply="emit('excelApply', $event)"
  />

  <PhotoIndexDialog
    :open="photosOpen"
    @close="emit('closePhotos')"
    @indexed="emit('photosIndexed', $event)"
  />

  <PhotoMatchDialog
    :open="photoMatchOpen"
    :index="photoIndex"
    :people="doc?.people ?? []"
    @close="emit('closePhotoMatch')"
    @back="emit('backPhotoMatch')"
    @apply="emit('photoMatchApply', $event)"
  />

  <SaveMmdDialog
    :open="Boolean(mmdDialogOpen)"
    :doc="doc"
    :profile="mmdProfile ?? 'code2graph'"
    @close="emit('closeMmd')"
    @update:profile="emit('update:mmdProfile', $event)"
    @save="emit('saveMmd', $event)"
  />

  <div
    v-if="doc && sourceOpen"
    class="source-modal"
    role="dialog"
    aria-modal="true"
    aria-labelledby="mermaid-source-title"
    @pointerdown.self="emit('closeSource')"
  >
    <div class="source-dialog">
      <header class="source-head">
        <h2 id="mermaid-source-title">Mermaid-представление</h2>
        <div class="source-actions">
          <SidebarIconButton
            :name="sourceCopied ? 'check' : 'clipboard-copy'"
            :label="tip(sourceCopied ? 'source.copied' : 'source.copy')"
            @click="copySource(sourceText)"
          />
          <SidebarIconButton
            name="file-text"
            :label="tip('source.download')"
            @click="downloadTextFile(sourceText, 'powermap.mmd', 'text/plain')"
          />
          <button type="button" class="source-close" aria-label="Закрыть" @click="emit('closeSource')">×</button>
        </div>
      </header>
      <pre>{{ sourceText }}</pre>
    </div>
  </div>
</template>
