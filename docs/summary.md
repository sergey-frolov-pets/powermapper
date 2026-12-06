<!-- Канон: docs/summary.md в этом репозитории. Зеркала: карточка проекта
     workspace/projects/powermapper/SUMMARY.md и вкладка «Беклог» в Gena.
     После правки: python3 scripts/project_pull_repo.py powermapper -->

# Саммари: powermapper (хендофф)

_Короткая сводка «где мы сейчас» для агента, который открыл репозиторий. Обновлять при
смене этапа или после крупной сессии; факты, устройство и решения — в `CONTEXT.md`._

## Состояние

- Ветка M6: **BL-124** (руководство). M5 закрыт в #18.
- Этапы: M0–M5, R1–R6, PWA, docs; остаётся HTTPS (BL-176) и i18n (BL-179).
- Проверки: `vue-tsc` 0, lint 0, vitest зелёный.

## Что сделано 05–06.12

1. M0–M2, R1–R6, PWA, M3 Excel/фото.
2. **M4** и **M5** целиком.
3. **M6 docs:** `docs/guide.md` + сценарии в README (BL-124).

## Открытые вопросы (по приоритету)

1. M6: HTTPS на кастомном домене — вручную в Pages (BL-176; сейчас SAN = `*.github.io`).
2. i18n UI (BL-179).

## Где что лежит

- Инструкции: `AGENTS.md`. Руководство: `docs/guide.md`.
- Устройство: `docs/context.md`. Беклог: `docs/backlog.md`. План: `docs/plan.md`.
- Файлы: `src/core/files/`. Презентация: `src/core/present/`.
