# WikiLive

**Wiki-редактор для MWS Tables** — страницы как узлы знаний, таблицы как живые данные, real-time совместное редактирование.

> Команда: **Белгородский кампус Школа 21**
> Хакатон MWS Tables, апрель 2026

---

## Быстрый старт

```bash
git clone <repo-url> && cd wikilive
cp .env.example .env        # указать MWS_TABLES_TOKEN, MWS_SPACE_ID, MWS_GPT_API_KEY
docker compose up --build
```

Приложение доступно по адресу **http://localhost:3000**. Одна команда поднимает все 4 сервиса: PostgreSQL, Spring Boot API, Hocuspocus (collab), React SPA (Nginx).

---

## О проекте

WikiLive решает проблему разрозненных корпоративных знаний. Вместо отдельных документов и отдельных таблиц — единое пространство, где:

- **Страницы связаны** между собой через wiki-ссылки (`[[Название]]`) и обратные ссылки
- **Таблицы MWS Tables встроены** прямо в текст как живые блоки с сортировкой, фильтрацией и inline-редактированием
- **Несколько человек** могут одновременно редактировать одну страницу (CRDT, курсоры в реальном времени)
- **AI-ассистент** помогает писать, суммаризировать и анализировать данные таблиц

---

## Архитектура

```
┌──────────────────────────────────────────────────────────────┐
│                       Docker Compose                         │
│                                                              │
│  ┌──────────────┐   ┌───────────────┐   ┌────────────────┐  │
│  │  React SPA   │   │  Spring Boot  │   │  Hocuspocus    │  │
│  │  TipTap 2    │──▶│  REST API     │   │  Y.js CRDT     │  │
│  │  Nginx :3000 │   │  BFF proxy    │   │  WebSocket     │  │
│  └──────┬───────┘   │  :8080        │   │  :1234         │  │
│         │           └───────┬───────┘   └────────────────┘  │
│         │ WebSocket         │                                │
│         └───────────────┐   │                                │
│                         │   ▼                                │
│                      ┌──┴──────────┐                         │
│                      │ PostgreSQL  │                         │
│                      │ :5432       │                         │
│                      └─────────────┘                         │
└──────────────────────────────────────────────────────────────┘
                              │
                              ▼ BFF Proxy (Bearer token на сервере)
                    ┌─────────────────────┐
                    │  MWS Tables API     │
                    │  tables.mws.ru      │
                    └─────────────────────┘
                    ┌─────────────────────┐
                    │  MWS GPT API        │
                    │  api.gpt.mws.ru     │
                    └─────────────────────┘
```

| Сервис | Порт | Технологии | Назначение |
|--------|------|------------|------------|
| `frontend` | 3000 | React 18, TypeScript, Vite, TipTap 2, Y.js | SPA + Nginx reverse proxy |
| `backend` | 8080 | Spring Boot 3.3, Java 21, JPA, PostgreSQL | REST API, BFF к MWS Tables/GPT |
| `collab` | 1234 | Node.js 20, Hocuspocus | WebSocket CRDT-сервер с файловой persistence |
| `db` | 5432 | PostgreSQL 16 | Хранение страниц, версий, ссылок, комментариев |

Подробнее: [docs/architecture.md](./docs/architecture.md)

---

## Функциональность

### Критерий 1: Обязательная функциональность (M1–M8)

| ID | Фича | Реализация |
|----|-------|-----------|
| M1 | Вставка таблицы MWS в страницу | Slash `/table` → picker таблиц и views → `EmbeddedTable` TipTap node |
| M2 | In-line автосохранение | Debounce 1.5 сек, индикация dirty → saving → saved |
| M3 | Локальный кэш (IndexedDB) | Offline-first: cache-first загрузка, sync queue, `idb-keyval`, recoverable draft/conflict restore |
| M4 | Синхронизация с бэкендом | PUT + optimistic locking (revision), offline queue → auto-flush, конфликты не стирают локальные правки |
| M5 | Обратные ссылки (backlinks) | `LinkIndexService` + панель в sidebar |
| M6 | Slash-menu | `/` → 20+ команд с фильтрацией: заголовки, списки, callout, код, таблица, AI |
| M7 | Горячие клавиши | `Cmd+S/K/P/B/I/U/E`, `Cmd+Shift+H`, `Cmd+?`, `Tab` |
| M8 | Совместное редактирование | Y.js + Hocuspocus CRDT, цветные курсоры, awareness, persistence после рестарта collab-контейнера |

### Критерий 2: Интеграция MWS Tables (I1–I8)

| ID | Фича | Реализация |
|----|-------|-----------|
| I1 | Живая таблица | Auto-refresh on focus (15 сек), кнопка «Обновить» |
| I2 | Сортировка | Клик по заголовку → asc/desc/off, числовая и строковая |
| I3 | Inline-edit | Двойной клик → edit → `PUT /api/tables/{id}/rows/{rowId}` → MWS Tables API |
| I4 | Выбор представления и визуализации | Двухшаговый picker: таблица → MWS view. В статье доступны режимы: **Таблица**, **Карточки**, **Канбан**, **Столбцы**, **Линия**, **Кольцо** |
| I5 | Множественные таблицы | Несколько `EmbeddedTable` нод на одной странице |
| I6 | Фильтрация | ПКМ на заголовке → текстовый фильтр по столбцу |
| I7 | Metadata footer | Количество строк, время обновления, view ID, имя таблицы |
| I8 | BFF-прокси | 6 endpoints: list, records, fields, views, update row; авто-обнаружение из Space |

#### Таблицы в пространстве MWS Tables

В рабочем пространстве созданы 4 таблицы для демонстрации интеграции:

| Таблица | Записей | Назначение |
|---------|---------|------------|
| Задачи проекта WikiLive | 10 | Статусы и прогресс задач (Kanban-представление) |
| Use Cases WikiLive | 27 | Реестр сценариев использования с категориями и приоритетами |
| Функциональность WikiLive | 28 | Перечень фич по критериям (M/I/U/X) с ответственными |
| Технологический стек WikiLive | 16 | Технологии по слоям (Frontend/Backend/Infra/Integration/DevOps) |

### Критерий 3: UX и Design Kit (U1–U13)

| ID | Фича | Реализация |
|----|-------|-----------|
| U1 | Design Kit токены | CSS-переменные из Figma (MTS Wide/Compact, #FF0032 accent) |
| U2 | Sidebar | Дерево страниц, избранное, недавние |
| U3 | Breadcrumbs | Навигационная цепочка |
| U4 | Skeleton loading | Все компоненты: страницы, таблицы, модалки |
| U5 | Empty states | Пустой список, нет backlinks, welcome page |
| U6 | Drag & drop | GlobalDragHandle для блоков |
| U7 | Bubble menu | B, I, U, S, Highlight, Code, Link, Comment, AI Rewrite |
| U8 | Cmd+Shift+P поиск | Палитра команд: страницы + таблицы + actions |
| U9 | Индикация | Автосохранение, collab статус, peer аватарки |
| U10 | Responsive | Сворачиваемый sidebar |
| U11 | Анимации | fade-in, skeleton pulse, modal transitions |
| U12 | Keyboard-first | Help overlay `Cmd+?` |
| U13 | Title sync | `● Unsaved · WikiLive` в заголовке вкладки |

### Критерий 4: Дополнительный функционал (X1–X11)

| ID | Фича | Реализация |
|----|-------|-----------|
| X1 | Версионирование | Авто-snapshot при каждом PUT, restore, **visual word-diff** |
| X2 | Комментарии | CRUD API, sidebar panel, resolve/unresolve, быстрый коммент из bubble menu |
| X3 | Граф знаний | `react-force-graph-2d`, hover preview, click navigate |
| X4 | AI-ассистент | 7 операций через MWS GPT (+ **Humanizer**), **SSE streaming**, slash + bubble интеграция |
| X5 | Поиск | Fulltext API, Cmd+Shift+P палитра (страницы, таблицы, команды) |
| X6 | Шаблоны | 4 шаблона: Meeting Notes, How-To, Project Brief, Table Report |
| X7 | Table of Contents | Автогенерация из заголовков |
| X8 | Экспорт | Markdown (download + clipboard) + **PDF** (print-to-PDF) |
| X9 | Избранное | Star toggle, секция в sidebar |
| X10 | Обложка | Gradient cover + emoji icon picker |
| X11 | @Mentions | TipTap Mention extension, autocomplete по страницам |
| — | Callout-блоки | 4 типа (info, warning, success, error) через slash-menu |

Полный список с описанием реализации: [docs/FEATURES.md](./docs/FEATURES.md)

Smoke-прогон перед демо: [docs/SMOKE-CHECKLIST.md](./docs/SMOKE-CHECKLIST.md)

Полный реестр пользовательских сценариев: [docs/USE-CASE-INVENTORY.md](./docs/USE-CASE-INVENTORY.md)

Подробный пакет ручного тестирования для команды: [docs/MANUAL-TEST-SUITE.md](./docs/MANUAL-TEST-SUITE.md)

Отдельная UML component diagram для сдачи: [docs/UML-COMPONENT-DIAGRAM.md](./docs/UML-COMPONENT-DIAGRAM.md)

---

## API

Полная документация: [docs/API.md](./docs/API.md)

```
# Страницы
GET    /api/pages                          — список страниц
POST   /api/pages                          — создать страницу
GET    /api/pages/{id}                     — получить страницу
PUT    /api/pages/{id}                     — обновить (с revision)
DELETE /api/pages/{id}                     — удалить
PATCH  /api/pages/{id}/meta               — обновить мета (icon, cover, favorite)

# Версии
GET    /api/pages/{id}/versions            — история версий
GET    /api/pages/{id}/versions/{rev}      — конкретная версия
POST   /api/pages/{id}/versions/{rev}/restore — откатить

# Связи
GET    /api/pages/{id}/backlinks           — обратные ссылки
GET    /api/graph                          — граф знаний (nodes + edges)

# Комментарии
GET    /api/pages/{id}/comments            — список
POST   /api/pages/{id}/comments            — создать
PUT    /api/pages/{id}/comments/{cid}      — обновить текст
PATCH  /api/pages/{id}/comments/{cid}/resolve — resolve/unresolve

# MWS Tables (BFF)
GET    /api/tables                         — список таблиц пространства
GET    /api/tables/{id}/records            — записи
GET    /api/tables/{id}/fields             — схема полей
GET    /api/tables/{id}/views              — представления
PUT    /api/tables/{id}/rows/{rowId}       — обновить ячейку

# AI (MWS GPT)
POST   /api/ai/stream                      — SSE streaming (complete/summarize/rewrite/translate/from-table/explain/humanize)
GET    /api/ai/status                      — статус AI

# Поиск
GET    /api/search?q=...                   — полнотекстовый поиск

# Мониторинг
GET    /actuator/health                    — healthcheck
GET    http://localhost:1234/health        — collab healthcheck
```

---

## Структура проекта

```
wikilive/
├── backend/                    # Spring Boot 3.3, Java 21
│   ├── src/main/java/com/wikilive/
│   │   ├── controller/         # REST-контроллеры (Page, Tables, AI, Search, Comments)
│   │   ├── service/            # Бизнес-логика (PageService, TablesProxyService, AiService)
│   │   ├── model/              # JPA-сущности (WikiPage, PageLink, PageVersion, Comment)
│   │   ├── repo/               # Spring Data репозитории
│   │   └── dto/                # Request/Response DTO
│   ├── Dockerfile              # Multi-stage: Maven build → JRE 21 Alpine
│   └── pom.xml
├── frontend/                   # React 18, TypeScript, Vite
│   ├── src/
│   │   ├── components/
│   │   │   ├── editor/         # TipTap editor, extensions, bubble menu, AI panel
│   │   │   ├── sidebar/        # Sidebar, backlinks, versions, comments
│   │   │   ├── SearchPalette.tsx
│   │   │   └── SlashMenu.tsx
│   │   ├── pages/              # PageList, PageEditorView
│   │   ├── hooks/              # useWikiCollab
│   │   ├── lib/                # draftStore, exportMarkdown, textDiff, collabIdentity
│   │   └── api.ts              # API client
│   ├── nginx.conf              # SPA + /api proxy + /actuator proxy
│   └── Dockerfile              # Multi-stage: npm build → Nginx Alpine
├── collab/                     # Hocuspocus WebSocket server
│   ├── server.mjs
│   └── Dockerfile
├── docs/                       # Документация
│   ├── architecture.md         # Диаграммы, потоки данных, ADR
│   ├── API.md                  # REST API Reference
│   ├── FEATURES.md             # Детальное описание всех фич
│   ├── USE-CASE-INVENTORY.md   # Полный инвентарь пользовательских сценариев
│   ├── MANUAL-TEST-SUITE.md    # Полный набор ручных тест-кейсов
│   ├── DEPLOYMENT.md           # Инструкция по развёртыванию
│   └── CONTRIBUTING.md         # Гайд для разработчиков
├── docker-compose.yml          # Оркестрация всех сервисов
├── .env.example                # Шаблон переменных окружения
├── CHANGELOG.md                # История изменений
└── PLAN.md                     # Продуктовый план
```

---

## Команда

| Участник | Роль | Зона ответственности |
|----------|------|---------------------|
| **Вадим Евграфов** | Капитан, архитектор | Архитектура, Docker, AI-интеграция (MWS GPT), координация |
| **Макс Бобров** | Frontend-разработчик | TipTap-редактор, slash-menu, граф знаний, комментарии, @mentions |
| **Андрей Шемякин** | Backend-разработчик | Интеграция MWS Tables API, BFF-прокси, версионирование |
| **Дмитрий Балабанов** | Fullstack-разработчик | Совместное редактирование (Y.js), UI-компоненты, шаблоны |

---

## Ключевые архитектурные решения

| # | Решение | Обоснование |
|---|---------|-------------|
| ADR-001 | TipTap 2 (ProseMirror) | Зрелая extensibility, нативная привязка к Y.js, NodeViews для custom-блоков, MIT-лицензия |
| ADR-002 | Y.js + Hocuspocus (CRDT) | Conflict-free real-time co-editing, курсоры, awareness и disk-backed collab persistence |
| ADR-003 | Spring Boot 3 (Java 21) | Рекомендованный стек задания, JPA для persistence, удобный BFF proxy |
| ADR-004 | BFF-прокси к MWS Tables | Токены не утекают в браузер, мок-режим для разработки, live discovery и explicit fallback без silent demo substitution |
| ADR-005 | IndexedDB для черновиков | Offline-first: правки не теряются при обрыве сети, conflict drafts восстанавливаются без silent discard |
| ADR-006 | CSS-переменные (Design Kit) | Единый источник истины из Figma, без Tailwind — меньше зависимостей |
| ADR-007 | SSE для AI streaming | Ответ AI появляется посимвольно, а не после 10-секундного ожидания |
| ADR-008 | Без аутентификации (локальный режим) | Проект запускается локально — один инстанс на пользователя. При серверном деплое — верификация через персональный MWS API-токен ([план](./docs/architecture.md#аутентификация-и-идентификация-пользователей)) |

---

## Лицензии зависимостей

| Библиотека | Лицензия | Назначение |
|-----------|----------|------------|
| TipTap 2 | MIT | Блочный редактор |
| ProseMirror | MIT | Ядро редактора |
| Y.js | MIT | CRDT для co-editing |
| Hocuspocus | MIT | WebSocket-сервер Y.js |
| React 18 | MIT | UI-фреймворк |
| Spring Boot 3 | Apache 2.0 | Backend framework |
| PostgreSQL 16 | PostgreSQL License | База данных |
| react-force-graph-2d | MIT | Граф знаний |

Все зависимости имеют permissive-лицензии (MIT / Apache 2.0).

---

## Переменные окружения

| Переменная | Описание | По умолчанию |
|-----------|----------|-------------|
| `MOCK_TABLES` | `true` → демо-данные без внешнего API | `true` |
| `MWS_TABLES_TOKEN` | Bearer-токен MWS Tables | — |
| `MWS_TABLES_BASE_URL` | URL API Tables | `https://tables.mws.ru/fusion/v1/datasheets` |
| `MWS_SPACE_ID` | ID пространства (авто-обнаружение таблиц) | — |
| `MWS_GPT_API_KEY` | Ключ MWS GPT | — |
| `MWS_GPT_BASE_URL` | URL API GPT | `https://api.gpt.mws.ru` |

---

## Дополнительные ссылки

- [Архитектура](./docs/architecture.md)
- [UML Component Diagram](./docs/UML-COMPONENT-DIAGRAM.md)
- [API Reference](./docs/API.md)
- [Design Kit (Figma)](https://www.figma.com/design/iUKNWUxfZYSyRhADjDEHYs/Страницы?node-id=0-1&t=vrD0oEw890LIfQH9-1&roistat_visit=2543397)
- [Документация MWS Tables](https://tables.mws.ru/share/shrYqJpkbKTqoKWy53AR9/npgC5QK8V65u0ruUy0)
