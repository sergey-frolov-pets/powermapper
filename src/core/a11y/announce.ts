/**
 * Тексты для скринридеров и aria-live (BL-121).
 */
import type { PowerMapDoc } from "@/core/model/doc";
import { describeSelection, isSelectionEmpty, type Selection } from "@/core/selection";

/** Краткое имя карточки для объявления. */
export function personAnnounceName(doc: PowerMapDoc, id: string): string {
  const person = doc.people.find((p) => p.id === id);
  if (!person) return id;
  return person.title ? `${person.name}, ${person.title}` : person.name;
}

/** Подпись команды. */
export function teamAnnounceName(doc: PowerMapDoc, id: string): string {
  const team = doc.teams.find((t) => t.id === id);
  return team?.label || team?.id || id;
}

/**
 * Развёрнутое описание выделения: «Выбрано: Иван Петров; 1 связь».
 * Пустое — «Ничего не выбрано».
 */
export function announceSelection(doc: PowerMapDoc | null, selection: Selection): string {
  if (!doc || isSelectionEmpty(selection)) return "Ничего не выбрано";
  const parts: string[] = [];
  if (selection.cards.length === 1) {
    parts.push(personAnnounceName(doc, selection.cards[0]!));
  } else if (selection.cards.length > 1) {
    const names = selection.cards.slice(0, 3).map((id) => personAnnounceName(doc, id));
    const more = selection.cards.length - names.length;
    parts.push(more > 0 ? `${names.join(", ")} и ещё ${more}` : names.join(", "));
  }
  if (selection.teams.length === 1) {
    parts.push(`команда ${teamAnnounceName(doc, selection.teams[0]!)}`);
  } else if (selection.teams.length > 1) {
    parts.push(`${selection.teams.length} команд`);
  }
  if (selection.edges.length) {
    parts.push(describeSelection({ cards: [], edges: selection.edges, teams: [] }));
  }
  return parts.length ? `Выбрано: ${parts.join("; ")}` : describeSelection(selection);
}

/** aria-label холста. */
export function canvasAriaLabel(doc: PowerMapDoc | null): string {
  if (!doc) return "Холст карты влияния";
  const title = doc.meta.title || "Карта";
  return `Холст: ${title}. ${doc.people.length} чел., ${doc.relations.length} связей. Стрелки сдвигают выбранные карточки.`;
}
