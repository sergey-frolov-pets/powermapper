/** File System Access API + fallback скачивания / input[type=file] (BL-144, BL-115). */

export interface SaveTextOptions {
  suggestedName: string;
  /** MIME для picker и Blob. */
  mimeType: string;
  /** Расширения без точки, напр. ["mmd", "txt"]. */
  extensions: string[];
  description: string;
}

export interface OpenTextOptions {
  extensions: string[];
  description: string;
  mimeTypes?: string[];
  multiple?: boolean;
}

type SavePickerWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandle>;
};

type OpenPickerWindow = Window & {
  showOpenFilePicker?: (options: {
    multiple?: boolean;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandle[]>;
};

function acceptMap(mimeType: string, extensions: string[]): Record<string, string[]> {
  return { [mimeType]: extensions.map((ext) => (ext.startsWith(".") ? ext : `.${ext}`)) };
}

/** Скачивание через `<a download>` — fallback без File System Access. */
export function downloadText(text: string, fileName: string, mimeType: string): void {
  const blob = new Blob([text], { type: `${mimeType};charset=utf-8` });
  downloadBlob(blob, fileName);
}

/** Алиас как в code2graph `downloadTextFile` — для порта презентации. */
export function downloadTextFile(text: string, fileName: string, mimeType: string): void {
  downloadText(text, fileName, mimeType);
}

/** Скачивание Blob (ZIP, PNG и т.п.). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Сохранить текст: showSaveFilePicker, иначе download.
 * @returns `"picker"` | `"download"`
 */
export async function saveTextFile(text: string, options: SaveTextOptions): Promise<"picker" | "download"> {
  const w = window as SavePickerWindow;
  if (typeof w.showSaveFilePicker === "function") {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName: options.suggestedName,
        types: [
          {
            description: options.description,
            accept: acceptMap(options.mimeType, options.extensions),
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(text);
      await writable.close();
      return "picker";
    } catch (err) {
      // Пользователь отменил — не падаем в download.
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      // Нет разрешения / неподдерживаемый контекст — fallback.
    }
  }
  downloadText(text, options.suggestedName, options.mimeType);
  return "download";
}

/** Открыть текстовый файл: showOpenFilePicker, иначе скрытый input. */
export async function openTextFile(options: OpenTextOptions): Promise<File | null> {
  const w = window as OpenPickerWindow;
  if (typeof w.showOpenFilePicker === "function") {
    try {
      const accept: Record<string, string[]> = {};
      for (const mime of options.mimeTypes ?? ["text/plain", "application/json"]) {
        accept[mime] = options.extensions.map((ext) => (ext.startsWith(".") ? ext : `.${ext}`));
      }
      const [handle] = await w.showOpenFilePicker({
        multiple: false,
        types: [{ description: options.description, accept }],
      });
      if (!handle) return null;
      return await handle.getFile();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return null;
      // fallback below
    }
  }

  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = options.extensions.map((ext) => (ext.startsWith(".") ? ext : `.${ext}`)).join(",");
    input.style.display = "none";
    const cleanup = () => {
      input.remove();
    };
    input.addEventListener("change", () => {
      const file = input.files?.[0] ?? null;
      cleanup();
      resolve(file);
    });
    input.addEventListener("cancel", () => {
      cleanup();
      resolve(null);
    });
    document.body.appendChild(input);
    input.click();
  });
}

export function safeFileBase(title: string, fallback: string): string {
  const cleaned = title.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || fallback;
}

/** Открыть произвольный файл (ZIP и др.): picker или input. */
export async function openBinaryFile(options: {
  extensions: string[];
  description: string;
  mimeTypes?: string[];
}): Promise<File | null> {
  return openTextFile({
    extensions: options.extensions,
    description: options.description,
    mimeTypes: options.mimeTypes ?? ["application/zip", "application/octet-stream"],
  });
}

/** Сохранить Blob: showSaveFilePicker, иначе download. */
export async function saveBlobFile(
  blob: Blob,
  options: { suggestedName: string; mimeType: string; extensions: string[]; description: string },
): Promise<"picker" | "download"> {
  const w = window as SavePickerWindow;
  if (typeof w.showSaveFilePicker === "function") {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName: options.suggestedName,
        types: [
          {
            description: options.description,
            accept: acceptMap(options.mimeType, options.extensions),
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return "picker";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
    }
  }
  downloadBlob(blob, options.suggestedName);
  return "download";
}
