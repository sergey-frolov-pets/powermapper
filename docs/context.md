<!-- Зеркало. Канон: workspace/projects/powermapper/CONTEXT.md и вкладка «Беклог» в Gena.
     Править канон, затем: python3 scripts/project_sync_repo.py powermapper --apply -->

# Карточка проекта: powermapper

_Лимит 200 строк. Глобальные правила — `AGENT.md` в workspace._
_Беклог — `BACKLOG.md` (BL-82…BL-168), план — `PLAN.md`._
_В репозитории: `AGENTS.md` (точка входа для агентов) и зеркала `docs/{context,backlog,plan,summary}.md`._

## Что это

**PowerMap Studio** — отдельное веб-приложение на Vue 3 для карт влияния (stakeholder power
map) на синтаксисе Mermaid-расширения `powermap`, которое уже существует в code2graph.

Отличия от code2graph:

1. карточки и связи двигаются мышью, позиции живут в документе (в code2graph диаграмма —
   текст, позиции считает движок);
2. данные приходят из Excel и папки с фото, Mermaid-текст — формат импорта/экспорта;
3. презентация — режим приложения: движок, кадры, переходы, HTML-плеер и редактор сцен
   копируются из code2graph; своё — только генерация сцен из модели карты.

## Состояние на 06.12.2026, 10:15

- Репозиторий `/root/work/powermapper`, `main` @ `ece4453`, Pages живой (`powermap.code2graph.ru`,
  но HTTPS не выпущен — см. «Открытые вопросы»). **4 коммита не запушены**: `origin/main` на
  `e3cd7ea`, впереди BL-166 (панель действий карточки и группы) и BL-167 (структуры в группах).
- Проверки на `main`: **268 тестов в 27 файлах зелёные**, `vue-tsc --noEmit` — 0 ошибок,
  build 4,5 с (329 КБ JS / 109 КБ gzip, 45 КБ CSS / 8,3 КБ gzip). CI (`.github/workflows/
  deploy-pages.yml`) гоняет typecheck + test + build на push в `main` и деплоит на Pages.
- Незамерженные ветки: `sess/20261206-frame-pinch` (3 коммита), `sess/20261206-strip-builder`
  (3), `sess/20261205-card-view` (1). Смерженные и уже не нужные: `sess/20261205-lock`,
  `sess/20261205-waypoint-edit`, `sess/20261205-build-version`.
- M0 закрыт: каркас Vite/Vue/TS, модель документа на zod с миграциями, порт парсера powermap,
  IndexedDB, форк code2graph в `src/vendor/code2graph/`, лицензия, публикация на GitHub.
- M1 практически закрыт: раскладка в чистых модулях, SVG-холст с пан/зумом и перетаскиванием,
  карточки (полная и компактная, как в code2graph), рёбра трёх стилей (прямая, ломаная с
  обходом препятствий, кривая), рамки команд с подписями и разносом пересечений, легенда,
  таблица коммуникаций, 6 фикстур и golden-раскладка, три темы, hit-testing и мультивыбор.
- M2 в основном закрыт: DnD с тенью и Esc, снап с направляющими, перемещение команды целиком,
  cheap-рёбра при драге, undo/redo на 100 шагов, модалки карточки и связи, создание и удаление
  элементов, авто-раскладка с закреплёнными позициями, реестр хоткеев, ошибки импорта по месту,
  замок холста (BL-165), панель действий карточки и группы (BL-166).
- Мобильный UX: драг сразу по пальцу, тап — выделение, второй тап или «Свойства» — панель,
  long-press 480 мс — контекстное меню, панель на телефоне 70dvh с подложкой и свайпом.
- Совместимость с code2graph: парсер принимает `x=`/`y=`/`pin=`, раскладка применяет ручные
  позиции, `.mmd` пишется двумя профилями (`code2graph` и `powermap+coords`), `line=` и `via=`
  пишутся только когда заданы.
- Осталось в M1: шрифты и метрики текста в теме (влияют на golden), редизайн UI (BL-161, часть 4).
- Мусор в дереве: `tmp/main-dirty-20261205` (устаревшая правка `layout.ts` до BL-160) и патч
  `/root/tmp/powermapper-tmp-main-dirty-20261205.patch` — разобрать или удалить по решению Сергея.
- Источник кода для переиспользования — `workspace/code2graph` (v1.2.104), ≈16 тыс. строк
  без тестов + ≈6 тыс. строк тестов (карта переиспользования — `PLAN.md` §4).

## Открытые вопросы

1. **HTTPS на `powermap.code2graph.ru`** — SSL error 60, отдаётся сертификат `*.github.io`.
   Пересохранить Custom domain в Settings → Pages и включить Enforce HTTPS.
2. **BL-144 остаток**: сохранение файла через `showSaveFilePicker` и выбор профиля экспорта в UI.
3. **ESLint не настроен** — конфига в репозитории нет, хотя BL-82 его упоминает. Решить:
   добавить `eslint.config.js` (flat config) или убрать из беклога.
4. **BL-122** помечен `(отложено)`, но тач-UX и мобильная обвязка смержены (`b163275`) — уточнить,
   что осталось от пункта, или закрыть.
5. `main` впереди `origin/main` на 4 коммита — запушить.

## Что берём из code2graph (кратко)

| Кусок | Где |
|---|---|
| Парсер и типы powermap | `src/services/mermaid/ext/engines/powermap.ts:58–797` |
| Дерево подчинения | `src/services/mermaid/ext/engines/orgchart.ts:1489` (`layoutOrgTree`) |
| Роутинг влияний и подписи | `powermap.ts:1363–3660` |
| Легенда и таблица comms | `powermap.ts:869–1362` |
| Панорама и зум | `src/services/preview/pan-zoom-*.ts` |
| Презентация целиком: кадры, переходы, оверлеи, плеер, GIF/HTML, редактор сцен | `src/services/presentation/*` (8,7 тыс. строк с тестами) + `components/preview/Presentation*` |
| Excel/CSV | `src/services/*-data-link/{read-spreadsheet,parse-csv,sheet-range}.ts` |
| Модалки | `components/AppModal.vue`, `AppDialogHost.vue` |

Строковый рендер `powermap.ts:3666–4095` **не копируем** — читаем как спецификацию слоёв,
пишем Vue-компоненты.

## Стек и архитектура

Vue 3.5 + Vite 6 + TS strict (5.7), `zod`; зависимости минимальны — `read-excel-file`, `pako`
добавятся в M3. Vitest; Playwright в плане (e2e пока нет). Без сервера: статическая SPA,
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

## Границы

- `src/vendor/code2graph/` не менять. Разрешено 05.12: BL-145 — парсер `powermap` терпит
  `x=`/`y=`/`pin=`. Остальное — апстрим-задачи BL-126 (синтаксис в форке) и BL-127
  (общий пакет геометрии).
- Соседний code2graph не трогать без отдельного решения.
- Лицензия code2graph — Prosperity Public License 3.0.0 (некоммерческое использование
  бесплатно); коммерческий сценарий требует отдельного разговора.
- Секретов в проекте нет; фото и данные — личные, в репозиторий не коммитить.

## Этапы

M0 каркас/данные/хранение → M1 холст и бюджет качества → M2 DnD и модалки →
M3 Excel и фото → M4 презентация → M5 сохранение/экспорт/a11y → M6 упаковка → M7 деплой/доки.
Оценка ≈40 рабочих дней (M4 = 6 дней, презентация копируется из code2graph целиком).

## Репозиторий

- `https://github.com/sergey-frolov-pets/powermapper` (public), путь `/root/work/powermapper`.
- Форк code2graph: `src/vendor/code2graph/` (8 745 строк, коммит `b38975c`), манифест `SOURCE.md`.
- Лицензия: Prosperity Public License 3.0.0.
- Фикстуры: `tests/fixtures/*.powermap` (6 штук, от 2 до 60 персон), эталоны — `tests/golden/*.json`.
- Предпросмотр: `docs/previews/*.svg` через `scripts/render-svg.ts`.
- Документы для агентов: `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/powermapper.mdc`,
  `docs/context.md`, `docs/summary.md`, `docs/backlog.md`, `docs/plan.md`.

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
