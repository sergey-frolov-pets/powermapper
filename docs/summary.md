<!-- Канон: docs/summary.md в этом репозитории. Зеркала: карточка проекта
     workspace/projects/powermapper/SUMMARY.md и вкладка «Беклог» в Gena.
     После правки: python3 scripts/project_pull_repo.py powermapper -->

# Саммари: powermapper (хендофф)

_Короткая сводка «где мы сейчас» для агента, который открыл репозиторий. Обновлять при
смене этапа или после крупной сессии; факты, устройство и решения — в `CONTEXT.md`._

## Состояние

- Ветка M4: **эпик закрыт** (BL-109…113). Дальше M5 файлы/a11y.
- Этапы: M0–M2, R1–R6, PWA, M3 Excel/фото, **M4 презентация**.
- Проверки: `vue-tsc` 0, lint 0, ~393 теста.

## Что сделано 05–06.12

1. Связи, coords/pin, мобильный UX, карточка code2graph-вида, Pages.
2. Рефакторинг R1–R6 + PWA install (BL-123/178).
3. **M3 целиком:** Excel + фото + worker/CSP/sanitize (BL-102…107, 134).
4. **M4 целиком:** движок, авто-сцены, плеер, редактор, GIF/HTML.

## Открытые вопросы (по приоритету)

1. M5: файлы/экспорт/a11y (BL-114…, BL-144).
2. HTTPS на `powermap.code2graph.ru` (BL-176).
3. i18n UI (BL-179).

## Где что лежит

- Инструкции: `AGENTS.md`.
- Устройство: `docs/context.md`. Беклог: `docs/backlog.md`. План M0–M6: `docs/plan.md`.
- Рефакторинг: `docs/refactor.md`.
- Презентация: `src/core/present/`, `usePresentationMode`, `PresentationBar.vue`.
- Превью: `docs/previews/*.svg`.
