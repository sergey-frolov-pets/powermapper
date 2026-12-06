<!-- Канон: docs/refactor.md в этом репозитории. Зеркала: карточка проекта
     workspace/projects/powermapper/REFACTOR.md и вкладка «Беклог» в Gena.
     После правки: python3 scripts/project_pull_repo.py powermapper -->

# PowerMap Studio — план полного рефакторинга

_Составлен 06.12.2026. Цель: разгрузить God-компоненты, выровнять архитектуру с
правилами `AGENTS.md`, не ломая поведение и golden. Код `src/vendor/code2graph/`
не трогаем._

## 1. Зачем

После M0–M2 фичи легли быстрее архитектуры. Рабочее приложение есть (268 тестов,
Pages живой), но три файла держат почти всю оркестрацию UI:

| Файл | Строк | Роль сейчас |
|---|---:|---|
| `src/App.vue` | ~1926 | документ, история, IDB, импорт, меню, хоткеи, фото, шелл |
| `src/components/PowerCanvas.vue` | ~1253 | пан/зум, драг, связи, рамка, миникарта, жесты |
| `src/components/InspectorPanel.vue` | ~1153 | свойства человека, связи, группы, мультиправка |

В `docs/plan.md` заложены `stores/`, `views/`, `core/drag/`, `core/route/` — по факту
состояние живёт в `App.vue`, драг — в холсте, роутинг — в `core/layout/`. Рефакторинг
сводит расхождение, не переписывая движок раскладки.

## 2. Принципы

1. **Поведение не меняем.** Каждый шаг зелёный: `npm run typecheck && npm test`.
   Меняли раскладку или SVG — обновляем `tests/golden/*` и объясняем дифф.
2. **Логика в `core/`, UI рисует и шлёт события.** Геометрию и команды документа в SFC
   не добавляем; при выносе наоборот — сначала чистая функция + тест, потом проводка.
3. **Без Pinia, пока нет нужды.** Достаточно composables + `shallowRef` документа
   (как сейчас). Stores из плана = тонкие модули состояния, не отдельный фреймворк.
4. **Маленькие PR.** Один срез (R1a, R1b…) — одна ветка `sess/…` / `cursor/…`.
   Не смешивать рефакторинг с M3/M4 фичами.
5. **Vendor закрыт.** Импорт из `src/vendor/code2graph/` — только через адаптеры
   (`core/parse/adapter.ts`, `core/render/avatar.ts` и т.п.). Новых прямых импортов
   из SFC в vendor не добавлять.
6. **Русские тексты UI** и короткие комментарии — без воды.

## 3. Инварианты (не ломать)

- Документ — `PowerMapDoc` + zod + `migrateDoc`; позиции отдельно от людей.
- Undo/redo — снапшоты через `DocHistory`, лимит 100.
- Раскладка — чистые функции `computeLayout` / `computeLink`; cheap при drag, full на drop.
- Темы — только `--pm-*`; light / dark / mono.
- Экспорт `.mmd` — два профиля (`coordinates: false|true`), `line=`/`via=` только если заданы.
- Перф: 200 карточек, 60 fps cheap-drag, первая отрисовка ≤ 1,5 с.
- Граница vendor: правки только апстримом / пунктом беклога.

## 4. Срезы

### R0 · Карта долга и предохранители — BL-169

- Таблица «модуль → ответственность → кто импортирует» в этом файле (§7) держать актуальной.
- Запрет на рост `App.vue` / `PowerCanvas.vue` / `InspectorPanel.vue` без выноса:
  новая фича идёт в composable или дочерний компонент.
- CI уже гоняет typecheck+test+build; отдельный «рефактор-гейт» не нужен — DoD среза =
  зелёные проверки + дифф без изменения UX-сценариев приёмки из `plan.md` §11.

DoD: агент открывает репозиторий и по §7 знает, куда класть правку; три крупных файла
помечены в беклоге как цели выноса.

### R1 · Разбор `App.vue` — BL-170

Целевой размер оркестратора: **≤ 350 строк**. Вынести по порядку (каждый подсрез —
отдельный коммит/PR):

| Подсрез | Куда | Что уходит из App |
|---|---|---|
| R1a | `composables/useDocumentSession.ts` | `doc`, `history`, `applyDoc`, undo/redo, автосохранение IDB, `openDoc` / список карт |
| R1b | `composables/useEditorSelection.ts` | `selection`, `pickedWaypoint`, inspector-derived, clear/merge |
| R1c | `composables/useEditorChrome.ts` | тема, вид карточки, drawer, coarse pointer, notice |
| R1d | `composables/useContextActions.ts` | контекстное меню, spot-menu, панели действий, CRUD-обвязка над `core/edit/ops` |
| R1e | `components/shell/AppSidebar.vue`, `AppStage.vue` | разметка сайдбара и сцены; App только стыкует |

Модалки (`ImportDialog`, `TeamDialog`, …) оставить; в App — только `ref` открытости и
колбэки. Хоткеи: реестр собирается в composable рядом с сессией, не в шаблоне.

DoD: `App.vue` ≤ 350 строк; сценарии «открыл пример → подвинул → undo → сохранилось в
IDB» без регрессии; тесты `edit-ops`, `history`, `shortcuts`, `idb` зелёные.

### R2 · Разбор `PowerCanvas.vue` — BL-171

Целевой размер: **≤ 500 строк** (слои SVG + проброс событий).

| Подсрез | Куда | Что |
|---|---|---|
| R2a | `composables/useCanvasDrag.ts` | драг карточки / команды, snap, guides, cheap-link preview |
| R2b | `composables/useEdgeEdit.ts` | waypoint drag/add/remove, emit `route` |
| R2c | `composables/useCanvasPointer.ts` | hit-test, marquee, link-from-handle, lock/pan intents (`gestures`) |
| R2d | тонкие слои уже в `components/canvas/*` | не раздувать; новые жесты не класть в PersonCard |

Геометрию по-прежнему считать в `core/layout/*` и `core/selection.ts`.

DoD: драг, изгибы, рамка-выбор, замок холста, long-press — как сейчас; `gestures.test`,
`snap`, `link-routing`, `preview` зелёные; перф-тест не деградирует пороги.

### R3 · Разбор `InspectorPanel.vue` — BL-172

| Подсрез | Куда |
|---|---|
| R3a | `components/inspector/PersonFields.vue` — атрибуты, фото, заметки |
| R3b | `components/inspector/RelationFields.vue` — тип, линия, via, label |
| R3c | `components/inspector/TeamFields.vue` / мультивыбор |
| R3d | оболочка `InspectorPanel.vue` ≤ 250 строк: табы/заголовок + слоты |

DoD: правка карточки и связи, загрузка фото, мультипатч команды — без регрессии UI.

### R4 · Границы модулей и импорты — BL-173

- Единая точка входа layout: публичный `core/layout/index.ts` (реэкспорт), внутренние
  файлы не тянуть из SFC в обход.
- Аудит: SFC → vendor = 0 новых; существующие (`PersonCard` → `monoGray`) увести в
  `core/theme` или `core/render`.
- Имена: `core/layout/link.ts` / `ortho.ts` остаются; отдельный `core/route/` **не
  создавать**, пока нет второго потребителя — план §2 обновить под факт.
- `constants/i18n.ts`: ключ `code2graph-locale` → `powermapper.locale` (миграция localStorage
  одним чтением старого ключа).

DoD: `rg "vendor/code2graph" src/components` пуст или только через согласованный фасад;
typecheck чистый.

### R5 · Инструменты качества — BL-174

- ESLint flat config (`eslint.config.js`): vue + typescript, без `any`, запрет
  `v-html` (поддержка BL-134). BL-82 обещал ESLint — закрываем долг.
- Playwright: скелет e2e «открыть пример → выделить карточку» (не полный M2-набор).
- Скрипт `npm run lint`; в CI — lint перед test (workflow).

DoD: `npm run lint` локально и в CI; один зелёный e2e smoke.

### R6 · Добивка UX/геометрии до редизайна — BL-151, BL-161, BL-177

Не «большой рефактор», но блокирует полировку:

- **BL-151** — заголовок рамки не должен пересекаться с карточками: запас сверху в
  `layoutTeams` / препятствие для роутинга уже есть (`y: f.y - 24`), проверить клип и
  порядок слоёв; при необходимости поднять origin/padding.
- **BL-177** — оптимизация UI после R1e: плотность сайдбара, группировка действий,
  хит-зоны на таче, меньше шума в панелях (до полного редизайна).
- **BL-161** — редизайн шелла после R1e + BL-177: минимализм, `--pm-*`, без карточного
  дашборда; бренд и карта — один композиционный акцент.
- **BL-178** (M6) — кнопка «Установить на устройство» рядом с PWA (BL-123); не блокирует R1–R5.

DoD: фикстура с плотными командами без наложений подписи; скриншоты трёх тем.

### R7 · Vendor-sync (параллельно, низкий приоритет) — BL-127

Скрипт diff/хешей по таблице `SOURCE.md`; без автомержа. Нужен до M4 (порт презентации),
чтобы срез code2graph был воспроизводим.

## 5. Порядок и зависимости

```
R0 ──► R1a–e ──► R2a–d ──► R3a–d ──► R4 ──► R5
                      │
                      └─► R6 (BL-151 сразу; BL-161 после R1e)
M3 Excel/фото  — после R1a (сессия документа стабильна) или параллельно в другом worktree
M4 Презентация — после R7 (свежий vendor) и желательно после R1
M5 Файлы/.mmd  — можно параллельно с R2 (мало пересечений с холстом)
```

Рефакторинг **не сдвигает** M3–M5 по смыслу, но R1a желателен до крупных фич в App,
иначе конфликты неизбежны.

## 6. Что не входит

- Переписывание парсера/роутинга с нуля.
- Апстрим в соседний code2graph (только BL-127 sync + уже сделанные BL-145/147).
- Совместное редактирование, сервер, смена лицензии.
- «Большой bang» замена SVG на Canvas/WebGL.

## 7. Карта модулей (факт на 06.12.2026)

```
src/
├─ App.vue                 # оркестратор → цель R1: ≤350 строк
├─ main.ts
├─ samples.ts
├─ components/
│  ├─ PowerCanvas.vue      # холст → R2
│  ├─ InspectorPanel.vue   # свойства → R3
│  ├─ PersonCard, StripBuilder, ActionPanel, *Dialog, ContextMenu
│  └─ canvas/              # уже тонкие слои SVG — сохранять
├─ composables/
│  └─ usePanZoom.ts        # + useDocumentSession, useCanvasDrag, … (R1–R2)
├─ core/                   # чистая логика, без DOM
│  ├─ model/  parse/  layout/  render/  edit/  photo/
│  ├─ history.ts  selection.ts  theme.ts  shortcuts.ts  import-issues.ts
├─ data/idb/store.ts       # документы + ассеты + GC + library import/export
├─ styles/tokens.css       # --pm-*
└─ vendor/code2graph/      # READ ONLY
```

Публичные точки для UI: `core/model/doc`, `core/layout/layout` (`computeLayout`,
`computeLink`), `core/edit/ops`, `core/parse/{adapter,mermaid-export}`, `core/selection`,
`core/theme`, `data/idb/store`.

## 8. Риски

| Риск | Мера |
|---|---|
| Регресс жестов при выносе драга | сценарные тесты gest/snap + ручной прогон lock/pinch |
| Циклические импорты composable ↔ core | composable только вызывает core, состояние — в refs |
| Распухание «фасадов» | один re-export файл на зону, без логики |
| Конфликт с фичами M3 | фичи — в worktree; рефактор мержить первым |
| Случайная правка vendor | review checklist + BL-127 хеши |

## 9. Критерий «рефакторинг закончен»

- [x] `App.vue` ≤ 350 (~238 после R1, BL-170)
- [x] `PowerCanvas.vue` ≤ 500 (~230 после R2, BL-171)
- [ ] `InspectorPanel.vue` ≤ 250
- [ ] Нет прямых импортов vendor из `components/`
- [ ] ESLint в CI, e2e smoke есть
- [ ] `npm run typecheck && npm test` зелёные; golden без неожиданных диффов
- [ ] Беклог: BL-169…174 в «Сделано»; дальше только продуктовые M3–M6
