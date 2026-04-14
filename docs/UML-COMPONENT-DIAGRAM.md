# WikiLive — UML Component Diagram

Компонентная схема редактора и интеграций с API MWS Tables.

## Диаграмма компонентов

![WikiLive — диаграмма компонентов редактора и интеграций с MWS Tables](./UMLdiagram.png)

## Что показывает диаграмма

### Слой «Браузер / React SPA»

- **App Shell** — маршрутизация, sidebar, палитра поиска, граф знаний
- **Редактор страницы (PageEditor)** — TipTap / ProseMirror Core, Slash Commands (24 команды), EmbeddedTableView (6 визуализаций), AiPanel (SSE + multi-turn), CommentsPanel, VersionsPanel
- **Offline layer** — `useOfflineSync` + `draftStore` (IndexedDB): локальные черновики, очередь синхронизации, conflict draft recovery
- **Y.js Client + HocuspocusProvider** — CRDT-клиент для совместного редактирования
- **api.ts REST client** — все HTTP-запросы к backend через same-origin Nginx

### Frontend Nginx (:3000)

Reverse proxy: `/api` → backend, `/collab` → collab. Обеспечивает same-origin доступ и для REST, и для WebSocket.

### Live Collaboration — Hocuspocus (:1234)

Stateless WebSocket + CRDT сервер. Не хранит состояние на диске — загружает/сохраняет CRDT через REST-вызовы к `CollabController` бэкенда (`GET/PUT/DELETE /api/collab/{docName}`).

### Spring Boot Backend (:8080)

Три слоя:

| Слой | Компоненты |
|------|-----------|
| **Контроллеры** | `PageController`, `CommentController`, `TablesController`, `CollabController`, `AiController`, `SearchController` |
| **Сервисы** | `PageService`, `TablesProxyService`, `AiService`, `LinkIndexService` (индексация backlinks, инвалидация collab state при restoreVersion) |
| **Репозитории** | `WikiPageRepository`, `PageVersionRepository`, `CommentRepository`, `PageLinkRepository`, `CollabStateRepository` |

### PostgreSQL (:5432) — единый durable state

Единый источник правды (SSOT): `wiki_pages`, `page_versions`, `comments`, `page_links`, `collab_states` (Y.js CRDT). Нет «двойного хранилища».

### Внешние API

- **MWS Tables API** (`tables.mws.ru`) — HTTPS REST, Bearer-токен остаётся на сервере (BFF-изоляция)
- **MWS GPT API** (`api.gpt.mws.ru`) — HTTPS / SSE streaming

## Ключевые архитектурные решения

1. **Unified persistence:** Y.js CRDT и wiki-контент живут в одной БД — атомарные операции (удаление страницы удаляет и CRDT-state).
2. **Stateless collab:** Hocuspocus не привязан к хосту/volume — горизонтально масштабируем.
3. **BFF-изоляция:** API-токены MWS (Tables + GPT) не покидают backend.
4. **Graceful degradation:** без GPT-ключа AI выключается, редактор работает полноценно.
5. **Offline-first:** IndexedDB cache-first + sync queue + conflict draft recovery.
6. **Backlinks как сервис:** `LinkIndexService` разбирает wikiLink и JSON-страницы, обновляет индекс связей между страницами.
