# WikiLive — REST API Reference

**Base URL:** `http://localhost:3000/api`
**Content-Type:** `application/json`

---

## Страницы

### `GET /api/pages`

Список всех страниц.

**Response:**
```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "title": "Мой проект",
    "icon": "🚀",
    "favorite": true,
    "revision": 5,
    "updatedAt": "2026-04-11T12:00:00Z"
  }
]
```

### `POST /api/pages`

Создать новую страницу.

**Request:**
```json
{ "title": "Новая страница" }
```

**Response:** `201` — объект Page (с `id`, `content`, `revision: 1`).

### `GET /api/pages/{id}`

Получить страницу по ID.

**Response:**
```json
{
  "id": "...",
  "title": "Мой проект",
  "content": "{\"type\":\"doc\",\"content\":[...]}",
  "icon": "🚀",
  "coverType": "gradient",
  "coverValue": "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
  "favorite": true,
  "revision": 5,
  "createdAt": "2026-04-10T10:00:00Z",
  "updatedAt": "2026-04-11T12:00:00Z"
}
```

`content` — сериализованный JSON документа TipTap (ProseMirror).

### `PUT /api/pages/{id}`

Обновить содержимое страницы. Используется optimistic locking.

**Request:**
```json
{
  "title": "Обновлённый заголовок",
  "content": "{\"type\":\"doc\",\"content\":[...]}",
  "expectedRevision": 5
}
```

**Response:** `200` — обновлённый объект Page (с `revision: 6`).

**Ошибки:**
- `409 Conflict` — revision не совпадает. Клиент не должен silently discard-ить локальные правки: текущая реализация сохраняет conflict draft и предлагает restore path.

### `DELETE /api/pages/{id}`

Удалить страницу и все связанные данные (links, versions).

**Response:** `204 No Content`

### `PATCH /api/pages/{id}/meta`

Обновить метаданные страницы (без изменения content/revision).

**Request:**
```json
{
  "icon": "📊",
  "coverType": "gradient",
  "coverValue": "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
  "favorite": true
}
```

Все поля опциональны — передаются только изменяемые.

---

## Версии

### `GET /api/pages/{id}/versions`

Список версий страницы (от новых к старым).

**Response:**
```json
[
  { "id": "...", "revision": 5, "title": "Мой проект", "createdAt": "..." },
  { "id": "...", "revision": 4, "title": "Мой проект", "createdAt": "..." }
]
```

### `GET /api/pages/{id}/versions/{revision}`

Конкретная версия.

**Response:**
```json
{
  "id": "...",
  "pageId": "...",
  "revision": 4,
  "title": "Мой проект",
  "content": "{...}",
  "createdAt": "..."
}
```

### `POST /api/pages/{id}/versions/{revision}/restore`

Откатить страницу к указанной версии. Создаётся новый snapshot с увеличенным revision.

**Response:** `200` — обновлённый объект Page.

---

## Обратные ссылки и граф

### `GET /api/pages/{id}/backlinks`

Страницы, которые ссылаются на данную.

**Response:**
```json
[
  { "id": "...", "title": "Спринт Q2", "revision": 3, "updatedAt": "..." }
]
```

### `GET /api/graph`

Граф знаний — все узлы и рёбра для визуализации.

**Response:**
```json
{
  "nodes": [
    { "id": "...", "title": "Мой проект", "linkCount": 4 }
  ],
  "edges": [
    { "from": "...", "to": "..." }
  ]
}
```

---

## Комментарии

### `GET /api/pages/{pageId}/comments`

Список комментариев страницы (от новых к старым).

**Response:**
```json
[
  {
    "id": "...",
    "pageId": "...",
    "content": "Нужно уточнить формулировку",
    "rangeFrom": 42,
    "rangeTo": 67,
    "resolved": false,
    "author": "Вадим",
    "createdAt": "...",
    "updatedAt": "..."
  }
]
```

### `POST /api/pages/{pageId}/comments`

Создать комментарий.

**Request:**
```json
{
  "content": "Текст комментария",
  "rangeFrom": 42,
  "rangeTo": 67,
  "author": "Вадим"
}
```

### `PATCH /api/pages/{pageId}/comments/{cid}/resolve`

Toggle resolve/unresolve.

Комментарий ищется в рамках конкретного `pageId`. Если `cid` не принадлежит странице, возвращается `404`.

### `PUT /api/pages/{pageId}/comments/{cid}`

Обновить текст комментария.

**Request:**
```json
{
  "content": "Уточнил формулировку",
  "rangeFrom": 42,
  "rangeTo": 67,
  "author": "Вадим"
}
```

### `DELETE /api/pages/{pageId}/comments/{cid}`

Удалить комментарий.

Комментарий удаляется только если найден в рамках указанной страницы, иначе возвращается `404`.

---

## Публичные ссылки (Share links)

Позволяют расшарить страницу в режиме только для чтения по токену.
Anonymous-endpoint `GET /api/share/{token}` не требует авторизации;
остальные — для владельца страницы.

### `POST /api/pages/{pageId}/shares`

Создать новую публичную ссылку на страницу. Возвращается токен —
**показывается владельцу только один раз** (в дальнейшем лучше
предоставлять готовый URL).

**Request body** (все поля опциональны):

```json
{
  "name": "Для жюри",
  "createdBy": "Алиса",
  "expiresAt": "2026-04-26T12:00:00Z"
}
```

**Response 200:**

```json
{
  "id": "c9f5…",
  "pageId": "037a…",
  "token": "Jcma5oPOnI9Kxnsl3kRkKA",
  "name": "Для жюри",
  "createdBy": "Алиса",
  "createdAt": "2026-04-19T12:00:00Z",
  "expiresAt": "2026-04-26T12:00:00Z",
  "revokedAt": null,
  "active": true
}
```

Ошибки:
- `400` — `expiresAt` в прошлом;
- `404` — страница не найдена;
- `409` — превышен лимит активных ссылок (50 на страницу).

### `GET /api/pages/{pageId}/shares`

Список всех ссылок страницы (активных и нет), отсортирован по
`createdAt DESC`.

### `DELETE /api/pages/{pageId}/shares/{token}`

Ручной revoke: выставляет `revokedAt = now()`. Идемпотентно — повторный
вызов возвращает `204` и не падает. Возвращает `404`, если токен
принадлежит другой странице.

### `GET /api/share/{token}` (публично, без auth)

Разрешает токен и возвращает минимальный DTO страницы для read-only
просмотра:

```json
{
  "pageId": "037a…",
  "title": "Демо: публичный доступ",
  "icon": null,
  "coverType": null,
  "coverValue": null,
  "content": "{\"type\":\"doc\",\"content\":[…]}",
  "revision": 2,
  "updatedAt": "2026-04-19T12:55:00Z",
  "sharedBy": "Участник 2400",
  "shareName": "Для жюри",
  "sharedAt": "2026-04-19T12:54:00Z",
  "expiresAt": "2026-04-20T12:54:00Z"
}
```

Ошибки:
- `404` — токен никогда не существовал или страница удалена (cascade cleanup);
- `410 Gone` — ссылка отозвана или истёк `expiresAt`.

Фронтенд в `SharedPageView` различает `404`/`410` и показывает два
разных экрана. Ответ **не содержит** внутренний `id` версий, список
коллабораторов, историю, черновики или author-поля коммитов.

## MWS Tables (BFF Proxy)

Все запросы к MWS Tables проксируются через бэкенд. Токен не передаётся клиенту.

### `GET /api/tables`

Список таблиц пространства.

Поведение:
- `MOCK_TABLES=true` или пустой токен → демо-данные;
- если задан `MWS_SPACE_ID` → live discovery через `GET /spaces/{spaceId}/nodes`;
- если discovery недоступен, используется только явно заданный `MWS_TABLE_CATALOG`;
- если `MOCK_TABLES=false`, discovery упал и fallback не задан, endpoint возвращает ошибку, а не подменяет ответ демо-каталогом.

**Response:**
```json
[
  { "id": "dstmVPNVRPUMMTpZnz", "name": "Задачи проекта WikiLive" },
  { "id": "dstEpXYpnbvX18mJy9", "name": "Новая таблица" }
]
```

### `GET /api/tables/{id}/records`

Записи таблицы.

**Query params:**
- `viewId` — ID представления (опционально)
- `pageSize` — количество записей (по умолчанию 50, макс 1000)

**Response:** Проксируется JSON от MWS Tables API.

### `GET /api/tables/{id}/fields`

Схема полей таблицы.

**Response:**
```json
{
  "data": {
    "fields": [
      { "id": "fld...", "name": "Задача", "type": "SingleText", "editable": true },
      { "id": "fld...", "name": "Статус", "type": "SingleSelect", "editable": true }
    ]
  }
}
```

### `GET /api/tables/{id}/views`

Доступные представления таблицы (Grid, Kanban и т.д.).

**Response:**
```json
{
  "data": {
    "views": [
      { "id": "viw...", "name": "Таблица", "type": "Grid" },
      { "id": "viw...", "name": "Kanban", "type": "Kanban" }
    ]
  }
}
```

### `PUT /api/tables/{id}/rows/{recordId}`

Обновить значения полей записи. Проксирует PATCH к MWS Tables API.

**Request:**
```json
{ "Задача": "Обновлённое название" }
```

---

## AI (MWS GPT)

### `GET /api/ai/status`

**Response:** `{ "enabled": true }`

### `POST /api/ai/stream`

SSE (Server-Sent Events) — ответ AI стримится посимвольно.

**Request:**
```json
{
  "text": "Текст для обработки",
  "action": "summarize"
}
```

**Доступные actions:** `complete`, `summarize`, `rewrite`, `translate`, `from-table`, `explain`, `humanize`

**Response:** `text/event-stream`
```
data:Краткое
data: содержание
data: текста
data:...
event:done
data:[DONE]
```

### `POST /api/ai/{action}`

Синхронный вариант (без стриминга). Actions: `complete`, `summarize`, `rewrite`, `translate`, `from-table`, `explain`, `humanize`.

**Response:** `{ "result": "Текст ответа AI" }`

---

## Поиск

### `GET /api/search?q={query}`

Полнотекстовый поиск по заголовкам и содержимому страниц.

**Response:** массив `PageSummary`.

---

## Мониторинг

### `GET /actuator/health`

Healthcheck бэкенда и PostgreSQL.

### `GET http://localhost:1234/health`

Healthcheck collab-сервиса.

**Response:**
```json
{
  "status": "UP",
  "components": {
    "db": { "status": "UP", "details": { "database": "PostgreSQL" } },
    "diskSpace": { "status": "UP" }
  }
}
```
