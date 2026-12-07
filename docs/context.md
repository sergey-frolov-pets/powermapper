<!-- Канон: docs/context.md в этом репозитории. Зеркала: карточка проекта
     workspace/projects/powermapper/CONTEXT.md и вкладка «Беклог» в Gena.
     После правки: python3 scripts/project_pull_repo.py powermapper -->

# Карточка проекта: powermapper

_Лимит 200 строк. Глобальные правила — `AGENT.md` в workspace._
_Беклог — `BACKLOG.md` (BL-82…BL-176), план — `PLAN.md`, рефакторинг — `docs/refactor.md`._
_В репозитории: `AGENTS.md` и зеркала `docs/{context,backlog,plan,summary,refactor}.md`._

## Что это

**PowerMap Studio** — отдельное веб-приложение на Vue 3 для карт влияния (stakeholder power
map) на синтаксисе Mermaid-расширения `powermap`, которое уже существует в code2graph.

Отличия от code2graph:

1. карточки и связи двигаются мышью, позиции живут в документе (в code2graph диаграмма —
   текст, позиции считает движок);
2. данные приходят из Excel и папки с фото, Mermaid-текст — формат импорта/экспорта;
3. презентация — режим приложения: движок, кадры, переходы, HTML-плеер и редактор сцен
   копируются из code2graph; своё — только генерация сцен из модели карты.

## Состояние на 06.12.2026 (вечер)

- Репозиторий `powermapper`, `main` @ `0aa78e4`, Pages живой (`powermap.code2graph.ru`,
  HTTPS ещё нет — BL-176).
- Проверки: **268 тестов / 27 файлов**, `vue-tsc` 0, build ~4,5 с. CI:
  typecheck + test + build → Pages.
- **M0–M2 закрыты** (включая IDB, миграции, тач-базу, три стиля связей, карточки code2graph).
- **Техдолг UI:** эпик рефакторинга R1–R5 закрыт (`docs/refactor.md`, BL-169…174);
  дальше UX (BL-151/161/177), PWA, M3+.
- Беклог почищен: закрыты BL-86/108/122/125/130/131/149; BL-117 слит в BL-144; этап
  упаковки выровнен на **M6** (не M7).
- Экспортёр `.mmd` уже пишет профили через `coordinates`; в UI не хватает выбора и
  `showSaveFilePicker` (BL-144).
- Источник для M4 — `code2graph` v1.2.104 (~16k строк + тесты), карта в `PLAN.md` §4.

## Открытые вопросы

1. **HTTPS** на кастомном домене (BL-176).
2. **Порядок работ:** R1 (разбор App) до или параллельно с M3 — иначе конфликты в одном файле.
3. **BL-144:** UI сохранения `.mmd` с выбором профиля.
4. **ESLint / e2e smoke** — BL-174 (долг BL-82).

## Что берём из code2graph (кратко)

| Кусок | Где |
|---|---|
| Парсер и типы powermap | `src/services/mermaid/ext/engines/powermap.ts:58–797` |
| Дерево подчинения | `src/services/mermaid/ext/engines/orgchart.ts:1489` (`layoutOrgTree`) |
| Роутинг влияний и подписи | `powermap.ts:1363–3660` |
| Легенда и таблица comms | `powermap.ts:869–1362` |
| Панорама и зум | `src/services/preview/pan-zoom-*.ts` |
| Презентация целиком: кадры, переходы, оверлеи, плеер, GIF/HTML, редактор сцен | `src/services/presentation/*` (8,7 тыс. строк с тестами) + `components/preview/Presentation*` |
| Excel/CSV (code2graph) | `src/services/*-data-link/{read-spreadsheet,parse-csv,sheet-range}.ts` → у нас `src/core/import/` |
| Модалки | `components/AppModal.vue`, `AppDialogHost.vue` |

Строковый рендер `powermap.ts:3666–4095` **не копируем** — читаем как спецификацию слоёв,
пишем Vue-компоненты.

## Стек и архитектура

Vue 3.5 + Vite 6 + TS strict (5.7), `zod`; на M3 — `read-excel-file` (есть), `pako` (ZIP фото).
Vitest (+ `src/**/*.test.ts`); Playwright smoke e2e. Без сервера: статическая SPA,
данные в IndexedDB, документ `.powermap.json`. Mermaid-рантайм не нужен. Источник истины —
JSON-документ, позиции хранятся отдельно от людей.

## Проверки

```bash
npm ci
npm run typecheck   # vue-tsc --noEmit, 0 ошибок
npm test            # vitest run, 268 тестов
npm run build       # vue-tsc -b && vite build
```

Ориентир по производительности: 200 карточек / 508 связей — полный роутинг 376 мс (было ~40 с);
60 fps в drag (cheap-рёбра), первая отрисовка ≤ 1,5 с.

Ломаные связи (elbow): эшелонный роутинг (`echelons.ts`) — H/V коридоры между карточками,
краевые секции под 90° (≥ 2×высота стрелки), минимум секций, без наложения полок.
На картах ≤80 — пакетный проход с `OccupiedSegments`; на больших — одиночный маршрут +
`separateLinkLanes`. Тип трассы один: прямая или ломаная (`curve` в схеме = ломаная).
Запасной A*/libavoid остаются в дереве, в горячем пути не используются.

## Границы

- `src/vendor/code2graph/` не менять. Разрешено 05.12: BL-145 — парсер `powermap` терпит
  `x=`/`y=`/`pin=`. Остальное — апстрим-задачи BL-126 (синтаксис в форке) и BL-127
  (общий пакет геометрии).
- Соседний code2graph не трогать без отдельного решения.
- Лицензия code2graph — Prosperity Public License 3.0.0 (некоммерческое использование
  бесплатно); коммерческий сценарий требует отдельного разговора.
- Секретов в проекте нет; фото и данные — личные, в репозиторий не коммитить.

## Этапы

M0 каркас → M1 холст → M2 редактирование → **R рефакторинг UI** → M3 Excel/фото →
M4 презентация → M5 файлы/a11y → M6 упаковка/доки.
Оценка продукта ≈40 рабочих дней + срезы R1–R5 (см. `docs/refactor.md`); M4 = порт, не с нуля.

## Репозиторий

- `https://github.com/sergey-frolov-pets/powermapper` (public), путь `/root/work/powermapper`.
- Форк code2graph: `src/vendor/code2graph/` (8 745 строк, коммит `b38975c`), манифест `SOURCE.md`.
- Лицензия: Prosperity Public License 3.0.0.
- Фикстуры: `tests/fixtures/*.powermap` (6 штук, от 2 до 60 персон), эталоны — `tests/golden/*.json`.
- Предпросмотр: `docs/previews/*.svg` через `scripts/render-svg.ts`.
- Документы для агентов: `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/powermapper.mdc`,
  `docs/context.md`, `docs/summary.md`, `docs/backlog.md`, `docs/plan.md`, `docs/refactor.md`.

## Решения

1. Отдельный репозиторий `powermapper`, не `apps/powermap` внутри code2graph.
2. Форк вместо апстрима; `x=`/`y=`/`pin=` — в своём парсере (BL-126).
3. Коммерция допустима, лицензия та же, что в code2graph.
4. Excel и фото (M3) раньше презентации (M4).
5. Презентация копируется из code2graph целиком — кадры, переходы, оверлеи, плеер,
   HTML-экспорт с правкой стикеров и редактор сцен; BL-112 входит в v1.
6. `.mmd` пишется двумя профилями; code2graph читает `x`/`y`/`pin` и применяет ручные позиции,
   рамки и стрелки пересчитываются; контрактный тест — BL-146.
7. Документы проекта живут в workspace (`projects/powermapper/`) как канон и зеркалятся в
   репозиторий `docs/` + `AGENTS.md` для Cursor/Codex/Claude Code.

## Ссылки

- План: `projects/powermapper/PLAN.md`.
- Беклог: `projects/powermapper/BACKLOG.md`.
- Реестр: `state/backlog.json`, проект `powermapper`.
