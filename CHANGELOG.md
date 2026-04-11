# Changelog

Все значимые изменения проекта WikiLive.

---

## [1.0.0] — 2026-04-11

### Релиз для хакатона MWS Tables

#### Обязательная функциональность
- Вставка таблиц MWS Tables через slash-menu с двухшаговым picker (таблица → view)
- In-line автосохранение (debounce 1.5 сек) с optimistic locking (revision)
- Локальный кэш черновиков в IndexedDB
- Обратные ссылки (backlinks) через `[[` autocomplete
- Slash-menu с 20+ командами и фильтрацией
- Полный набор горячих клавиш (Cmd+S/K/P/B/I/U/E/?)
- Совместное редактирование через Y.js + Hocuspocus (CRDT)

#### Интеграция MWS Tables
- BFF-прокси: 6 endpoints (list, records, fields, views, update row)
- Автоматическое обнаружение таблиц пространства через Space API
- Сортировка и фильтрация столбцов
- Inline-edit с персистентностью через MWS Tables API
- Auto-refresh при возврате фокуса

#### UX и Design Kit
- CSS-переменные из Figma Design Kit (MTS Wide, MTS Compact, MTS Red)
- Sidebar: дерево страниц, избранное, недавние
- Skeleton loading, empty states, анимации
- Bubble menu: B/I/U/S/H/Code/Link/Comment/AI Rewrite
- Search palette (Cmd+P): страницы, таблицы, команды
- Responsive sidebar с toggle
- Breadcrumbs, title sync с dirty indicator

#### Дополнительный функционал
- Версионирование с visual word-diff и restore
- Комментарии: CRUD, resolve/unresolve, из bubble menu
- Граф знаний (react-force-graph-2d) с hover preview
- AI-ассистент: 6 операций через MWS GPT, SSE streaming
- Шаблоны страниц: Meeting Notes, How-To, Project Brief, Table Report
- Table of Contents (автогенерация из заголовков)
- Экспорт: Markdown (clipboard + download) и PDF
- Избранное (star toggle в sidebar)
- Обложки страниц (gradient) и emoji-иконки
- @Mentions с autocomplete
- Callout-блоки (info, warning, success, error)

#### Инфраструктура
- Docker Compose: одна команда для запуска всех сервисов
- Healthcheck для backend (Actuator) и PostgreSQL
- Nginx: SPA, /api proxy, /actuator proxy
- .env.example с документацией переменных

---

## [0.3.0] — 2026-04-10

### AI и дополнительные фичи
- AI-ассистент (complete, summarize, rewrite, translate, from-table, explain)
- SSE streaming для AI-ответов
- Граф знаний
- Комментарии
- Версионирование

## [0.2.0] — 2026-04-09

### Редактор и MWS Tables
- TipTap-редактор с slash-menu
- Вставка таблиц MWS Tables
- BFF-прокси
- Wiki-ссылки и обратные ссылки
- Совместное редактирование (Y.js)
- Автосохранение + IndexedDB

## [0.1.0] — 2026-04-08

### Инициализация проекта
- Каркас: React + Spring Boot + PostgreSQL + Hocuspocus
- Docker Compose
- Базовые CRUD-операции со страницами
