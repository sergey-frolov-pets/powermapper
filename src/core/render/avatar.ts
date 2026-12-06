/**
 * Аватар карточки: снимок, силуэт по полу или пустой блок.
 *
 * Пути силуэтов — Material Design Icons (Pictogrammers), Apache-2.0, обрезаны
 * по грудь; те же, что в движке code2graph (`ext/engines/avatar.ts`).
 * Ссылка на фото проверяется тем же `sanitizePhotoHref`, чтобы в SVG не попал
 * `javascript:` и прочий мусор.
 */
import { sanitizePhotoHref } from "@/vendor/code2graph/engines/avatar";
import type { Person, PowerMapDoc } from "@/core/model/doc";
import { escapeXml } from "./escape";

export const AVATAR_FILL = "#f6f8fa";
export const AVATAR_STROKE = "#d0d7de";
export const SILHOUETTE_FILL = "#6e7781";

const SILHOUETTE_VIEW = 24;

const SILHOUETTES: Record<"m" | "f" | "?", string> = {
  m: "M12 3C14.21 3 16 4.79 16 7S14.21 11 12 11 8 9.21 8 7 9.79 3 12 3M16 13.54C16 14.6 15.72 17.07 13.81 19.83L13 15L13.94 13.12C13.32 13.05 12.67 13 12 13S10.68 13.05 10.06 13.12L11 15L10.19 19.83C8.28 17.07 8 14.6 8 13.54C5.61 14.24 4 15.5 4 17V21H20V17C20 15.5 18.4 14.24 16 13.54Z",
  f: "M11.94 3C9.75 3.03 8 4.81 8 7C7.94 8.64 7.81 10.47 7.03 11.59C9.71 13.22 12 13 12 13C12 13 14.29 13.22 16.97 11.59C16.12 10.22 15.94 8.54 16 7C16 4.79 14.21 3 12 3H11.94M8.86 13.32C6 13.93 4 15.35 4 17V21H12L9 17H6.5M12 21L13.78 13.81C13.78 13.81 13 14 12 14C11 14 10.22 13.81 10.22 13.81M12 21H20V17C20 15.35 18 13.93 15.14 13.32L17.5 17H15Z",
  "?": "M13 8a4 4 0 0 1-4 4a4 4 0 0 1-4-4a4 4 0 0 1 4-4a4 4 0 0 1 4 4m4 10v2H1v-2c0-2.21 3.58-4 8-4s8 1.79 8 4m3.5-3.5V16H19v-1.5zm-2-5H17V9a3 3 0 0 1 3-3a3 3 0 0 1 3 3c0 .97-.5 1.88-1.29 2.41l-.3.19c-.57.4-.91 1.01-.91 1.7v.2H19v-.2c0-1.19.6-2.3 1.59-2.95l.29-.19c.39-.26.62-.69.62-1.16A1.5 1.5 0 0 0 20 7.5A1.5 1.5 0 0 0 18.5 9z",
};

export type Gender = "m" | "f" | "?";

export function genderOf(person: Person): Gender {
  return person.gender === "m" || person.gender === "f" ? person.gender : "?";
}

export function silhouettePath(gender: Gender): string {
  return SILHOUETTES[gender];
}

/**
 * Ссылка на фото карточки: сначала `photoUrl` из текста, потом уменьшенный
 * снимок из `doc.assets` (загруженный файл). Небезопасная ссылка — null.
 */
export function photoHref(doc: PowerMapDoc, person: Person): string | null {
  if (person.photoUrl) {
    const safe = sanitizePhotoHref(person.photoUrl);
    if (safe) return safe;
  }
  if (person.photo) {
    const asset = doc.assets[person.photo.assetId];
    if (asset?.dataUrl) return sanitizePhotoHref(asset.dataUrl);
  }
  return null;
}

/** Идентификатор обрезки уникален на карточку: без этого фото ломает соседние. */
export function clipIdFor(id: string): string {
  return `pm-av-${id.replace(/[^\w-]/g, "_")}`;
}

function n(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

/** Блок аватара в SVG-строке: рамка, снимок с обрезкой или силуэт. */
export function renderAvatarSvg(
  x: number,
  y: number,
  size: number,
  person: Person,
  photo: string | null,
): string {
  const clip = clipIdFor(person.id);
  const frame = `<rect x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}" rx="4" fill="${AVATAR_FILL}" stroke="${AVATAR_STROKE}" stroke-width="1"/>`;
  if (photo) {
    const href = escapeXml(photo);
    return [
      `<defs><clipPath id="${escapeXml(clip)}"><rect x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}" rx="4"/></clipPath></defs>`,
      frame,
      `<image href="${href}" xlink:href="${href}" x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${escapeXml(clip)})"/>`,
    ].join("");
  }
  const pad = size * 0.14;
  const scale = (size - pad * 2) / SILHOUETTE_VIEW;
  return [
    frame,
    `<g data-avatar="${genderOf(person)}" transform="translate(${n(x + pad)} ${n(y + pad)}) scale(${n(scale)})">`,
    `<path d="${silhouettePath(genderOf(person))}" fill="${SILHOUETTE_FILL}"/>`,
    "</g>",
  ].join("");
}
