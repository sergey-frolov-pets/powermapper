import type { PowerMapDoc } from "@/core/model/doc";
import { exportMermaid } from "@/core/parse/mermaid-export";

/** Профили записи `.mmd` (BL-144). */
export type MmdProfile = "code2graph" | "powermap+coords";

export const MMD_PROFILES: readonly MmdProfile[] = ["code2graph", "powermap+coords"] as const;

export const MMD_PROFILE_LABELS: Record<MmdProfile, string> = {
  code2graph: "code2graph (без координат)",
  "powermap+coords": "powermap+coords (с x/y/pin)",
};

export function hasManualPositions(doc: PowerMapDoc): boolean {
  return Object.keys(doc.positions).length > 0;
}

/**
 * Текст без координат не повторит картинку: карточки стоят вручную
 * или у связей абсолютные якоря и подписи.
 */
export function needsSceneCoordinates(doc: PowerMapDoc): boolean {
  if (hasManualPositions(doc)) return true;
  return doc.relations.some(
    (relation) =>
      relation.line !== undefined ||
      (relation.via?.length ?? 0) > 0 ||
      relation.fromSide !== undefined ||
      relation.toSide !== undefined ||
      relation.fromAlong !== undefined ||
      relation.toAlong !== undefined ||
      relation.labelAt !== undefined,
  );
}

/** Предупреждение, если безопасный профиль отбросит позиции. */
export function mmdPositionWarning(doc: PowerMapDoc, profile: MmdProfile): string | null {
  if (profile !== "code2graph") return null;
  if (!hasManualPositions(doc)) return null;
  return "В документе есть позиции карточек — в профиле code2graph они не сохранятся.";
}

export function exportMmd(doc: PowerMapDoc, profile: MmdProfile): string {
  return exportMermaid(doc, { coordinates: profile === "powermap+coords" });
}
