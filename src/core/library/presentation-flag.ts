import type { PowerMapDoc } from "@/core/model/doc";
import { sanitizePresentationDocument } from "@/core/present/model";

/** В списке библиотеки: есть ли у карты хотя бы один трек презентации. */
export function docHasPresentationTracks(doc: PowerMapDoc): boolean {
  const presentation = sanitizePresentationDocument(doc.presentation);
  return Boolean(presentation && presentation.tracks.length > 0);
}
