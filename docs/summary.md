<!-- Канон: docs/summary.md в этом репозитории. Зеркала: карточка проекта
     workspace/projects/powermapper/SUMMARY.md и вкладка «Беклог» в Gena.
     После правки: python3 scripts/project_pull_repo.py powermapper -->

# Саммари: powermapper (хендофф)

_Короткая сводка «где мы сейчас» для агента, который открыл репозиторий. Обновлять при
смене этапа или после крупной сессии; факты, устройство и решения — в `CONTEXT.md`._

## Состояние

- Ветка M3 поверх `main`: BL-102 (чтение Excel/CSV + превью); дальше маппинг.
- Этапы: M0–M2, R1–R6, PWA; продукт — **M3 Excel/фото**.
- Проверки: `vue-tsc` 0, lint 0.

## Что сделано 05–06.12

1. Связи, coords/pin, мобильный UX, карточка code2graph-вида, Pages.
2. Рефакторинг R1–R6 + PWA install (BL-123/178).
3. **M3 старт:** `src/core/import` (csv/range/spreadsheet), диалог Excel, фикстуры
   `people-template.{csv,xlsx}` — BL-102.

## Открытые вопросы (по приоритету)

1. BL-103: маппинг колонок шаблона → карточки + отчёт ошибок.
2. HTTPS на `powermap.code2graph.ru` (BL-176).
3. BL-144: `showSaveFilePicker` и профиль `.mmd`; i18n UI (BL-179).

## Где что лежит

- Инструкции: `AGENTS.md`.
- Устройство: `docs/context.md`. Беклог: `docs/backlog.md`. План M0–M6: `docs/plan.md`.
- Рефакторинг: `docs/refactor.md`.
- Превью: `docs/previews/*.svg`.
