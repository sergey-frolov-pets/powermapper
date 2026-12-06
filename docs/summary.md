<!-- Канон: docs/summary.md в этом репозитории. Зеркала: карточка проекта
     workspace/projects/powermapper/SUMMARY.md и вкладка «Беклог» в Gena.
     После правки: python3 scripts/project_pull_repo.py powermapper -->

# Саммари: powermapper (хендофф)

_Короткая сводка «где мы сейчас» для агента, который открыл репозиторий. Обновлять при
смене этапа или после крупной сессии; факты, устройство и решения — в `CONTEXT.md`._

## Состояние

- Ветка M5: **BL-144/115** (`.mmd` профили + `.powermap.json`). M4 влит.
- Этапы: M0–M4, R1–R6, PWA; M5 файлы — в работе.
- Проверки: `vue-tsc` 0, lint 0, ~397 тестов.

## Что сделано 05–06.12

1. M0–M2, R1–R6, PWA, M3 Excel/фото.
2. **M4 целиком** (BL-109…113): презентация.
3. **M5 старт:** сохранение `.mmd` с профилем, открытие/сохранение JSON.

## Открытые вопросы (по приоритету)

1. M5: снапшоты/zip (BL-114), PNG 2x (BL-116), контракт `.mmd` (BL-146), a11y (BL-121).
2. HTTPS на `powermap.code2graph.ru` (BL-176).
3. i18n UI (BL-179).

## Где что лежит

- Инструкции: `AGENTS.md`.
- Устройство: `docs/context.md`. Беклог: `docs/backlog.md`. План M0–M6: `docs/plan.md`.
- Файлы: `src/core/files/`, `useFileIo`, `SaveMmdDialog.vue`.
- Презентация: `src/core/present/`.
