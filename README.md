# PowerMap Studio · powermapper

Редактируемые карты влияния на синтаксисе Mermaid-расширения `powermap`.

Отличие от code2graph: карточки и связи двигаются мышью, документ хранится в JSON,
данные приходят из Excel и папки фото, поверх карты играет презентация.

## Статус

Этап **M0**: каркас, модель документа, миграции, порт парсера/рендера powermap, слой
хранения IndexedDB, тесты. Плана целиком — в проекте `powermap`
(`projects/powermap/PLAN.md` рабочего пространства PicoClaw).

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
├─ data/idb/        IndexedDB: документы, ассеты, GC, бэкап библиотеки
└─ vendor/code2graph/  форк кода code2graph (см. SOURCE.md)
```

## Лицензия

Prosperity Public License 3.0.0 — та же, что у code2graph (см. `LICENSE`).
Некоммерческое использование бесплатно; коммерческое — по условиям лицензии.
