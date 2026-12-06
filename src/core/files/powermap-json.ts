import { migrateDoc, type PowerMapDoc } from "@/core/model/doc";

/** Сериализация `.powermap.json` (BL-115). */
export function serializePowermapJson(doc: PowerMapDoc): string {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

/** Разбор файла: миграции схемы + zod. */
export function parsePowermapJson(text: string): PowerMapDoc {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    throw new Error("Файл не является JSON");
  }
  return migrateDoc(raw).doc;
}
