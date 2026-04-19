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
- `onStoreDocument` / `onLoadDocument` — persistence Y.js-состояния **в PostgreSQL** через REST API бэкенда (`GET/PUT /api/collab/{documentName}`). Единый источник правды — нет отдельных файлов на диске
- При удалении страницы или откате версии CRDT-состояние автоматически инвалидируется (`DELETE /api/collab/{documentName}`), чтобы при следующем открытии документ загрузился из актуального HTML-контента
- `@tiptap/extension-collaboration` — привязка Y.doc к TipTap
- `@tiptap/extension-collaboration-cursor` — цветные курсоры с именами
- Awareness: аватарки онлайн-пользователей в status bar

**Архитектурное решение (ADR-009):** Y.js CRDT-snapshot хранится в той же PostgreSQL, что и остальные данные (`collab_states` таблица). Collab-сервер не имеет собственного persistent state — он загружает и сохраняет состояние через REST-вызовы к бэкенду. Это устраняет «двойное хранилище» и гарантирует, что при `restoreVersion` или `delete` невозможен рассинхрон между содержимым страницы и CRDT-документом.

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

7 операций через MWS GPT API. **SSE streaming** — ответ появляется посимвольно с курсором `▌`. Интеграция: slash-menu (`/ai`) + bubble menu (`✨ AI`). AiPanel с кнопками «Вставить» / «Отменить» / «Уточнить».

**Multi-turn уточнение (ADR-010):** После генерации пользователь может ввести уточняющую инструкцию (например, «сделай короче», «добавь примеры», «переведи на англ.»). Бэкенд отправляет в MWS GPT полный контекст: системный промпт → исходный запрос → предыдущий ответ AI → уточнение. Это позволяет итеративно улучшать результат без перезапуска с нуля.

**AI = инструмент, не чат-бот:** Все системные промпты содержат строгие правила (`NO_CHAT_RULE`), запрещающие AI вести диалог, задавать вопросы, добавлять вступления и заключения. Ответ — только обработанный текст, готовый к вставке в документ.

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

### B1: Live data bindings — живые значения из таблиц в тексте

**Сценарий:** Пользователь набирает `/binding` → мастер выбирает таблицу, агрегат (`count` / `sum` / `avg` / `min` / `max`) и поле, опционально — WHERE-условие → в текст вставляется inline-pill `{{table:dstXXX.count(id) where Статус='В работе'}}`, которая каждые 30 секунд пересчитывается и отображает свежее число.

**Реализация:**
- `LiveBinding` (TipTap inline-атом) — хранит `tableId` + `query` в атрибутах ноды, не парсит текст при рендере
- `BindingWizardModal` — выбор таблицы → агрегата → поля → условий фильтра
- `BindingNodeView` — показывает загрузку / значение / error-state
- `POST /api/bindings/evaluate` (batch) — бэкенд коалесит все биндинги страницы в один запрос, внутри — TTL-кеш 10 сек поверх `TablesProxyService`
- Клиент делает client-side coalesce с debounce 50 мс — N биндингов на странице превращаются в один HTTP-запрос
- Poll-интервал 30 сек + пересчёт на `visibilitychange` (возврат в таб)
- `TableFilterUtil` — shared с `/ask-table` фильтратор (ADR-013) для одинаковой семантики `WHERE` в binding и ask

**Архитектурное решение (ADR-012):** Inline-атом с декларативной грамматикой + batch-evaluator с TTL-кешем вместо server-side template-rendering или отдельного fetch на каждую pill. Токены не утекают на фронт, все биндинги одной таблицы — один upstream-call в MWS.

### B2: AI: ask from table — естественный вопрос к таблице

**Сценарий:** Пользователь набирает `/ai ask-table` → вводит вопрос на русском, например «Сколько задач в работе у Петрова?» → AI выбирает таблицу из каталога, строит structured query, бэкенд фильтрует in-memory и возвращает массив записей → ответ вставляется как markdown-блок (или саммари, если запрошено).

**Реализация:**
- `AskTableService` — two-step LLM pipeline: (1) `pickTable` выбирает `tableId` по каталогу, (2) `generateQuery` строит `{"filter":{"clauses":[…]}, "sort":…, "limit":…}`
- Валидация полей и операторов по схеме таблицы — неизвестное поле → `200 OK + ok:false + error`, а не `500`
- Shared `TableFilterUtil` с ADR-012 — ровно тот же JSON-формат фильтра
- `AskTablePanel` в sidebar — поле ввода, список результатов, кнопка «Вставить в документ»
- `POST /api/ai/ask` контракт: `{question, tableId?}` → `{ok, tableId, rows, summary?, error?}`

**Архитектурное решение (ADR-013):** LLM выдаёт **structured JSON-query**, а не SQL или function-call с инструментами write/delete. AI никогда не выполняет произвольный код и ничего не пишет в Tables — risk-surface = только чтение. Two-step (pick + generate) дешевле одного большого промпта со всеми схемами.

### B3: AI: extract-tasks — извлечение задач в MWS Tables (двухфазный wizard)

**Сценарий:** Пользователь выделяет список дел в документе → `/ai extract-tasks` → AI предлагает черновик задач (title, assignee, dueDate, priority), пользователь правит поля и галочки «создавать / нет» → по подтверждению backend делает `POST /api/tables/{id}/rows/batch` → source-text в документе получает inline-маркер `extractedTask` с `recordId` для трассировки «текст → запись».

**Реализация:**
- `ExtractTasksService` — LLM отдаёт JSON-черновик, `FieldResolver` маппит LLM-поля на поля таблицы по словарю синонимов (`title` ↔ `Задача/Title/Name/Задание`, `assignee` ↔ `Исполнитель/Owner/Responsible`, `due` ↔ `Дедлайн/Due date/Deadline`)
- `ExtractTasksPanel` — wizard-модалка: черновики → правка → чекбоксы → batch commit
- `POST /api/tables/{id}/rows/batch` — один upstream-call в MWS Tables (или mock)
- `extractedTask` TipTap-mark с `recordId` — добавляется после успешного batch, позволяет кликом перейти к созданной записи

**Архитектурное решение (ADR-014):** Запись в MWS Tables — destructive side-effect, поэтому LLM-вывод обязательно показывается как черновик с возможностью правки до коммита. Field-resolver с синонимами позволяет запускать `/extract-tasks` на любой таблице без ручной настройки.

### C1: Fact-check — поиск противоречий между документом и таблицами

**Сценарий:** Пользователь нажимает кнопку «Fact-check» в sidebar → AI сверяет claims в prose с состоянием embedded-таблиц на странице → спорные фрагменты подсвечиваются inline, в sidebar появляется список issues с предложенным исправлением. Нажатие на issue скроллит к месту в документе.

**Реализация:**
- `FactCheckService` — собирает **compact snapshot** (≤5 таблиц × ≤50 записей, pageText ≤6 КБ), даёт LLM строгий prompt («claim = дословная подстрока prose», «только проверяемые числа/даты/имена»)
- `AI_MAX_TOKENS=2000` + `MAX_ISSUES=30` — бюджет подобран эмпирически под 25-задачный snapshot
- `salvageIssuesArray` — forgiving stream-parser: при обрыве JSON потоково собирает уже полностью сериализованные issue-объекты из массива
- `FactCheckPanel` в sidebar — список issues с severity, ссылкой в документ, suggested fix
- Подсветка в редакторе — **ProseMirror DecorationSet** (через TipTap-plugin), а не mark: decoration не сериализуется в сохранённый JSON и авто-маппится через `tr.mapping` при любых правках prose
- Контракт: все deg-пути (AI off, нет таблиц, unknown tableId, invalid JSON) → `200 OK + ok:false + error` — не 500

**Архитектурное решение (ADR-015 / ADR-017):** Fact-check — эфемерная валидация (результат зависит от текущего состояния текста и таблиц одновременно). Хранить его в документе или БД = почти сразу stale. `max_tokens=2000` + forgiving parser делает фичу устойчивой к обрыву JSON на 25+ задачах.

### C2: Presence в embedded tables — видно, кто редактирует ячейку

**Сценарий:** Два пользователя открывают страницу с одной и той же встроенной таблицей → один кликает в ячейку → второй видит у этой ячейки цветной border (цвета автора) + dot-аватар с инициалом в углу → hover на dot показывает tooltip «{name} редактирует эту ячейку».

**Реализация:**
- Y.js awareness расширен ключом `cellFocus:{tableId, recordId, fieldId}` — добавляется при focus ячейки, удаляется при blur/unmount
- TipTap-extension `CollabPresence` — хранит `HocuspocusProvider` и `CollabUser` в `editor.storage.collabPresence`, экспонирует снапшот peer-ов через observer
- `EmbeddedTableView` подписывается на `collabPresence.subscribe`, читает `peerFocusByCell` и рендерит border + dot-аватар
- Peer-овый фокус — `inset box-shadow` цвета автора + абсолютно позиционированный dot с первой буквой ника + tooltip

**Архитектурное решение (ADR-019):** C2-lite поверх awareness вместо полного CRDT-слияния ячеек. Полный C2 поверх MWS Tables требует обратной синхронизации и ломает идемпотентный seed (ADR-016). Awareness уже передаёт cursor + user — добавить `cellFocus` стоит 0 сетевой инфраструктуры и 0 миграций, при этом закрывает 90% демо-ценности «видно живую командную работу».

### D2: AI: Daily Digest — три секции обзора по таблицам

**Сценарий:** На странице-дашборде пользователь нажимает ⚡ в sidebar → AI формирует три коротких списка: **«Что изменилось»** (недавние изменения в таблицах), **«Требует внимания»** (просроченные / high-priority / blockers), **«Рекомендации»** (action items) → пользователь одним кликом вставляет дайджест в документ как структурированный блок (h2 + три h3 + `bulletList`).

**Реализация:**
- `DigestService` — snapshot через shared `TableSnapshotUtil` (вытащен рефакторингом из `FactCheckService`)
- LLM-контракт: JSON-объект с тремя массивами `{changed, needsAttention, recommendations}`, `max_tokens=2200`
- `salvageArrays` — generalised forgiving parser: обрыв в одном массиве не убивает два других
- `DigestPanel` в sidebar — три секции, кнопка «Вставить в документ»
- Вставка через `ed.chain().insertContent(nodes)` как полноценный TipTap-фрагмент, а не raw HTML

**Архитектурное решение (ADR-018):** Дайджест — эфемерный сервис «открыл страницу → ⚡ → три списка → вставил и правь». Кэшировать его надолго нельзя (данные живые), а тащить отдельную БД-инфраструктуру (embeddings / diff-over-time) для хакатон-demo избыточно.

### D4: Первое впечатление — seed landing + onboarding tour

**Сценарий:** Пользователь заходит на `/` впервые → автоматический redirect на seed-страницу «WikiLive — демо-стенд» → стартует 4-шаговый onboarding tour: (1) структура страницы, (2) slash-menu, (3) AI panel, (4) live bindings. Флаг «прошёл онбординг» хранится в `localStorage`, сброс — в `ProfilePanel`.

**Реализация:**
- `App` делает `Navigate` на seed-pageId при первом открытии корня
- `OnboardingTour.tsx` — 4 шага с подсветкой target-элементов, кнопки «Далее» / «Пропустить»
- `localStorage` flag `wikilive:onboarding:done`
- Кнопка «Перезапустить онбординг» в `ProfilePanel`

### X8: Экспорт

- **Markdown:** Copy to clipboard + Download .md
- **PDF:** Print-to-PDF в новом окне со стилями

### Callout-блоки

4 типа через slash-menu: info (💡), warning (⚠️), success (✅), error (❌). Визуально: цветная полоска слева + фоновая подсветка.

### Иерархия страниц

- `parentId` + `sortIndex` в `wiki_pages`, цикл-проверка при перемещении;
- API: `GET /api/pages/tree`, `POST /api/pages/{id}/move`;
- UI: сайдбар с раскрывающимся деревом, native HTML5 DnD между страницами и на корень, быстрое создание подстраницы через «+ Подстраница» в редакторе и иконку «+» в сайдбаре;
- Breadcrumbs в топбаре редактора автоматически учитывают путь до корня.

### Identity layer (автор + курсоры)

- `localStorage` держит ник, цвет и эмодзи-аватар; первая загрузка показывает onboarding-модал, дальше — кликабельный бейдж в футере сайдбара;
- ник попадает в `author` при сохранении страниц (в том числе оффлайн — сохраняется на момент правки, не на момент синка), комментариях и в awareness-слое Y.js для чужих курсоров;
- подписка на `storage`-event + кастомный `wikilive-identity-changed` дают реактивность и в соседних вкладках.

### Публичные ссылки (Share links)

- Кнопка «🔗 Поделиться» в редакторе открывает модал: имя ссылки, опциональный TTL (1ч / 24ч / 7д / 30д / бессрочно), список активных/отозванных ссылок с копированием URL и revoke;
- Токен — 128 бит URL-safe base64 из `SecureRandom`, уникален, лимит 50 активных на страницу;
- Публичный URL `/share/{token}` рендерит `SharedPageView`: TipTap в `editable: false`, встраиваемые MWS Tables — тоже только чтение, без сайдбара, топбара и онбординга;
- `410 Gone` при отзыве/истечении, `404` для несуществующего токена и удалённой страницы (при удалении страницы все её ссылки тоже удаляются).
