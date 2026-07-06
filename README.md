<div align="center">

<h1>WikiLive</h1>

<p><strong>Совместное пространство знаний с живыми MWS Tables, AI-помощником и offline-first редактированием</strong></p>

<p>
  <a href="https://true-tech.ru/"><img alt="MTS True Tech Hack 2026" src="https://img.shields.io/badge/MTS%20True%20Tech%20Hack-2026-ff0032?style=for-the-badge"></a>
  <img alt="Финал: 15 команд из 1000+" src="https://img.shields.io/static/v1?label=%D0%A4%D0%B8%D0%BD%D0%B0%D0%BB&amp;message=15%20%D0%BA%D0%BE%D0%BC%D0%B0%D0%BD%D0%B4%20%D0%B8%D0%B7%201000%2B&amp;color=ff0032&amp;style=for-the-badge">
  <img alt="3 место в задаче" src="https://img.shields.io/static/v1?label=%D0%97%D0%B0%D0%B4%D0%B0%D1%87%D0%B0&amp;message=3%20%D0%BC%D0%B5%D1%81%D1%82%D0%BE&amp;color=111111&amp;style=for-the-badge">
  <img alt="6 место в общем зачёте" src="https://img.shields.io/static/v1?label=%D0%9E%D0%B1%D1%89%D0%B8%D0%B9%20%D0%B7%D0%B0%D1%87%D1%91%D1%82&amp;message=6%20%D0%BC%D0%B5%D1%81%D1%82%D0%BE&amp;color=555555&amp;style=for-the-badge">
  <a href="https://openjdk.org/projects/jdk/21/"><img alt="Java 21" src="https://img.shields.io/badge/Java-21-007396?style=for-the-badge&amp;logo=openjdk&amp;logoColor=white"></a>
  <a href="https://spring.io/projects/spring-boot"><img alt="Spring Boot 3.3" src="https://img.shields.io/badge/Spring%20Boot-3.3-6DB33F?style=for-the-badge&amp;logo=springboot&amp;logoColor=white"></a>
  <a href="https://react.dev/"><img alt="React 18" src="https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&amp;logo=react&amp;logoColor=111111"></a>
  <a href="https://www.typescriptlang.org/"><img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&amp;logo=typescript&amp;logoColor=white"></a>
  <a href="https://docs.docker.com/compose/"><img alt="Docker Compose" src="https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&amp;logo=docker&amp;logoColor=white"></a>
</p>

<p>
  <strong>WikiLive</strong> превращает корпоративные знания в живую рабочую среду: wiki-страницы, встроенные MWS Tables, совместное редактирование, AI-инструменты, backlinks, комментарии, история версий и устойчивые локальные черновики в одном редакторе.
</p>

<p>
  <a href="https://mwstables.vadimevgrafov.ru">Демо</a> ·
  <a href="./docs/FEATURES.md">Функциональность</a> ·
  <a href="./docs/API.md">API</a> ·
  <a href="./docs/architecture.md">Архитектура</a> ·
  <a href="./docs/DEPLOYMENT.md">Развёртывание</a>
</p>

</div>

---

## Хакатонный результат

Проект разработан для участия в **MTS True Tech Hack 2026**. Команда прошла в финал: **15 команд из более чем 1000**, заняла **3-е место в своей задаче** и **6-е место в общем зачёте**.

| Этап | Результат |
|---|---|
| Финал | 15 команд из более чем 1000 |
| Зачёт по задаче | 3-е место |
| Общий зачёт | 6-е место |

### Сертификаты

<p align="center">
  <img src="./docs/assets/certificates/true-tech-hack-2026-finalist.png" alt="Диплом финалиста MTS True Tech Hack 2026" width="46%">
  <img src="./docs/assets/certificates/true-tech-hack-2026-participant.png" alt="Сертификат участника MTS True Tech Hack 2026" width="46%">
</p>

## Главное

| Направление | Что умеет WikiLive |
|---|---|
| База знаний | Wiki-страницы, `[[page links]]`, backlinks, дерево страниц, избранное, breadcrumbs и граф знаний |
| Живые таблицы | Встроенные MWS Tables с сортировкой, фильтрацией, inline-редактированием, views и metadata footer |
| Совместная работа | TipTap + Y.js + Hocuspocus, общие курсоры и CRDT-состояние в PostgreSQL |
| Offline-first UX | IndexedDB-кэш, локальные черновики, sync queue и восстановление после конфликтов |
| AI-помощник | MWS GPT: summary, rewrite, translate, explain, continue, humanize и отчёты по таблицам |
| Review-инструменты | Комментарии, история версий, visual word-diff, публичные read-only ссылки и экспорт в Markdown/PDF |
| Надёжность демо | Healthchecks, graceful degradation, seed-скрипт и smoke/manual QA-чеклисты |

## О проекте

WikiLive создан для **MTS True Tech Hack 2026** как wiki-редактор для **MWS Tables**. Проект закрывает типичную проблему команд: знания живут отдельно в документах, таблицах, чатах и таск-трекерах, а пользователям нужен один понятный интерфейс, где данные можно читать, редактировать, связывать и анализировать.

Основная идея:

- страницы работают как современная база знаний;
- таблицы остаются живыми и редактируемыми прямо внутри текста;
- несколько пользователей могут одновременно работать над одной страницей;
- AI помогает обрабатывать контент, но не превращается в отдельный чат;
- черновики и CRDT-состояние переживают refresh, обрыв сети и рестарт контейнеров.

## Демо

| Ресурс | Ссылка |
|---|---|
| Публичный стенд | [mwstables.vadimevgrafov.ru](https://mwstables.vadimevgrafov.ru) |
| Smoke-чеклист | [docs/SMOKE-CHECKLIST.md](./docs/SMOKE-CHECKLIST.md) |
| Демо-сценарий | [docs/DEMO-SCRIPT.md](./docs/DEMO-SCRIPT.md) |
| Manual QA-набор | [docs/MANUAL-TEST-SUITE.md](./docs/MANUAL-TEST-SUITE.md) |
| Финальная презентация | [docs/FINAL-PRESENTATION.pptx](./docs/FINAL-PRESENTATION.pptx) |

## Быстрый старт

Проект полностью контейнеризирован. Для запуска нужны только Git и Docker.

```bash
git clone https://github.com/tduhfajd/Hackathon-MTC-True-Tech-Hack-2026.git
cd Hackathon-MTC-True-Tech-Hack-2026

cp .env.example .env

# Опционально для live-интеграций:
# MWS_TABLES_TOKEN=usk...
# MWS_SPACE_ID=spc...
# MWS_GPT_API_KEY=...

docker compose up --build
```

После запуска откройте [http://localhost:3000](http://localhost:3000).

### Локальные сервисы

| Сервис | Порт | Стек | Назначение |
|---|---:|---|---|
| `frontend` | 3000 | React 18, TypeScript, Vite, TipTap, Nginx | SPA, редактор и same-origin proxy |
| `backend` | 8080 | Spring Boot 3.3, Java 21, JPA | REST API, persistence, BFF для MWS Tables/GPT |
| `collab` | 1234 | Node.js, Hocuspocus, Y.js | WebSocket-collaboration и CRDT sync |
| `db` | 5432 | PostgreSQL 16 | Страницы, версии, ссылки, комментарии и CRDT snapshots |

Остановить стек:

```bash
docker compose down
```

Остановить и удалить локальные данные:

```bash
docker compose down -v
```

## Архитектура

```mermaid
flowchart LR
  Browser["React SPA<br/>TipTap editor"] -->|REST /api| Backend["Spring Boot API<br/>BFF proxy"]
  Browser <-->|WebSocket /collab| Collab["Hocuspocus<br/>Y.js CRDT"]
  Collab -->|load/store CRDT state| Backend
  Backend --> Postgres[("PostgreSQL<br/>pages, links, versions,<br/>comments, collab_states")]
  Backend -->|Bearer token stays server-side| Tables["MWS Tables API"]
  Backend -->|SSE streaming| GPT["MWS GPT API"]
```

Ключевые решения:

- **BFF для MWS API:** браузер никогда не получает MWS-токены.
- **PostgreSQL как единый источник правды:** документы, backlinks, комментарии, версии и Y.js snapshots хранятся в одной БД.
- **CRDT-collaboration:** параллельные правки объединяются через Y.js без ручного разрешения конфликтов.
- **Offline-first клиент:** IndexedDB сохраняет черновики и очередь синхронизации при потере сети.
- **AI как инструмент редактора:** AI-операции возвращают готовый текст для вставки, а не чат-ответы.

Подробнее: [docs/architecture.md](./docs/architecture.md)

## Возможности

### Wiki-ядро

- Дерево страниц, избранное, недавние страницы, breadcrumbs и drag-and-drop иерархия.
- Wiki-ссылки через `[[...]]`, индекс backlinks и визуальный граф знаний.
- Slash-menu с 20+ командами: заголовки, списки, callout, code, ссылки, таблицы и AI-действия.
- Keyboard-first workflow: сохранение, command palette, вставка ссылок, форматирование и help overlay.

### MWS Tables

- Вставка живых MWS Tables через двухшаговый picker таблицы и view.
- Сортировка, фильтрация и inline-редактирование записей прямо внутри wiki-страницы.
- Режимы отображения: grid, cards, kanban, columns, line и ring.
- BFF endpoints для list, records, fields, views, row updates и batch operations.

### Collaboration и resilience

- Real-time multi-user editing с цветными курсорами и awareness state.
- CRDT snapshots сохраняются в PostgreSQL через backend.
- Локальный кэш и восстановление черновиков через IndexedDB.
- Optimistic locking, safe retry и явный restore path при конфликтах.

### AI-инструменты

- Continue, summarize, rewrite, translate, explain, humanize и генерация отчётов по таблицам.
- SSE streaming с действиями insert/cancel/refine.
- AI status endpoint мягко отключает AI-интерфейс, если не задан `MWS_GPT_API_KEY`.
- Fact-check, ask-table, digest и extract-tasks для table-aware workflows.

Полное описание реализации: [docs/FEATURES.md](./docs/FEATURES.md)

## Обзор API

```text
GET    /api/pages
POST   /api/pages
GET    /api/pages/{id}
PUT    /api/pages/{id}
DELETE /api/pages/{id}

GET    /api/pages/{id}/versions
POST   /api/pages/{id}/versions/{rev}/restore
GET    /api/pages/{id}/backlinks
GET    /api/graph

GET    /api/tables
GET    /api/tables/{id}/records
GET    /api/tables/{id}/fields
GET    /api/tables/{id}/views
PUT    /api/tables/{id}/rows/{rowId}

GET    /api/ai/status
POST   /api/ai/stream
POST   /api/ai/summarize
POST   /api/ai/rewrite

GET    /api/collab/{docName}
PUT    /api/collab/{docName}
DELETE /api/collab/{docName}
```

Полная спецификация: [docs/API.md](./docs/API.md)

## Структура репозитория

```text
.
├── backend/                 Spring Boot API, MWS BFF, persistence, tests
├── frontend/                React SPA, TipTap editor, offline sync, UI
├── collab/                  Hocuspocus WebSocket server
├── docs/                    Архитектура, API, QA, развёртывание и демо-документация
├── tools/seed-demo/         Идемпотентные скрипты для демо-данных
├── docker-compose.yml       Локальный all-in-one stack
├── docker-compose.server.yml Серверный deployment за reverse proxy
└── .env.example             Шаблон переменных окружения
```

## Конфигурация

Создайте `.env` из шаблона:

```bash
cp .env.example .env
```

Ключевые переменные:

| Переменная | Когда нужна | Назначение |
|---|---|---|
| `MOCK_TABLES` | Опционально | Использовать demo-таблицы вместо live MWS Tables |
| `MWS_TABLES_TOKEN` | Для live-таблиц | Server-side token для MWS Tables API |
| `MWS_SPACE_ID` | Для live discovery | MWS space для автоматического обнаружения таблиц |
| `MWS_TABLE_CATALOG` | Опционально | Ручной fallback-каталог таблиц |
| `MWS_GPT_API_KEY` | Для AI | Включает функции MWS GPT |
| `MWS_GPT_BASE_URL` | Опционально | По умолчанию `https://api.gpt.mws.ru` |

## Тестирование

Тесты фронтенда:

```bash
cd frontend
npm ci
npm test
```

Тесты бэкенда через Docker:

```bash
docker run --rm -v "$(pwd)/backend":/app -w /app maven:3.9-eclipse-temurin-21 mvn test
```

Ручные проверки:

- [Smoke-чеклист](./docs/SMOKE-CHECKLIST.md)
- [Manual QA-набор](./docs/MANUAL-TEST-SUITE.md)
- [QA notes](./docs/QA.md)

## Команда

| Роль | Имя | Ник | Зона ответственности |
|---|---|---|---|
| Капитан | Вадим Евграфов | `@noble_ray_191` | Архитектура, Docker, MWS GPT, координация |
| Участник | Макс Бобров | `@cyber_comet_789` | Frontend, TipTap editor, slash-menu, graph, comments |
| Участник | Андрей Шемякин | `@mighty_falcon_463` | Backend, MWS Tables integration, BFF, versioning |
| Участник | Дмитрий Балабанов | `@barkopen` | Collaboration, Y.js, UI components, templates |

Контакты: [портфолио](https://vadimevgrafov.ru) · [vadim@evgrafov.biz](mailto:vadim@evgrafov.biz) · [Telegram @vadim_evgrafov](https://t.me/vadim_evgrafov)

## Документация

| Документ | Что внутри |
|---|---|
| [docs/FEATURES.md](./docs/FEATURES.md) | Полный реестр функций и детали реализации |
| [docs/architecture.md](./docs/architecture.md) | Архитектура, data flows и ADRs |
| [docs/API.md](./docs/API.md) | REST API reference |
| [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) | Локальное и серверное развёртывание |
| [docs/USE-CASE-INVENTORY.md](./docs/USE-CASE-INVENTORY.md) | Пользовательские сценарии и acceptance-oriented flows |
| [docs/MANUAL-TEST-SUITE.md](./docs/MANUAL-TEST-SUITE.md) | Полный manual QA checklist |
| [docs/CONTRIBUTING.md](./docs/CONTRIBUTING.md) | Заметки по development workflow |

---

<div align="center">

<p>Сделано командой белгородского кампуса Школы 21 для MTS True Tech Hack 2026.</p>

</div>
