import { ref, type Ref } from "vue";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  exportMmd,
  mmdPositionWarning,
  needsSceneCoordinates,
  openTextFile,
  parsePowermapJson,
  safeFileBase,
  saveTextFile,
  serializePowermapJson,
  type MmdProfile,
} from "@/core/files";

/**
 * Открытие/сохранение `.mmd` и `.powermap.json` (BL-144, BL-115).
 */
export function useFileIo(deps: {
  doc: Ref<PowerMapDoc | null>;
  replaceDoc: (doc: PowerMapDoc) => void;
  clearSelection: () => void;
  say: (msg: string) => void;
  /** Текст с координатами карточек с холста. Нужен профилю powermap+coords. */
  sceneMermaid?: () => string;
}) {
  const mmdDialogOpen = ref(false);
  const mmdProfile = ref<MmdProfile>("code2graph");

  function openMmdDialog(): void {
    if (!deps.doc.value) {
      deps.say("Сначала откройте карту");
      return;
    }
    mmdProfile.value = needsSceneCoordinates(deps.doc.value) ? "powermap+coords" : "code2graph";
    mmdDialogOpen.value = true;
  }

  async function saveMmd(profile: MmdProfile = mmdProfile.value): Promise<void> {
    const doc = deps.doc.value;
    if (!doc) return;
    const warning = mmdPositionWarning(doc, profile);
    if (warning) deps.say(warning);
    const text =
      profile === "powermap+coords" && deps.sceneMermaid ? deps.sceneMermaid() : exportMmd(doc, profile);
    const name = `${safeFileBase(doc.meta.title, "powermap")}.mmd`;
    try {
      const mode = await saveTextFile(text, {
        suggestedName: name,
        mimeType: "text/plain",
        extensions: ["mmd", "txt"],
        description: "Mermaid powermap",
      });
      mmdDialogOpen.value = false;
      deps.say(mode === "picker" ? `Сохранено: ${name}` : `Скачано: ${name}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      deps.say(err instanceof Error ? err.message : "Не удалось сохранить .mmd");
    }
  }

  async function savePowermapJson(): Promise<void> {
    const doc = deps.doc.value;
    if (!doc) {
      deps.say("Сначала откройте карту");
      return;
    }
    const text = serializePowermapJson(doc);
    const name = `${safeFileBase(doc.meta.title, "powermap")}.powermap.json`;
    try {
      const mode = await saveTextFile(text, {
        suggestedName: name,
        mimeType: "application/json",
        extensions: ["json", "powermap.json"],
        description: "PowerMap JSON",
      });
      deps.say(mode === "picker" ? `Сохранено: ${name}` : `Скачано: ${name}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      deps.say(err instanceof Error ? err.message : "Не удалось сохранить JSON");
    }
  }

  async function openPowermapJson(): Promise<void> {
    try {
      const file = await openTextFile({
        extensions: ["json", "powermap.json"],
        description: "PowerMap JSON",
        mimeTypes: ["application/json", "text/plain"],
      });
      if (!file) return;
      const text = await file.text();
      const doc = parsePowermapJson(text);
      deps.replaceDoc(doc);
      deps.clearSelection();
      deps.say(`Открыто: ${file.name}`);
    } catch (err) {
      deps.say(err instanceof Error ? err.message : "Не удалось открыть JSON");
    }
  }

  return {
    mmdDialogOpen,
    mmdProfile,
    openMmdDialog,
    saveMmd,
    savePowermapJson,
    openPowermapJson,
  };
}
