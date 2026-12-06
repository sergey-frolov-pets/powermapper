/**
 * Санитизация текстовых полей импорта (BL-134).
 * Vue не использует v-html; SVG экранирует через escapeXml — здесь чистим сырой ввод.
 */

const SCRIPT_BLOCK = /<script\b[^>]*>[\s\S]*?<\/script>/gi;
const SCRIPT_TAG = /<\/?script\b[^>]*>/gi;
const ON_ATTR = /\bon[a-z]+\s*=\s*(['"]).*?\1/gi;

export const SANITIZE_MAX_DEFAULT = 4000;
export const SANITIZE_MAX_NAME = 200;
export const SANITIZE_MAX_ID = 64;

function stripControls(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13) {
      out += text[i];
      continue;
    }
    if (code < 32 || code === 127) continue;
    out += text[i];
  }
  return out;
}

/** Плоский текст без управляющих символов и явного HTML-script. */
export function sanitizePlainText(raw: string, max = SANITIZE_MAX_DEFAULT): string {
  return stripControls(String(raw ?? ""))
    .replace(SCRIPT_BLOCK, "")
    .replace(SCRIPT_TAG, "")
    .replace(ON_ATTR, "")
    .replace(/\uFEFF/g, "")
    .trimEnd()
    .slice(0, Math.max(0, max));
}

export function sanitizeId(raw: string): string {
  const cleaned = sanitizePlainText(raw, SANITIZE_MAX_ID).trim();
  return cleaned.replace(/[^\w.-]/g, "").slice(0, SANITIZE_MAX_ID);
}

export function sanitizeName(raw: string): string {
  return sanitizePlainText(raw, SANITIZE_MAX_NAME).trim();
}
