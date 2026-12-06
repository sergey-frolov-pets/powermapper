# PowerMap Studio · powermapper

Редактируемые карты влияния на синтаксисе Mermaid-расширения `powermap`.

Отличие от code2graph: карточки и связи двигаются мышью, документ хранится в JSON,
данные приходят из Excel и папки фото, поверх карты играет презентация.

**Приложение:** [powermap.code2graph.ru](https://powermap.code2graph.ru)  
**Руководство:** [`docs/guide.md`](docs/guide.md)

## Статус

Закрыты этапы **M0–M5**, рефакторинг **R1–R6**, PWA. В работе упаковка **M6**
(документация, HTTPS на кастомном домене).

```bash
npm ci && npm run typecheck && npm test && npm run lint
```

## Два быстрых сценария

### 1. Карта из Excel за 10 минут

1. Откройте приложение → **Excel** → загрузите книгу/CSV (шаблон колонок —
   `tests/fixtures/people-template.csv`).
2. Сопоставьте поля → примените импорт.
3. **Фото** → папка или ZIP → сопоставьте снимки с людьми.
4. Подправьте раскладку мышью, сохраните **JSON** или **.mmd**.
5. Для печати: **PNG@2x** / **SVG@2x**.

Подробности — [сценарий 1 в руководстве](docs/guide.md#сценарий-1--карта-из-excel-за-10-минут).

### 2. Презентация для руководства

1. Откройте карту → **Презентация** (`P`).
2. Пробел — play/pause, ←/→ — кадр, `F` — fullscreen.
3. В редакторе справа — длительности, путь, заметки, захват вида.
4. Экспорт **GIF** или автономного **HTML**-плеера.

Подробности — [сценарий 2](docs/guide.md#сценарий-2--презентация-для-руководства).

## Управление (кратко)

| Действие | Как |
|---|---|
| Перетащить / выделить | ЛКМ; Shift — добавить; рамка — по фону |
| Сдвиг с клавиатуры | стрелки / Shift+стрелки |
| Панорама / зум | пробел+ЛКМ или средняя кнопка / колесо |
| Отменить / повторить | `Ctrl+Z` / `Ctrl+Shift+Z` |
| Авто-раскладка | `L` |
| Презентация | `P` |

Полная таблица хоткеев — в [руководстве](docs/guide.md#горячие-клавиши) и в сайдбаре приложения.

## Команды разработки

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # vitest
npm run typecheck  # vue-tsc
npm run lint
npm run build      # APP_BUILD=123 npm run build — номер сборки
npm run test:e2e   # Playwright smoke
```

Версия на бейдже — semver `X.Y.Z`: `X.Y` из `package.json`, `Z` — номер
сборки (`APP_BUILD` − `versionBuildBase`). На Pages:
`curl -s https://powermap.code2graph.ru/version.json`

## Структура

```
src/core/          логика без DOM (model, layout, present, files, import, …)
src/components/    Vue SFC: холст, панели, модалки
src/composables/   жесты, сессия, файлы, презентация
src/data/idb/      IndexedDB: документы, ассеты, снапшоты
src/vendor/code2graph/  форк (не править здесь)
docs/              plan, backlog, context, guide
tests/             фикстуры, golden, e2e
```

Агентам: `AGENTS.md`. Устройство и решения: `docs/context.md`.

## Лицензия

Prosperity Public License 3.0.0 — та же, что у code2graph (см. `LICENSE`).
Некоммерческое использование бесплатно; коммерческое — по условиям лицензии.
