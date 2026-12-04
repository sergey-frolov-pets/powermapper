# PowerMap Studio · powermapper

Редактируемые карты влияния на синтаксисе Mermaid-расширения `powermap`.

Отличие от code2graph: карточки и связи двигаются мышью, документ хранится в JSON,
данные приходят из Excel и папки фото, поверх карты играет презентация.

## Статус

**M0** закрыт: каркас, модель документа с миграциями, порт парсера powermap, IndexedDB.
**M1** в работе: чистая раскладка (`core/layout`), реактивный SVG-холст с пан/зумом и
перетаскиванием карточек (позиция закрепляется в документе), рёбра подчинения локтями,
связи влияния кривыми с цветом и пунктиром по типу, golden-эталоны раскладки на 6 фикстурах.

```
36 тестов · vue-tsc 0 ошибок · build 2,9 с (168 КБ JS, 56 КБ gzip)
```

Предпросмотры раскладки: `docs/previews/*.svg` (генерация — `scripts/render-svg.ts`).

## Команды

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # vitest
npm run typecheck  # vue-tsc
npm run build
```

## Структура

```
src/
├─ core/model/      типы документа, zod-схема, миграции
├─ core/parse/      адаптер powermap → документ, экспорт в Mermaid
├─ core/layout/     раскладка дерева, карточки, рёбра, пути влияния
├─ components/      холст, карточка (SVG)
├─ composables/     пан/зум
├─ data/idb/        IndexedDB: документы, ассеты, GC, бэкап библиотеки
├─ vendor/code2graph/  форк кода code2graph (см. SOURCE.md)
└─ ../scripts/      рендер SVG-предпросмотра, генерация фикстур
```

## Лицензия

Prosperity Public License 3.0.0 — та же, что у code2graph (см. `LICENSE`).
Некоммерческое использование бесплатно; коммерческое — по условиям лицензии.
