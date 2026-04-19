# WikiLive — Архитектура

Отдельная компонентная схема для приложения: [UML-COMPONENT-DIAGRAM.md](./UML-COMPONENT-DIAGRAM.md)

## Общая диаграмма

```mermaid
graph TB
    subgraph "Docker Compose"
        FE["React SPA<br/>:3000 (Nginx)"]
        BE["Spring Boot<br/>:8080"]
        WS["Hocuspocus<br/>:1234"]
        DB[(PostgreSQL<br/>:5432)]
    end

    USER((Пользователь)) --> FE
    FE -->|REST /api/*| BE
    FE -->|WebSocket| WS
    BE --> DB
    BE -->|BFF proxy| TABLES["MWS Tables API"]
    BE -->|SSE streaming| GPT["MWS GPT API"]

    style FE fill:#e0f2fe
    style BE fill:#dcfce7
    style WS fill:#fef9c3
    style DB fill:#f3e8ff
```

## Компоненты системы

### Frontend (React SPA)

```mermaid
graph LR
    subgraph "TipTap Editor"
        Core["ProseMirror Core"]
        Ext["Extensions"]
        Ext --> Slash["SlashCommand"]
        Ext --> WT["WikiLink"]
        Ext --> ET["EmbeddedTable"]
        Ext --> CB["CalloutBlock"]
        Ext --> Collab["Y.js Collab"]
        Ext --> Mention["@Mentions"]
    end

    subgraph "Panels"
        AI["AiPanel (SSE)"]
        Ver["VersionsPanel"]
        Com["CommentsPanel"]
        BL["BacklinksPanel"]
    end

    subgraph "Navigation"
        SB["Sidebar"]
        SP["SearchPalette"]
        Graph["GraphModal"]
    end
```

### Backend (Spring Boot)

```mermaid
graph TB
    subgraph "Controllers"
        PC["PageController"]
        TC["TablesController"]
        AC["AiController"]
        CC["CommentController"]
        SC["SearchController"]
        ColC["CollabController"]
    end

    subgraph "Services"
        PS["PageService"]
        LI["LinkIndexService"]
        TP["TablesProxyService"]
        AS["AiService"]
    end

    subgraph "Repositories"
        WPR["WikiPageRepository"]
        PLR["PageLinkRepository"]
        PVR["PageVersionRepository"]
        CR["CommentRepository"]
        CSR["CollabStateRepository"]
    end

    PC --> PS --> WPR
    PC --> LI --> PLR
    PS --> PVR
    TC --> TP
    AC --> AS
    CC --> CR
    ColC --> CSR
```

## Потоки данных

### Автосохранение

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant FE as React (TipTap)
    participant IDB as IndexedDB
    participant BE as Spring Boot
    participant DB as PostgreSQL

    U->>FE: Ввод текста
    FE->>IDB: Сохранить черновик (400ms debounce)
    alt Онлайн
        FE->>BE: PUT /api/pages/{id} (1.5s debounce)
        BE->>DB: UPDATE wiki_pages SET content=?, revision=revision+1
        alt revision совпадает
            BE-->>FE: 200 OK + new revision
            FE->>IDB: Удалить черновик
            FE->>IDB: Кэшировать страницу (cache-first)
        else revision конфликт
            BE-->>FE: 409 Conflict
            FE->>IDB: Сохранить conflict draft
            FE->>FE: Показать restore path пользователю
        end
    else Офлайн
        FE->>IDB: Добавить в sync queue
        Note over FE: Баннер «Нет сети»
    end
    Note over FE: При событии online → useOfflineSync → flush queue
    Note over FE: Индикация: ● → saving → saved
```

### Совместное редактирование (CRDT)

```mermaid
sequenceDiagram
    participant A as Пользователь A
    participant HP as Hocuspocus :1234
    participant B as Пользователь B

    A->>HP: WebSocket connect (room: wikilive-page-{id})
    B->>HP: WebSocket connect (room: wikilive-page-{id})
    HP-->>A: Awareness: B online (имя, цвет)
    HP-->>B: Awareness: A online (имя, цвет)
    A->>HP: Y.js update (набор текста)
    HP->>B: Y.js update (CRDT merge)
    B->>HP: Y.js update (набор текста)
    HP->>A: Y.js update (CRDT merge)
    HP->>HP: onStoreDocument() → PUT /api/collab/{docName} → PostgreSQL
    Note over A,B: Курсоры видны в реальном времени
    Note over HP: При restart → onLoadDocument() загружает Y.js doc из PostgreSQL через GET /api/collab/{docName}
```

### Вставка таблицы MWS

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant FE as React
    participant BE as Backend (BFF)
    participant MWS as MWS Tables API

    U->>FE: Slash-menu → «Таблица MWS»
    FE->>BE: GET /api/tables
    BE->>MWS: GET /spaces/{spaceId}/nodes
    MWS-->>BE: Список таблиц
    BE-->>FE: JSON таблиц
    FE->>U: Picker → выбор таблицы
    U->>FE: Выбрал таблицу X
    FE->>BE: GET /api/tables/{id}/views
    BE-->>FE: Список представлений (Grid, Gallery, Kanban, ...)
    U->>FE: Выбрал представление
    FE->>FE: Insert EmbeddedTable node (tableId + viewId + viewType)
    FE->>BE: GET /api/tables/{id}/records?viewId=...
    BE->>MWS: GET /datasheets/{id}/records
    MWS-->>BE: Данные строк
    BE-->>FE: JSON записей
    FE->>FE: Рендер MWS view + локальный displayMode
    FE->>U: Отображение в редакторе
```

### Поддержка представлений (View Types)

В `EmbeddedTable` разделены два уровня состояния:

- `viewType` — тип исходного MWS-представления, пришедший из picker/API
- `displayMode` — локальный режим отображения внутри wiki-блока

`displayMode` сохраняется в атрибутах TipTap-ноды и определяет визуальный рендеринг:

```
displayMode
  ├── "Grid"     → <table> с сортировкой, фильтрацией, inline-edit
  ├── "Gallery"  → CSS Grid карточек (заголовок + поля)
  ├── "Kanban"   → Доска: авто-группировка по категориальному полю
  ├── "Bar"      → bar-chart по категории и метрике
  ├── "Line"     → line-chart по категории и метрике
  ├── "Donut"    → donut-chart по категории и метрике
  └── (другое)   → fallback на Grid
```

Если в таблице нет явной числовой метрики, визуализации используют fallback `Количество записей` по категориям. Это позволяет строить графики даже на справочниках и статусных таблицах.

**Kanban — эвристика группировки:** функция `detectGroupColumn()` анализирует все столбцы и выбирает тот, у которого наименьшая доля уникальных значений (≥ 2 уникальных). Например, столбец «Статус» с 3 вариантами из 10 записей будет выбран для группировки.

### Inline-edit таблицы (персистентность)

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant FE as EmbeddedTableView
    participant BE as Backend (BFF)
    participant MWS as MWS Tables API

    U->>FE: Двойной клик по ячейке
    FE->>FE: Режим редактирования
    U->>FE: Ввод нового значения + Enter
    FE->>FE: Обновить локальный state
    FE->>BE: PUT /api/tables/{id}/rows/{recordId}
    BE->>MWS: PATCH /datasheets/{id}/records
    MWS-->>BE: 200 OK
    BE-->>FE: Подтверждение
```

### AI-ассистент (SSE streaming)

7 действий: `complete`, `summarize`, `rewrite`, `translate`, `from-table`, `explain`, `humanize`.

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant FE as AiPanel
    participant BE as AiController
    participant GPT as MWS GPT API

    U->>FE: Выделить текст → AI → «Суммаризировать»
    FE->>BE: POST /api/ai/stream {text, action: "summarize"}
    BE->>GPT: POST /chat/completions {stream: true}
    loop Streaming
        GPT-->>BE: data: {"choices":[{"delta":{"content":"..."}}]}
        BE-->>FE: SSE data: chunk
        FE->>FE: Append chunk + мигающий курсор ▌
    end
    GPT-->>BE: data: [DONE]
    BE-->>FE: event: done
    FE->>U: Кнопки «Вставить» / «Закрыть»
```

**Humanizer** (`action: "humanize"`) использует расширенный system prompt с 20+ правилами удаления AI-паттернов (inflated significance, promo language, weasel words, AI vocabulary markers, chat artifacts, fillers). Основан на методологии WikiProject AI Cleanup.

### Ссылки и обратные ссылки

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant FE as React
    participant BE as Backend
    participant DB as PostgreSQL

    U->>FE: Ввод [[ → автодополнение → выбор страницы
    FE->>FE: Вставить mark wikiLink(pageId)
    FE->>BE: PUT /api/pages/{id} (autosave)
    BE->>BE: LinkIndexService.reindexOutgoing()
    BE->>DB: DELETE page_links WHERE from=id
    BE->>DB: INSERT page_links (from, to)
    Note over U: Открыл целевую страницу
    FE->>BE: GET /api/pages/{targetId}/backlinks
    BE->>DB: SELECT * FROM page_links WHERE to=targetId
    BE-->>FE: Список источников
    FE->>U: Панель «Обратные ссылки»
```

## Offline-First и кэширование (IndexedDB)

```mermaid
graph LR
    subgraph "IndexedDB (idb-keyval)"
        D["Черновики<br/>wikilive:draft:{id}"]
        PC["Кэш страниц<br/>wikilive:page-cache:{id}"]
        PL["Кэш списка<br/>wikilive:page-list"]
        SQ["Sync Queue<br/>wikilive:sync-queue"]
    end

    subgraph "Загрузка (cache-first)"
        L1["1. Показать из кэша (мгновенно)"]
        L2["2. Запрос к серверу (фоново)"]
        L3["3. Обновить UI + кэш"]
    end

    subgraph "Offline sync"
        O1["Нет сети → запись в sync queue"]
        O2["Событие online → useOfflineSync"]
        O3["Flush queue → PUT /api/pages"]
    end

    PC --> L1
    L2 --> L3
    L3 --> PC
    O1 --> SQ
    SQ --> O2
    O2 --> O3
```

**Принципы:**
- **Cache-first загрузка:** страницы и список страниц сначала отображаются из IndexedDB (мгновенно), затем обновляются с сервера в фоне
- **Offline queue:** при потере сети правки накапливаются в `sync-queue`; при восстановлении `useOfflineSync` автоматически отправляет их на сервер
- **Дедупликация:** при повторных правках одной страницы в queue хранится только последняя версия
- **Конфликты:** если при sync сервер вернул `409 Conflict`, локальные правки сохраняются как recoverable conflict draft; UI показывает explicit restore path вместо silent discard
- **Разделение истины:** low-latency live state живёт в Y.js/Hocuspocus, durable revisioned state — в Postgres; автосохранение и collab persistence связывают эти два слоя

## Модель данных

```mermaid
erDiagram
    WIKI_PAGES {
        UUID id PK
        VARCHAR title
        JSONB content
        VARCHAR icon
        VARCHAR cover_type
        VARCHAR cover_value
        BOOLEAN is_favorite
        INTEGER revision
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    PAGE_VERSIONS {
        UUID id PK
        UUID page_id FK
        INTEGER revision
        VARCHAR title
        JSONB content
        TIMESTAMPTZ created_at
    }

    PAGE_LINKS {
        UUID id PK
        UUID from_page_id FK
        UUID to_page_id FK
    }

    COMMENTS {
        UUID id PK
        UUID page_id FK
        VARCHAR content
        INTEGER range_from
        INTEGER range_to
        BOOLEAN resolved
        VARCHAR author
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    WIKI_PAGES ||--o{ PAGE_VERSIONS : "snapshots"
    WIKI_PAGES ||--o{ PAGE_LINKS : "from"
    WIKI_PAGES ||--o{ PAGE_LINKS : "to"
    WIKI_PAGES ||--o{ COMMENTS : "comments"
```

## Стек технологий

| Слой | Технологии | Версии |
|------|-----------|--------|
| Frontend | React, TypeScript, Vite, TipTap 2, Y.js, idb-keyval | React 18.3, TS 5.6, Vite 5.4 |
| Backend | Spring Boot, Java, JPA / Hibernate, PostgreSQL | Spring Boot 3.3, Java 21, PG 16 |
| Collab | Node.js, @hocuspocus/server | Node 20, Hocuspocus 2.x |
| Infra | Docker Compose, Nginx (SPA + reverse proxy) | Docker 24+ |
| External | MWS Tables API, MWS GPT API | — |

## Ключевые архитектурные решения (ADR)

| # | Решение | Альтернативы | Обоснование |
|---|---------|-------------|-------------|
| ADR-001 | TipTap 2 (ProseMirror) | Slate.js, Lexical, Quill | Зрелая extensibility, нативная привязка к Y.js, NodeViews для custom-блоков, MIT |
| ADR-002 | Y.js + Hocuspocus (CRDT + disk-backed persistence) | ShareDB, Liveblocks, OT | Conflict-free без сервера координации, awareness API, быстрый live-sync и восстановление документа после restart collab |
| ADR-003 | Spring Boot 3 (Java 21) | Express, FastAPI | Рекомендованный стек задания, JPA для PostgreSQL, удобный BFF proxy |
| ADR-004 | BFF-прокси к MWS Tables с честной деградацией | Прямые запросы с фронта | Токены не утекают в браузер, мок-режим в dev, live discovery из Space и explicit fallback через configured catalog вместо silent demo substitution |
| ADR-005 | IndexedDB (idb-keyval) | localStorage, SessionStorage | Offline-first, нет лимита 5MB, асинхронные операции, cache-first + sync queue + recoverable conflict drafts |
| ADR-006 | CSS-переменные (Design Kit) | Tailwind, styled-components | Единый источник истины из Figma, без runtime зависимостей |
| ADR-007 | SSE для AI streaming | WebSocket, long polling | Стандарт HTTP, работает через Nginx, простой fallback |
| ADR-008 | Иерархия страниц в UI (parentId + sortIndex, native HTML5 DnD) | react-dnd/dnd-kit, жёсткая древовидная структура на бэке | Нулевая стоимость зависимостей; `parentId` + `sortIndex` даёт дешёвое переупорядочивание и unlimited-глубину без рекурсивных CTE, а цикл-проверка при move защищает от порчи дерева |
| ADR-009 | Reactive identity layer (`localStorage` + custom event + `storage` event) | React Context с провайдером поверх всего приложения, Zustand-store | Работает и в той же вкладке (custom event), и кросс-вкладочно (native `storage`), без глобального провайдера; `author` сохраняется в `SyncEntry` на момент оффлайн-правки и не перезаписывается при смене идентичности |
| ADR-010 | Публичные read-only ссылки через token-based resolver (без cookies) | Signed URLs, per-user ACL, всем выдавать JWT | Анонимный просмотр без логина, токен 128-bit URL-safe base64, ручной revoke + optional TTL, cascade cleanup при удалении страницы, публичный DTO без `Page.id`/`revision` истории — минимальная поверхность утечки |
| ADR-011 | CRDT snapshot = plain `byte[]` + `columnDefinition = "BYTEA"` (без `@Lob`) + пассивный health-endpoint | `@Lob byte[]` (LargeObject/OID), отдельная таблица `oid`-blob, внешнее хранилище файлов | `@Lob byte[]` в Hibernate 6 на Postgres биндится как OID (pg_largeobject), а колонка `bytea` → `SQLState 42804: "column is of type bytea but expression is of type bigint"` и 500 на каждом `onStoreDocument`. Plain `byte[]` биндится напрямую как `bytea` без второго round-trip за LO-handle. `/collab/health` отдаёт счётчики `store.ok/failed/consecutiveFailures`, UI поллит каждые 15 с и поднимает warning-баннер после 3 подряд ошибок — отказы видны, не глотаются тихо в логах. |
| ADR-012 | Live data bindings: inline TipTap-атом + batch-evaluator с TTL-кешем и client-side coalescing 50ms | Server-side template-rendering, Preview-server с HTML-кешем, каждая pill делает отдельный fetch | Inline-атом держит граммар (`{{table:id.agg(field) where filter}}`) в атрибутах ноды без парсинга при рендере, а значение считается на backend `POST /api/bindings/evaluate` — фронт не видит MWS-токенов и не тянет сырые записи. Client coalesce (50 ms) превращает N биндингов на странице в один HTTP-запрос; backend `CACHE_TTL = 10 s` поверх `TablesProxyService` схлопывает все биндинги одной таблицы в один upstream-call. Polling 30 с + evaluate-on-`visibilitychange` = "live" без WebSocket: расплатить за сложность ws-push имело бы смысл только при >>30 с SLA свежести, в хакатон-demo это избыточно. |
| ADR-013 | Natural-language `/ask` = LLM → **структурированный JSON-query** → in-memory фильтр `TableFilterUtil`, с тем же форматом filter/sort, что и ADR-012 | LLM пишет SQL/ORM-запрос и бэк его исполняет, RAG-over-rows с векторным поиском, function-calling с инструментами create/update | JSON-ответ LLM вольно структурирован (`{"filter":{"clauses":[…]},"sort":…,"limit":…}`), backend валидирует поля по схеме таблицы и операторы, **неизвестное поле → 200 OK с `ok:false`**, а не 500. AI никогда не выполняет произвольный код / SQL и ничего не пишет в Tables — risk-surface = чтение. Shared `TableFilterUtil` с live-bindings гарантирует одинаковую семантику фильтра между `{{binding}}` и `/ask`. LLM-selection таблицы через вторую дешёвую LLM-passку по каталогу (pick\_table) — когда юзер не выбрал таблицу сам. Two-step (pick table → generate query) дешевле, чем один большой prompt со всеми схемами, и позволяет отдельно логировать ошибки selection vs. generation. |
| ADR-014 | `/extract-tasks` = **двухфазный wizard** (LLM → suggestion list → пользователь редактирует → batch `/rows/batch`) + inline-mark `extractedTask` для трассировки источник → запись | Автосоздание строк сразу после LLM без review, отдельный endpoint на каждую строку, хранить связь «текст → recordId» в отдельной таблице `extraction_links` | Запись в MWS Tables — **destructive side-effect**, поэтому LLM-вывод обязательно показывается юзеру как черновик: поле-маппинг, title/assignee/dueDate, чекбоксы «создавать / нет». Только подтверждение отправляет batch в `POST /api/tables/{id}/rows/batch`, который под капотом вызывает один upstream-call MWS Tables (или mock). Field-resolver сперва применяет явные hints из запроса, потом синонимы (`title` ↔ `Задача/Title/Name/Задание`, `assignee` ↔ `Исполнитель/Owner/Responsible`, `due` ↔ `Дедлайн/Due date/Deadline`) и только как fallback берёт первое поле — это позволяет запускать `/extract-tasks` на любой таблице без ручной настройки. Связь «источник → запись» хранится в документе **в TipTap-mark'е**, а не в отдельной БД-таблице: mark несёт `tableId`/`recordId`/`title`, tooltip даёт навигацию, и `/rows/batch` остаётся stateless (нет риска дрейфа между БД и документом). Ошибочные пути (AI off, пустой ввод, LLM вернул не-JSON, таблица без title-поля) → `200 OK` + `ok:false` + `error`, как и в ADR-013. |
| ADR-015 | `/fact-check` = **LLM-линтер поверх снапшота таблиц** + inline-подсветка через ProseMirror **decorations** (не marks) | Хранить claims в отдельной таблице «verifications», подсвечивать marks'ом в документе, считать агрегаты сервером и скармливать LLM готовый diff | Fact-check — эфемерная валидация: её результат зависит от текущего состояния текста и таблиц одновременно, хранить его в документе или БД = почти сразу stale. Поэтому backend собирает **compact snapshot** (≤5 таблиц × ≤50 записей, pageText ≤6 КБ), даёт LLM строгий prompt («claim = дословная подстрока prose», «никаких subjective», «только проверяемые числа/даты/имена», «не придумывай tableId»), получает JSON `{issues:[…]}` и отдаёт фронту. Ошибочные пути (AI off, пустой ввод, нет таблиц, unknown tableId, invalid JSON) → `200 OK` + `ok:false` + `error`, как в ADR-013/ADR-014. На фронте подсветка — **ProseMirror DecorationSet**, а не TipTap-mark: decoration не сериализуется в сохранённый JSON и авто-маппится через `tr.mapping` при редактировании, так что устаревшее подчёркивание никогда не утекает в `POST /api/pages` и не переживает правку, на которую оно больше не ссылается. Сайдбар-панель собирает `pageText`/`embeddedTable` прямо из редактора и чистит подсветку на размонтировании — фронт stateless, backend stateless, trust-surface LLM = только чтение. |
| ADR-016 | Demo seed = **идемпотентный Node-скрипт** (`tools/seed-demo/seed.mjs`), работающий через публичные API (MWS Tables Fusion v1 + `POST /api/pages`), данные описаны декларативно в `schemas.mjs` / `rows.mjs` / `pages.mjs`, tableId подставляются в TipTap-документ через плейсхолдеры (`__TASKS_ID__`) и `.ids.json` | SQL-фикстуры в Postgres (обход TipTap-pipeline), ручная настройка через UI, commit готовых записей в репо как миграцию | Стенд надо восстанавливать за ≤30 секунд после любой репетиции — значит нужен **один идемпотентный вход**. Discovery по имени datasheet'а делает скрипт безопасно-повторяемым: первый запуск создаёт «Задачи спринта / Риски проекта / Состав команды», каждый последующий переиспользует их, чистит все records (`DELETE /datasheets/{id}/records`), заливает заново батчами по 10 и пересоздаёт демо-страницы. **Удаление datasheet'ов MWS Tables Fusion v1 API не поддерживает** (пробовали `DELETE /datasheets/{id}` и `DELETE /spaces/{id}/nodes/{id}` — оба 404), поэтому одноразовая очистка старых таблиц — ручная через UI MWS Tables, после чего скрипт полностью автономен. Seed-страницы используют `__TASKS_ID__`/`__RISKS_ID__`/`__TEAM_ID__` в TipTap-JSON, скрипт пишет реальные id в `.ids.json` и подменяет их deep-walk'ом перед `POST /api/pages` — это убирает ручную правку TipTap-дерева и делает seed-файлы человеко-читаемыми. Все заведомо-ложные утверждения («5 задач», «20 закрыто», «на Максе») в seed-странице `Спринт 1 · Статус` специально расходятся с данными — это демонстрационная поверхность для `/fact-check`. Ценится обратная совместимость: если MWS API в будущем добавит delete-datasheets, скрипт расширяется на одно условие без переписывания. |
| ADR-017 | Fact-check JSON resilience = **explicit `max_tokens=2000`** в `chatJson(…, maxTokens)` **+ forgiving stream-parser** `salvageIssuesArray` в `FactCheckService` | Переносить всю очистку в LLM-prompt, строго падать при обрезанном JSON («скажите пользователю переформулировать»), парсить regex'ом | 800-токенный бюджет `chatJson` рассчитан на узкий `/ask`-ответ (`{"filter":…}`); fact-check с 25 задачами легитимно генерирует 5-10 issue-объектов по 100-150 токенов каждый и упирается в лимит, LLM обрывает JSON посередине — юзер видит красный «AI вернул невалидный JSON» на ровном месте. Решение двухуровневое: (1) перегрузка `AiService.chatJson(system, user, maxTokens)` с дефолтом 800 для обратной совместимости, `FactCheckService` вызывает её с `AI_MAX_TOKENS=2000` — пропорционально `MAX_ISSUES=30`; (2) если AI всё-таки переполнил бюджет, `parseJsonForgiving` сначала пробует строгий `readTree` на `{…}`-спане, а при падении — открывает `JsonFactory.createParser` на подстроке после `"issues":[`, читает объекты потоково и останавливается на первом `Exception` в `nextToken()`/`readTree()`. То есть даже обрезанный на 7-м объекте ответ даёт 6 валидных findings, а не нулевой error-state. Критично для демо: **запас прочности** (`max_tokens`) покрывает ожидаемый случай, а **recovery path** покрывает хвост длинного распределения без риска 500-ок. Юнит-тесты: `recoversIssuesFromTruncatedJson` (2 complete + 1 cut), `recoversFromFencedTruncatedJson` (markdown fence + truncation), `passesLargerMaxTokensBudgetToAi` (верификация бюджета). |
| ADR-018 | Daily Digest = **`POST /api/ai/digest`** с трёхсекционным контрактом (`changed` / `needsAttention` / `recommendations`), снапшот строится через **shared `TableSnapshotUtil`** (вытащен из `FactCheckService`), LLM отвечает JSON-объектом с тремя массивами, **forgiving stream-parser `salvageArrays`** + `max_tokens=2200` покрывают обрыв бюджета, результат вставляется в документ как TipTap-блок (h2 заголовок + три h3 + `bulletList`) через `ed.chain().insertContent(nodes)` | Embeddings-поверх-истории таблиц, diff-over-time с хранением снапшотов в Postgres, Markdown-output из LLM с парсингом на фронте, отдельный per-table digest | Дайджест — эфемерный сервис «открыл страницу → ⚡ → получил три коротких списка → вставил в документ». Его нельзя кэшировать надолго (данные таблиц живые, страницы набор таблиц меняется), и тащить для него отдельную БД-инфраструктуру избыточно. Три паралельных массива — минимальный контракт, который одновременно (а) даёт юзеру структурированный обзор, (б) позволяет сгенерить вставляемый блок детерминированно, и (в) помещается в `max_tokens=2200` для типичного набора из 3 таблиц × 30 записей. Shared `TableSnapshotUtil` (общий с `FactCheckService`) гарантирует одинаковую сериализацию полей (`jsonToPlain` для мультиселекта/attachments) между fact-check и digest, так что prompt-контракт «records = list of objects» не плывёт между фичами. Forgiving parser из ADR-017 перенесён и обобщён: `salvageStringArray` открывает `JsonFactory.createParser` на подстроке после `"<key>":[` для каждого из трёх массивов независимо, так что обрыв в середине одного массива не убивает два других. Few-shot пример в system-prompt («В работе 5 задач, 2 из них P0») учит модель использовать **агрегаты** вместо перечисления recordId — без этого MWS GPT вываливал один гигантский bullet с 14 названиями и упирался в лимит даже на 2200 токенах. Ошибочные пути (AI off, нет таблиц, unknown tableId, пустой ответ, upstream 502) → `200 OK` + `ok:false` + `error`, единый контракт со всеми AI-сервисами. Инсерт в редактор — одна `insertContent` команда с заранее собранным TipTap-JSON (paragraph + headings + bulletLists), чтобы результат был частью undo-стека и корректно синхронизировался через Y.js без отдельного протокола. Юнит-тесты (12): happy path, markdown fence, clamp/trim, AI off, null-request, unknown tableId, invalid JSON, salvage from truncated JSON, empty response, upstream failure, max_tokens verification, time-window hint propagation. |
| ADR-019 | C2-lite presence поверх embedded-таблиц = **расширение Y.js awareness** ключом `cellFocus:{tableId,recordId,fieldId}`, прокинутым в NodeView через **отдельный TipTap-extension `CollabPresence`** (хранит `HocuspocusProvider` и `CollabUser` в `editor.storage.collabPresence`), peer-овые фокусы рендерятся в `EmbeddedTableView` как `inset box-shadow` цвета автора + dot-аватар с инициалом в углу ячейки + tooltip `«{name} редактирует эту ячейку»` | Полный C2 с CRDT-слиянием ячеек (Yjs Y.Map per record × field), отдельный WebSocket-канал для presence, дёргать `provider` через React-context / глобальный store, хранить focus в собственной таблице presence | «Видно, кто редактирует» — единственный дешёвый сигнал живой командной работы для демо, при этом полноценный Yjs-CRDT поверх MWS Tables требует обратной синхронизации и ломает идемпотентный seed (ADR-016). Awareness в Hocuspocus уже передаёт cursor + user → добавить одно поле `cellFocus` стоит 0 сетевой инфраструктуры и 0 миграций. Отдельный extension `CollabPresence` нужен, потому что `NodeView` (`EmbeddedTableView`) работает изолированно от React-дерева и не видит hook-ов `useWikiCollab`; прокидывать provider через options каждого node'а хрупко — а `editor.storage.<name>` официально безопасен и работает через все TipTap-версии. Extension сам очищает `cellFocus = null` в `onDestroy`, чтобы после route-change / unmount не остался «призрак» правящего юзера. В UI выбран `inset box-shadow` вместо border'а, чтобы не ломать фиксированные ширины колонок в Grid. Dot-аватар 14×14 в углу ячейки = минимальная визуальная якорь-точка, которая читается даже когда ячейка узкая и её содержимое не влезает. Никаких таймаутов и lease'ов на cellFocus нет: awareness сам выдаёт disconnect через heartbeat Hocuspocus'а (~30 секунд), этого достаточно для демо-сценария «второе окно закрыли». Если в будущем потребуется полноценный cell-lock, слой расширяется до `cellLock:{ts,owner}` без смены контракта на клиентах. |

## Публичный доступ (Share links)

С A3 в WikiLive появился публичный read-only доступ к странице по ссылке
(`/share/{token}`). Механизм задуман как способ показать страницу жюри,
коллегам или клиенту без заведения им учётки.

### Модель

```
share_links
  id              uuid PK
  page_id         uuid FK → wiki_pages(id)
  token           varchar(64) UNIQUE   -- 16 байт энтропии, URL-safe base64
  name            varchar(200)        -- опционально, «для жюри»
  created_by      varchar(100)        -- ник автора ссылки
  created_at      timestamptz
  expires_at      timestamptz NULL    -- опциональный TTL
  revoked_at      timestamptz NULL    -- ручной отзыв
```

- Токены генерируются `SecureRandom` + `Base64.getUrlEncoder().withoutPadding()`,
  проверка уникальности через `UNIQUE (token)` + retry.
- Максимум 50 активных ссылок на страницу — защита от случайного замусоривания.
- Активность ссылки определяется `isActive(now)`: ни `revoked_at`, ни
  `expires_at < now`.

### API

| Метод | Путь | Доступ | Назначение |
|-------|------|--------|------------|
| `POST` | `/api/pages/{pageId}/shares` | владелец страницы | создать новую ссылку |
| `GET` | `/api/pages/{pageId}/shares` | владелец страницы | список всех ссылок страницы |
| `DELETE` | `/api/pages/{pageId}/shares/{token}` | владелец страницы | ручной revoke |
| `GET` | `/api/share/{token}` | **публично, без auth** | получить содержимое страницы |

Публичный endpoint возвращает минимальный DTO (`PublicSharedPageResponse`):
только `title`, `icon`, `cover*`, `content`, `revision`, `updatedAt` +
метаданные ссылки (`sharedBy`, `shareName`, `sharedAt`, `expiresAt`).
Внутренние `page.id`, история версий, список коллабораторов — **не экспонируются**.

### Поведение при ошибках

- `404` — токен никогда не существовал или страница удалена
- `410 Gone` — ссылка отозвана или истёк `expires_at`

Фронтенд (`SharedPageView`) различает эти состояния и показывает
осмысленные русскоязычные экраны «Ссылка не найдена» / «Ссылка больше
недоступна».

### Целостность

При удалении страницы (`PageService.delete`) сперва удаляются все
связанные `share_links` через `ShareLinkRepository.deleteByPageId`,
поэтому токенов-сирот не остаётся. Иерархическое удаление в `delete`
делает это для всей вырезаемой ветки.

### Read-only рендер

`SharedPageView` конфигурирует TipTap с `editable: false`, а кастомный
node view `EmbeddedTableView` проверяет `editor?.isEditable` в
`startEdit`, так что inline-edit ячеек MWS Tables выключен. Главная
страница (`App.tsx`) при `location.pathname.startsWith('/share/')`
монтирует только `SharedPageView` — без сайдбара, топбара, модалей
онбординга и всего остального UI-шума.

## Аутентификация и идентификация пользователей

### Текущее состояние (хакатон — локальный режим)

В текущей версии аутентификация **не реализована намеренно**: проект разворачивается
локально через Docker Compose, каждый инстанс обслуживает одного пользователя.
Общий API-токен MWS Tables хранится в `.env` на бэкенде и используется для
всех запросов к MWS Tables / GPT.

Коллаборативное редактирование (Y.js) использует случайный идентификатор
из `sessionStorage` только для отображения курсоров — он не сохраняется
в базу и не влияет на авторство.

### План реализации при развёртывании на сервере

При переходе к серверному деплою (один инстанс на команду/организацию)
необходимо добавить идентификацию пользователей. Рекомендуемый подход
на основе персональных MWS-токенов:

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant FE as Frontend
    participant BE as Backend
    participant MWS as MWS Tables API

    U->>FE: Ввод персонального MWS API-токена + имя
    FE->>BE: POST /api/auth/login {token, displayName}
    BE->>MWS: GET /fusion/v1/spaces (Authorization: Bearer <user-token>)
    MWS-->>BE: 200 OK — список пространств пользователя
    BE->>BE: Проверить наличие целевого spaceId в списке
    alt Пространство найдено
        BE-->>FE: 200 OK + session cookie / JWT
        Note over FE: Сохранить сессию, показать редактор
    else Нет доступа
        BE-->>FE: 403 Forbidden
    end
```

**Что нужно доработать:**

| Компонент | Изменение |
|-----------|-----------|
| **Модель `WikiPage`** | Добавить поля `created_by`, `updated_by` (VARCHAR) |
| **Модель `PageVersion`** | Добавить поле `edited_by` (VARCHAR) |
| **Backend** | Эндпоинт `POST /api/auth/login` — верификация токена через MWS API |
| **Backend** | Фильтр/интерсептор для извлечения пользователя из сессии |
| **Frontend** | Экран входа (ввод MWS-токена + имя); хранение сессии |
| **Frontend** | Передача имени пользователя в Y.js awareness вместо случайного |
| **UI** | Отображение автора в списке страниц, истории версий, комментариях |

**Почему MWS-токен:** каждый участник пространства MWS Tables имеет
уникальный API-токен (раздел «Мои настройки → Разработчик»). Через
`GET /fusion/v1/spaces` можно проверить, имеет ли владелец токена доступ
к целевому пространству. Эндпоинт `GET /user/me` для получения профиля
на `tables.mws.ru` недоступен — поэтому имя вводится вручную.

## Безопасность

- Токены MWS Tables и GPT хранятся только на сервере (env), не передаются клиенту
- BFF-прокси: клиент не знает о внешних API
- CORS настроен на разрешённые origin
- JPA auto-DDL только в dev-режиме (для prod: Flyway/Liquibase)
