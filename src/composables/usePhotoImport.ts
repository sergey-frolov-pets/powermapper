/**
 * Индекс фото + сопоставление и запись в документ (BL-105/106).
 */
import { ref, type Ref } from "vue";
import { updatePerson } from "@/core/edit/ops";
import type { PowerMapDoc } from "@/core/model/doc";
import type { PhotoIndex } from "@/core/photo/index-files";
import { entryByPath, type PhotoMatchPlan } from "@/core/photo/match";
import { processPhoto } from "@/core/photo/process";
import { putAsset } from "@/data/idb/store";

function newAssetId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `ph-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function usePhotoImport(opts: {
  doc: Ref<PowerMapDoc | null>;
  applyDoc: (doc: PowerMapDoc, label: string) => void;
  say: (msg: string) => void;
}) {
  const photosOpen = ref(false);
  const photoMatchOpen = ref(false);
  const photoIndex = ref<PhotoIndex | null>(null);
  const photoError = ref<string | null>(null);

  function openPhotos(closeOthers?: () => void): void {
    closeOthers?.();
    photosOpen.value = true;
    photoMatchOpen.value = false;
  }

  function onPhotosIndexed(index: PhotoIndex): void {
    photoIndex.value = index;
    photosOpen.value = false;
    if (!opts.doc.value?.people.length) {
      opts.say(`Индекс фото: ${index.entries.length}. Сначала откройте карту с карточками.`);
      return;
    }
    photoMatchOpen.value = true;
  }

  function backPhotoMatch(): void {
    photoMatchOpen.value = false;
    photosOpen.value = true;
  }

  async function onPhotoMatchApply(plan: PhotoMatchPlan): Promise<void> {
    if (!opts.doc.value || !photoIndex.value) return;
    const index = photoIndex.value;
    let next = opts.doc.value;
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
    opts.applyDoc(next, "фото из папки/ZIP");
    photoMatchOpen.value = false;
    photoError.value = fail ? `Не удалось обработать ${fail} файл(ов)` : null;
    opts.say(`Фото: применено ${ok}${fail ? `, ошибок ${fail}` : ""}`);
  }

  return {
    photosOpen,
    photoMatchOpen,
    photoIndex,
    photoError,
    openPhotos,
    onPhotosIndexed,
    backPhotoMatch,
    onPhotoMatchApply,
    newAssetId,
  };
}
