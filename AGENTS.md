# PowerMapper — инструкции для агентов

PowerMap Studio: веб-приложение для редактируемых карт влияния (stakeholder power map) на
синтаксисе Mermaid-расширения `powermap`. Отдельный репозиторий (форк кода code2graph):
карточки и связи двигаются мышью, документ хранится в JSON, данные приходят из Excel и папки
фото, поверх карты играет презентация.

Этот файл — точка входа для Codex, Cursor, Claude Code и других агентов.
Дальше: `docs/context.md` (устройство, стек, границы, решения), `docs/summary.md` (состояние
и открытые вопросы), `docs/backlog.md` (беклог, `BL-<id>`), `docs/plan.md` (этапы M0–M6 + R),
`docs/guide.md` (пользовательское руководство, BL-124), `docs/refactor.md` (рефакторинг UI).

## Команды

```bash
npm ci                       # зависимости, Node 20+
npm run dev                  # Vite dev-сервер
npm run typecheck            # vue-tsc --noEmit, 0 ошибок — обязательное условие
npm run lint                 # ESLint flat (vue + TS, без any / v-html)
npm test                     # vitest run, все тесты зелёные
npm run test:e2e             # Playwright smoke (нужен chromium)
npm test -- src/core/layout  # один каталог
npm run build                # vue-tsc -b && vite build
```

Перед ответом «готово»: `npm run typecheck && npm test` (и `npm run lint`, если трогали
правила/CI). `npm run build` — если правил сборку, стили или публичные ассеты.

## Структура

- `src/core/` — чистая логика без DOM и Vue: `model/` (zod-схема, миграции), `layout/`
  (дерево, ранги, команды, `link.ts` / `ortho.ts` — трассы связей), `render/` (SVG, comms),
  `edit/` (ops, panel, gestures), `selection.ts`, `theme.ts`, `history.ts` (undo/redo).
- `src/components/` — Vue 3 SFC: `canvas/`, `shell/`, `inspector/`, панели, модалки.
- `src/composables/` — сессия документа, chrome, выделение, контекстные действия, пан/зум.
- `src/vendor/code2graph/` — форк, **не править** (см. «Границы»).
- `tests/`, `e2e/` — unit (vitest) и smoke (Playwright).
- `scripts/`, `docs/previews/` — генерация SVG-превью.

## Правила кода

- Vue 3.5, `<script setup lang="ts">`, TS strict: `any` не добавлять, `unknown` + разбор.
- Логика — в `core/`, компонент только рисует и пробрасывает события; геометрию в SFC не писать.
- Стили — CSS-переменные `--pm-*` из `src/styles/`; цвета не хардкодить, три темы
  (светлая / тёмная / mono) должны работать без правок компонента.
- Новая логика — с тестом рядом (`*.test.ts`). Меняешь раскладку — обнови `tests/golden/*`
  и объясни дифф.
- Тексты интерфейса и комментарии — по-русски, коротко, без воды.

## Границы

- `src/vendor/code2graph/` не менять: правки уходят апстримом (BL-126 — синтаксис `x/y/pin`
  в форке, BL-127 — общий пакет геометрии). Нужен фикс — пункт в `docs/backlog.md`.
- Соседний code2graph не трогать без отдельного решения.
- Личные данные и фото в репозиторий не коммитить; секретов в проекте нет.
- Лицензия — Prosperity Public License 3.0.0 (как в code2graph), менять только по решению.

## Git

- Одна тема — одна ветка `sess/YYYYMMDD-<тема>` (worktree `/root/work/powermapper-<тема>`).
- Коммит по путям (`git add <файлы>`); `git add -A` не использовать — в дереве бывают чужие
  правки. Мерж в `main` — после зелёных проверок.
- `main` деплоится на GitHub Pages (`.github/workflows/deploy-pages.yml`),
  домен `powermap.code2graph.ru`.

## Беклог

`docs/backlog.md`: три секции — `Сделано`, `В работе`, `Предстоит`; пункт — чекбокс,
в конце строки `— BL-<id>`; префикс этапа (`M0`…`M6`, `R`, `v1.1`), пометки `(идея)`,
`(отложено)`. Закрыл работу — переноси строку в «Сделано» и ставь `[x]`.
Рефакторинг UI — отдельный план `docs/refactor.md`, задачи BL-169…174.
