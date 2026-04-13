# WikiLive — Реестр функциональности

Детальное описание всех реализованных фич с указанием технической реализации.

---

## Критерий 1: Обязательная функциональность (0–25 баллов)

### M1: Вставка таблицы MWS Tables в страницу

**Сценарий:** Пользователь набирает `/` → выбирает «Таблица MWS» → открывается двухшаговый picker (таблица → представление) → в документ вставляется живой блок с данными.

**Реализация:**
- `SlashCommand` (TipTap Extension) — slash-menu с фильтрацией
- `TablePickerModal` — загружает список таблиц через BFF, затем views
- `EmbeddedTable` (TipTap Node, atom) — custom NodeView с `ReactNodeViewRenderer`
- `EmbeddedTableView` — React-компонент с сортировкой, фильтрацией, inline-edit и локальными режимами визуализации (`Таблица`, `Карточки`, `Канбан`, `Столбцы`, `Линия`, `Кольцо`)
- `TablesProxyService` — BFF-прокси, автоматическое обнаружение таблиц из пространства

### M2: In-line автосохранение

**Сценарий:** Пользователь печатает → через 1.5 сек данные автоматически сохраняются на сервере → индикатор показывает статус.

**Реализация:**
- Debounce 1.5 сек (`scheduleSave` в `PageEditor.tsx`)
- `PUT /api/pages/{id}` с `expectedRevision` (optimistic locking)
- Индикатор: `dirty` (серый) → `saving` (жёлтый) → `saved` (зелёный) → `conflict` (жёлтый) → `error` (красный)
- Title вкладки: `● Несохранённо · WikiLive`

### M3: Локальный кэш (IndexedDB) — Offline-First

**Сценарий:** Пропал интернет → пользователь продолжает печатать → при восстановлении связи изменения автоматически синхронизируются с сервером.

**Реализация:**
- `idb-keyval` — debounce 400мс → сохранение черновика в IndexedDB
- **Cache-first загрузка страниц:** при открытии страницы мгновенно показывается кэшированная версия из IndexedDB, затем в фоне подтягивается свежая с сервера
- **Cache-first список страниц:** список страниц кэшируется в IndexedDB и отображается мгновенно при навигации
- **Offline sync queue:** когда нет сети, правки накапливаются в очереди (`wikilive:sync-queue`); при восстановлении связи хук `useOfflineSync` автоматически отправляет их на сервер
- **Conflict draft recovery:** если при reconnect возникает `409 Conflict`, локальные правки сохраняются как recoverable draft, а редактор показывает явный restore path
- Баннер «Восстановить / Отклонить» для локальных и conflict-черновиков
- После успешного сохранения на сервер: очистка черновика и обновление кэша

**Ключевые модули:**
- `draftStore.ts` — черновики, кэш страниц, кэш списка, sync queue (всё через IndexedDB)
- `useOfflineSync.ts` — хук автосинхронизации при `online` событии

### M4: Синхронизация с бэкендом

**Реализация:**
- `PUT` с `expectedRevision` — если revision на сервере больше, возвращается `409 Conflict`
- Обработка конфликта:
  - если серверная версия не изменилась относительно последней локально сохранённой, клиент делает безопасный retry c новой revision;
  - если сервер реально ушёл вперёд, локальные правки сохраняются в IndexedDB как conflict draft без потери текста;
- `revision` инкрементируется атомарно в базе
- При offline: правки ставятся в очередь и автоматически отправляются при reconnect
- Успешное сохранение кэширует страницу в IndexedDB для последующей cache-first загрузки

### M5: Обратные ссылки (backlinks)

**Сценарий:** Страница «Проект Alpha» содержит `[[Спринт Q2]]` → на странице «Спринт Q2» видна обратная ссылка на «Проект Alpha».

**Реализация:**
- `WikiLink` (TipTap Mark) — inline-ссылка с `pageId`
- `WikiLinkBracketSuggestion` — `[[` триггерит autocomplete
- `LinkIndexService.reindexOutgoing()` — при каждом `PUT` парсит content, обновляет `page_links`
- `GET /api/pages/{id}/backlinks` — запрос обратных ссылок
- Sidebar панель «Обратные ссылки»

### M6: Slash-menu

**Реализация:**
- `SlashCommand` — TipTap Extension на базе `@tiptap/suggestion`
- 20+ команд: H1–H3, маркированный/нумерованный список, цитата, разделитель, блок кода, inline-код, callout (4 типа), таблица MWS, ссылка на страницу, AI (7 действий, включая Humanizer)
- Фильтрация по вводу (fuzzy match по title и description)
- `tippy.js` для позиционирования popup

### M7: Горячие клавиши

| Комбинация | Действие |
|-----------|----------|
| `Cmd+S` | Принудительное сохранение |
| `Cmd+K` | Вставка ссылки на страницу |
| `Cmd+Shift+P` | Палитра поиска |
| `Cmd+/` | Slash-menu в редакторе |
| `Cmd+?` | Справка по клавишам |
| `Cmd+B/I/U` | Bold / Italic / Underline |
| `Cmd+E` | Inline-код |
| `Cmd+Shift+H` | Маркер (highlight) |
| `Tab / Shift+Tab` | Отступ / обратный отступ в списках |

### M8: Совместное редактирование

**Сценарий:** Два пользователя открывают одну страницу → видят курсоры друг друга → печатают одновременно → CRDT merge без конфликтов.

**Реализация:**
- Y.js — CRDT-библиотека для conflict-free операций
- Hocuspocus — WebSocket-сервер, комната `wikilive-page-{pageId}`
- `onStoreDocument` / `onLoadDocument` — файловая persistence Y.js-состояния, чтобы live-doc переживал restart `collab`
- `@tiptap/extension-collaboration` — привязка Y.doc к TipTap
- `@tiptap/extension-collaboration-cursor` — цветные курсоры с именами
- Awareness: аватарки онлайн-пользователей в status bar

---

## Критерий 2: Интеграция MWS Tables (0–25 баллов)

### Архитектура интеграции

```
React (EmbeddedTableView)
  → GET /api/tables/{id}/records
    → Spring Boot (TablesProxyService)
      → GET https://tables.mws.ru/fusion/v1/datasheets/{id}/records
        → Authorization: Bearer <MWS_TABLES_TOKEN>
```

Все запросы проксируются через BFF. Токен остаётся на сервере.

### I1–I7: Живая таблица

- **Auto-refresh:** при возврате фокуса в окно, если данные старше 15 сек → автоматический `GET records`
- **Сортировка:** клик по заголовку → asc → desc → off. Числовая и строковая
- **Фильтрация:** ПКМ по заголовку → текстовый фильтр по столбцу
- **Inline-edit:** двойной клик → input → Enter/Blur → `PUT /api/tables/{id}/rows/{recordId}` → PATCH в MWS Tables API
- **Footer:** количество строк (с учётом фильтра), время обновления, view ID

### Поддержка представлений (View Types)

При вставке таблицы через `/table` пользователь выбирает конкретное представление. Тип представления (`viewType`) сохраняется в атрибутах TipTap-ноды и определяет визуализацию:

| View Type | Рендеринг | Описание |
|-----------|-----------|----------|
| **Grid** | Таблица-сетка | Классическая таблица с сортировкой, фильтрацией, inline-edit. **Используется по умолчанию** для всех неизвестных типов (Gantt, Form, Calendar и т.д.) |
| **Gallery** | Карточки | CSS Grid с карточками: заголовок — первое поле, остальные — пары «ключ: значение». Удобно для каталогов, реестров |
| **Kanban** | Доска с колонками | Автоматическая группировка по категориальному полю (определяется эвристически — колонка с наименьшим числом уникальных значений). Каждая колонка — цветная lane с карточками и badge-счётчиком |

**Техническая реализация:**
- `embeddedTable.ts` — TipTap-нода хранит `viewType` в attrs (default: `"Grid"`)
- `TablePickerModal.tsx` — передаёт `viewType` при выборе представления
- `EmbeddedTableView.tsx` — разделяет `viewType` (источник MWS view) и `displayMode` (локальный режим рендера в wiki); поддерживает `Таблица`, `Карточки`, `Канбан`, `Столбцы`, `Линия`, `Кольцо`
- `detectGroupColumn()` — эвристика для Kanban: находит столбец с наименьшей долей уникальных значений (≥ 2 уникальных)

### Таблицы в пространстве MWS Tables

В рабочем пространстве MWS Tables (`spcNDkEd5AuGm`) созданы 4 таблицы для демонстрации возможностей платформы:

| Таблица | ID | Записей | Поля |
|---------|-----|---------|------|
| **Задачи проекта WikiLive** | `dstmVPNVRPUMMTpZnz` | 10 | Статус, Задача |
| **Use Cases WikiLive** | `dst1G0emmEjnZJPh8w` | 27 | UC ID, Сценарий, Категория, Статус, Приоритет, Описание |
| **Функциональность WikiLive** | `dstf1QoCH9lelfr3k0` | 28 | ID, Фича, Критерий (M/I/U/X), Статус, Реализация, Ответственный |
| **Технологический стек WikiLive** | `dstzy6XGgxSxKaSywn` | 16 | Компонент, Технология, Версия, Слой, Назначение, Ссылка |

Эти таблицы позволяют продемонстрировать:
- Вставку разных таблиц в страницу через picker
- Разные представления одних и тех же данных (Grid, Gallery, Kanban)
- Inline-редактирование ячеек прямо в wiki-странице
- AI-анализ табличных данных (`/ai from-table`)
- Сортировку и фильтрацию

### I8: BFF-прокси

6 endpoints, автоматическое обнаружение таблиц пространства через `GET /spaces/{spaceId}/nodes`.

Поведение деградации:
- `MOCK_TABLES=true` или пустой токен → демо-режим;
- `MOCK_TABLES=false` и задан `MWS_SPACE_ID` → live discovery;
- при падении live discovery используется только явно настроенный `MWS_TABLE_CATALOG`;
- если live discovery упал и fallback не задан, backend возвращает ошибку вместо silent demo substitution.

---

## Критерий 3: UX и Design Kit (0–25 баллов)

- CSS-переменные из Figma Design Kit: MTS Wide (заголовки), MTS Compact (тело), #FF0032 accent
- Skeleton loading на всех компонентах
- Анимации: fade-in, pulse, transitions
- Bubble menu: 9 кнопок (B/I/U/S/H/Code/Link/Comment/AI)
- Cmd+Shift+P палитра: поиск по страницам + таблицам + командам
- Responsive sidebar с toggle

---

## Критерий 4: Дополнительный функционал (0–25 баллов)

### X1: Версионирование

При каждом `PUT` автоматически создаётся snapshot в `page_versions`. Интерфейс: список версий → выбор → **visual word-diff** (добавления зелёным, удаления красным) → кнопка «Восстановить».

### X2: Комментарии

CRUD API с привязкой к text range (from/to). Sidebar-панель: список, добавление, resolve/unresolve. Быстрый коммент из bubble menu при выделении текста.

Boundary semantics:
- update/delete/resolve валидируют `commentId` только в связке с `pageId`;
- комментарий другой страницы нельзя случайно изменить через чужой route.

### X3: Граф знаний

`react-force-graph-2d`. Узлы = страницы (размер ∝ количеству ссылок), рёбра = wiki-ссылки. Текущая страница подсвечена красным. Hover → tooltip с title и статистикой. Click → навигация.

### X4: AI-ассистент (MWS GPT)

7 операций через MWS GPT API. **SSE streaming** — ответ появляется посимвольно с курсором `▌`. Интеграция: slash-menu (`/ai`) + bubble menu (`✨ AI`). AiPanel с кнопками «Вставить» / «Отменить».

| Команда | Action | Описание |
|---------|--------|----------|
| AI: Продолжить | `complete` | Дописывает текст, сохраняя стиль и тему |
| AI: Саммари | `summarize` | Краткое содержание страницы или выделенного текста |
| AI: Переписать | `rewrite` | Улучшает стиль, исправляет ошибки |
| AI: Перевод | `translate` | Перевод текста на другой язык |
| AI: Отчёт по таблице | `from-table` | Аналитический текст на основе данных встроенных MWS-таблиц |
| AI: Объяснить | `explain` | Объяснение сложного текста простым языком |
| AI: Humanizer | `humanize` | Убирает признаки AI-генерации, делает текст живым и естественным |

#### Humanizer

Функция на основе методологии [WikiProject AI Cleanup](https://en.wikipedia.org/wiki/Wikipedia:WikiProject_AI_Cleanup). Переписывает текст, убирая типичные AI-паттерны:

- **Раздутая значимость** — «serves as a testament», «pivotal moment», «evolving landscape»
- **Промо-язык** — «groundbreaking», «stunning», «vibrant», «nestled in the heart of»
- **Weasel-слова** — «experts say», «some critics argue», «industry reports»
- **AI-маркеры** — «additionally», «crucial», «delve», «enhance», «foster», «tapestry», «underscore»
- **Замена простых глаголов** — «serves as» / «stands as» / «boasts» вместо «is» / «has»
- **Чат-артефакты** — «I hope this helps», «Certainly», «Here is an overview»
- **Филлеры** — «in order to», «due to the fact that», «it is important to note that»
- **Generic заключения** — вместо конкретного вывода — шаблонный оптимизм

Сохраняет факты, смысл и язык оригинала. Не добавляет фейковых деталей. Работает на русском и английском.

### X8: Экспорт

- **Markdown:** Copy to clipboard + Download .md
- **PDF:** Print-to-PDF в новом окне со стилями

### Callout-блоки

4 типа через slash-menu: info (💡), warning (⚠️), success (✅), error (❌). Визуально: цветная полоска слева + фоновая подсветка.
