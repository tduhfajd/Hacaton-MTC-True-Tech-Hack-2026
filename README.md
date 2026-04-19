# WikiLive

**Wiki-редактор для MWS Tables** — страницы как узлы знаний, таблицы как живые данные, real-time совместное редактирование.

> Команда: **Белгородский кампус Школа 21**
> Хакатон МТС True Tech Hack 2026

### Команда

| Роль | Имя | Ник |
|------|-----|-----|
| Капитан | Вадим Евграфов | @noble_ray_191 |
| Участник | Макс Бобров | @cyber_comet_789 |
| Участник | Андрей Шемякин | @mighty_falcon_463 |
| Участник | Дмитрий Балабанов | @barkopen |

**Контакты капитана:** [vadim@evgrafov.biz](mailto:vadim@evgrafov.biz) · Telegram: [@vadim_evgrafov](https://t.me/vadim_evgrafov)

**Развёрнутый проект:** [https://mwstables.vadimevgrafov.ru](https://mwstables.vadimevgrafov.ru)

---

## Установка и запуск

Проект полностью контейнеризирован — для запуска нужны только **Git** и **Docker**. Ниже приведены инструкции по установке для каждой ОС.

> **Если `git clone` не удаётся** (проблемы с SSH-ключами, сетью и т.д.) — скачайте репозиторий архивом через веб-интерфейс GitLab:
> [Скачать ZIP](https://git.truetecharena.ru/tta/true-tech-hack2026-wikilive/21/task-repo/-/archive/main/task-repo-main.zip), распакуйте и перейдите в папку `task-repo-main`.

### Предварительные требования

| Компонент | Минимальная версия | Зачем нужен |
|-----------|--------------------|-------------|
| **Git** | 2.30+ | Клонировать репозиторий |
| **Docker Desktop** (Win/Mac) или **Docker Engine + Docker Compose** (Linux) | Docker 24+, Compose 2.20+ | Собрать и запустить все 4 сервиса |

> Java, Node.js, PostgreSQL устанавливать **не нужно** — всё собирается внутри Docker-контейнеров.

---

### Windows 10/11

```powershell
# 1. Установить Git (если не установлен)
#    Скачать: https://git-scm.com/download/win
#    Или через winget:
winget install Git.Git

# 2. Установить Docker Desktop
#    Скачать: https://www.docker.com/products/docker-desktop/
#    Или через winget:
winget install Docker.DockerDesktop
#    После установки — перезагрузить компьютер.
#    Запустить Docker Desktop и дождаться зелёной иконки "Engine running".
#    ⚠️ Если Windows предложит установить WSL 2 — согласиться (Docker Desktop требует его).

# 3. Проверить, что Docker работает
docker --version          # Docker version 24+
docker compose version    # Docker Compose version v2.20+

# 4. Клонировать проект
git clone git@git.truetecharena.ru:tta/true-tech-hack2026-wikilive/21/task-repo.git
cd task-repo

# 5. Создать .env с ключами
copy .env.example .env
# Открыть .env в любом редакторе и заполнить:
#   MWS_TABLES_TOKEN=usk...
#   MWS_SPACE_ID=spc...
#   MWS_GPT_API_KEY=...

# 6. Собрать и запустить (≈ 3-5 мин первый раз)
docker compose up --build

# 7. Открыть http://localhost:3000
```

**Возможные проблемы на Windows:**
- «WSL 2 is not installed» → выполнить `wsl --install` в PowerShell от администратора, перезагрузить
- «Docker Engine is not running» → запустить Docker Desktop, дождаться зелёной иконки
- Порт 3000 занят → изменить в `docker-compose.yml`: `"3001:80"` вместо `"3000:80"`

---

### macOS (Intel / Apple Silicon)

```bash
# 1. Установить Homebrew (если не установлен)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# 2. Установить Git (если не установлен)
brew install git

# 3. Установить Docker Desktop
brew install --cask docker
# После установки — открыть Docker Desktop из Applications
# Дождаться "Docker Desktop is running" в статус-баре

# 4. Проверить
docker --version          # Docker version 24+
docker compose version    # Docker Compose version v2.20+

# 5. Клонировать проект
git clone git@git.truetecharena.ru:tta/true-tech-hack2026-wikilive/21/task-repo.git && cd task-repo

# 6. Создать .env с ключами
cp .env.example .env
# Заполнить: MWS_TABLES_TOKEN, MWS_SPACE_ID, MWS_GPT_API_KEY

# 7. Собрать и запустить (≈ 2-3 мин первый раз)
docker compose up --build

# 8. Открыть http://localhost:3000
```

**Возможные проблемы на macOS:**
- «Cannot connect to the Docker daemon» → открыть Docker Desktop, дождаться запуска
- Apple Silicon (M1/M2/M3): все образы поддерживают `arm64`, проблем быть не должно
- Порт 3000 занят → `lsof -i :3000` чтобы найти процесс, или изменить порт в `docker-compose.yml`

---

### Linux (Ubuntu/Debian)

```bash
# 1. Установить Git
sudo apt update && sudo apt install -y git

# 2. Установить Docker Engine и Docker Compose
#    (официальная инструкция Docker для Ubuntu)
sudo apt install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# 3. Разрешить запуск Docker без sudo (опционально, потребует re-login)
sudo usermod -aG docker $USER
newgrp docker

# 4. Проверить
docker --version          # Docker version 24+
docker compose version    # Docker Compose version v2.20+

# 5. Клонировать проект
git clone git@git.truetecharena.ru:tta/true-tech-hack2026-wikilive/21/task-repo.git && cd task-repo

# 6. Создать .env с ключами
cp .env.example .env
nano .env   # Заполнить: MWS_TABLES_TOKEN, MWS_SPACE_ID, MWS_GPT_API_KEY

# 7. Собрать и запустить (≈ 2-3 мин первый раз)
docker compose up --build

# 8. Открыть http://localhost:3000
```

### Linux (Fedora/CentOS/RHEL)

```bash
# 1. Установить Git
sudo dnf install -y git

# 2. Установить Docker
sudo dnf install -y dnf-plugins-core
sudo dnf config-manager --add-repo https://download.docker.com/linux/fedora/docker-ce.repo
sudo dnf install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo systemctl enable --now docker

# 3. Разрешить без sudo
sudo usermod -aG docker $USER && newgrp docker

# 4-8. Далее аналогично Ubuntu (шаги 4-8 выше)
```

**Возможные проблемы на Linux:**
- «permission denied while trying to connect to the Docker daemon» → `sudo usermod -aG docker $USER` и перелогиниться
- «docker compose: command not found» → убедиться, что установлен `docker-compose-plugin`, вызывать `docker compose` (с пробелом, не `docker-compose`)
- Порт 3000 занят → `ss -tlnp | grep 3000` чтобы найти процесс

---

### Общие проблемы (все ОС)

**Maven: `bad_record_mac` / `Tag mismatch` при сборке backend**

При первом `docker compose up --build` или при запуске backend-тестов Maven может упасть с ошибкой:

```
Could not transfer artifact ... from/to central: (bad_record_mac) Tag mismatch
```

Это **транзиентная TLS-ошибка** сети при скачивании зависимостей из Maven Central. Не связана с кодом проекта. Решение — просто повторить команду:

```bash
# Если упало при сборке:
docker compose up --build

# Если упало при тестах:
docker run --rm -v "$(pwd)/backend":/app -w /app maven:3.9-eclipse-temurin-21 mvn test
```

При повторном запуске Maven использует уже скачанные зависимости из кеша и обычно проходит без ошибок. Если ошибка повторяется — проверьте стабильность интернет-соединения или попробуйте через VPN.

---

### После запуска

После `docker compose up --build` дождитесь строки:

```
frontend-1  | ... start worker process ...
```

Откройте **http://localhost:3000** в браузере.

**Что проверить:**
1. Создать страницу → `/table` → выбрать таблицу MWS → видна живая таблица
2. Сортировка (клик по заголовку) и фильтрация (▼ рядом с заголовком)
3. Inline-edit (двойной клик по ячейке → изменить → Enter)
4. Slash-menu (`/`) → 20+ команд, включая AI
5. Совместная работа: открыть ту же страницу во второй вкладке → видны курсоры
6. Backlinks: `[[` → выбрать страницу → на целевой странице видна обратная ссылка
7. Горячие клавиши: `Cmd+?` (Mac) / `Ctrl+?` (Win/Linux) — список всех клавиш

### Остановка и очистка

```bash
# Остановить
docker compose down

# Остановить и удалить данные (volumes)
docker compose down -v
```

Приложение поднимает 4 сервиса: PostgreSQL, Spring Boot API, Hocuspocus (collab), React SPA (Nginx).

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
│  │  React SPA   │   │  Spring Boot  │◀──│  Hocuspocus    │  │
│  │  TipTap 2    │──▶│  REST API     │   │  Y.js CRDT     │  │
│  │  Nginx :3000 │   │  BFF proxy    │   │  WebSocket     │  │
│  └──────┬───────┘   │  :8080        │   │  :1234         │  │
│         │           └───────┬───────┘   └────────────────┘  │
│         │ WebSocket         │    ▲ Y.js state via REST       │
│         └───────────────┐   │    │                           │
│                         │   ▼    │                           │
│                      ┌──┴──────────┐                         │
│                      │ PostgreSQL  │ ← единый источник       │
│                      │ :5432       │   правды (pages +       │
│                      └─────────────┘   collab_states)        │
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
| `collab` | 1234 | Node.js 20, Hocuspocus | WebSocket CRDT-сервер, persistence через REST → PostgreSQL |
| `db` | 5432 | PostgreSQL 16 | Единый источник правды: страницы, версии, ссылки, комментарии, Y.js CRDT-состояние |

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
| M7 | Горячие клавиши | `Cmd+S/K/Shift+P/B/I/U/E`, `Cmd+Shift+H`, `Cmd+?`, `Tab` |
| M8 | Совместное редактирование | Y.js + Hocuspocus CRDT, цветные курсоры, awareness, CRDT persistence в PostgreSQL (переживает рестарт любого контейнера) |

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
| I8 | BFF-прокси | 5 endpoints: list, records, fields, views, update row; авто-обнаружение из Space |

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
| U13 | Title sync | `● Несохранённо · WikiLive` в заголовке вкладки |

### Критерий 4: Дополнительный функционал (X1–X11)

| ID | Фича | Реализация |
|----|-------|-----------|
| X1 | Версионирование | Авто-snapshot при каждом PUT, restore, **visual word-diff** |
| X2 | Комментарии | CRUD API, sidebar panel, resolve/unresolve, быстрый коммент из bubble menu |
| X3 | Граф знаний | `react-force-graph-2d`, hover preview, click navigate |
| X4 | AI-ассистент | 7 операций через MWS GPT (+ **Humanizer**), **SSE streaming**, multi-turn уточнение, slash + bubble интеграция |
| X5 | Поиск | Fulltext API, Cmd+Shift+P палитра (страницы, таблицы, команды) |
| X6 | Шаблоны | 4 шаблона: Meeting Notes, How-To, Project Brief, Table Report |
| X7 | Table of Contents | Автогенерация из заголовков |
| X8 | Экспорт | Markdown (download + clipboard) + **PDF** (print-to-PDF) |
| X9 | Избранное | Star toggle, секция в sidebar |
| X10 | Обложка | Gradient cover + emoji icon picker |
| X11 | @Mentions | TipTap Mention extension, autocomplete по страницам |
| — | Callout-блоки | 4 типа (info, warning, success, error) через slash-menu |
| — | Иерархия страниц | Parent/sortIndex, native HTML5 DnD в сайдбаре, breadcrumbs, быстрое добавление подстраницы |
| — | Identity layer | Ник, цвет и эмодзи-аватар курсора/автора; onboarding и панель профиля в сайдбаре |
| — | Публичные ссылки | `/share/{token}` — read-only просмотр без логина, опциональный TTL, ручной revoke |

Полный список с описанием реализации: [docs/FEATURES.md](./docs/FEATURES.md)

### AI-ассистент: зависимости, ограничения и сценарии

> Требование хакатона: «Если используются AI-функции, необходимо явно указать их зависимости, ограничения и сценарии применения».

**Зависимости:**
- **MWS GPT API** (`api.gpt.mws.ru`) — единственный внешний AI-сервис
- Переменные: `MWS_GPT_API_KEY` (обязательно), `MWS_GPT_BASE_URL` (по умолчанию `https://api.gpt.mws.ru`)
- BFF-прокси: все запросы идут через Spring Boot (`AiService` → `AiController`), ключ не попадает в браузер
- Без ключа AI-функции **автоматически отключаются** (`GET /api/ai/status → { enabled: false }`), остальной редактор работает полноценно

**Ограничения:**
- Требуется сетевое подключение к `api.gpt.mws.ru` (offline AI не поддерживается)
- Таймаут SSE-потока: 120 секунд — для длинных генераций может не хватить
- Rate limits определяются MWS GPT API (не контролируются приложением)
- AI не имеет доступа к истории правок или контексту других страниц — каждый запрос содержит только текущий текст/выделение

**Сценарии применения (7 операций):**

| Команда | Сценарий | Точка входа |
|---------|----------|-------------|
| **Продолжить** (`complete`) | Пользователь начал абзац → AI дописывает, сохраняя стиль и тему | Slash-menu `/ai`, Bubble menu ✨ |
| **Саммари** (`summarize`) | Длинная страница → краткое содержание для quick review | Slash-menu, Bubble menu |
| **Переписать** (`rewrite`) | Черновой текст → AI улучшает стиль и исправляет ошибки | Slash-menu, Bubble menu |
| **Перевод** (`translate`) | Текст на русском → перевод на английский (и обратно) | Slash-menu, Bubble menu |
| **Отчёт по таблице** (`from-table`) | Встроенная MWS-таблица → AI генерирует аналитический текст по данным | Slash-menu |
| **Объяснить** (`explain`) | Сложный технический абзац → AI объясняет простым языком | Slash-menu, Bubble menu |
| **Humanizer** (`humanize`) | AI-сгенерированный текст → убирает AI-паттерны, делает текст естественным | Slash-menu, Bubble menu |

Все ответы показываются через **SSE streaming** (посимвольно с курсором ▌) в AiPanel. После генерации пользователь может:
- **Уточнить результат** — ввести инструкцию (например, «сделай короче», «добавь примеры») и перегенерировать с учётом контекста (multi-turn диалог с AI)
- **Вставить результат** в документ
- **Отменить** и вернуться к редактированию

AI работает как **инструмент обработки текста**, а не чат-бот: выдаёт только готовый результат без вступлений, приглашений к диалогу и шаблонных заключений.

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
GET    /api/ai/status                      — статус AI
POST   /api/ai/complete                    — дописать текст
POST   /api/ai/summarize                   — summary
POST   /api/ai/rewrite                     — rewrite
POST   /api/ai/translate                   — translate
POST   /api/ai/from-table                  — анализ таблицы
POST   /api/ai/explain                     — объяснить фрагмент
POST   /api/ai/humanize                    — убрать AI-шаблонность
POST   /api/ai/stream                      — SSE streaming для AI-операций

# Collab (Y.js state — используется Hocuspocus)
GET    /api/collab/{docName}               — загрузить CRDT-состояние (binary)
PUT    /api/collab/{docName}               — сохранить CRDT-состояние (binary)
DELETE /api/collab/{docName}               — удалить (при delete/restore страницы)

# Иерархия страниц
GET    /api/pages/tree                     — дерево страниц (parentId + sortIndex)
POST   /api/pages/{id}/move                — переместить страницу в дереве

# Публичные ссылки (Share)
POST   /api/pages/{id}/shares              — создать публичную ссылку
GET    /api/pages/{id}/shares              — список ссылок страницы
DELETE /api/pages/{id}/shares/{token}      — отозвать ссылку
GET    /api/share/{token}                  — публичный read-only доступ (без auth)

# Поиск
GET    /api/search?q=...                   — полнотекстовый поиск

# Мониторинг
GET    /actuator/health                    — healthcheck
GET    /collab/health                      — collab healthcheck через same-origin proxy
GET    http://localhost:1234/health        — collab healthcheck напрямую в локальном compose
```

---

## Структура проекта

```
wikilive/
├── backend/                    # Spring Boot 3.3, Java 21
│   ├── src/main/java/com/wikilive/
│   │   ├── controller/         # REST-контроллеры (Page, Tables, AI, Search, Comments, Collab)
│   │   ├── service/            # Бизнес-логика (PageService, TablesProxyService, AiService)
│   │   ├── model/              # JPA-сущности (WikiPage, PageLink, PageVersion, Comment, CollabState)
│   │   ├── repo/               # Spring Data репозитории
│   │   └── dto/                # Request/Response DTO
│   ├── Dockerfile              # Multi-stage: Maven build → JRE 21 Alpine
│   └── pom.xml
├── frontend/                   # React 18, TypeScript, Vite
│   ├── src/
│   │   ├── components/
│   │   │   ├── editor/         # TipTap editor, extensions, bubble menu, AI panel, SlashMenu
│   │   │   ├── sidebar/        # Sidebar, backlinks, versions, comments
│   │   │   ├── graph/          # GraphModal
│   │   │   └── SearchPalette.tsx
│   │   ├── pages/              # PageList, PageEditorView
│   │   ├── hooks/              # useWikiCollab, useOfflineSync
│   │   ├── lib/                # draftStore, exportMarkdown, textDiff, collabIdentity, collabUrl, markdownToHtml
│   │   ├── test/               # Vitest setup
│   │   └── api.ts              # API client (+ 4 test-файла *.test.ts, 29 тестов)
│   ├── nginx.conf              # SPA + /api proxy + /actuator proxy + /collab proxy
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
│   ├── SMOKE-CHECKLIST.md      # Smoke-прогон перед демо
│   ├── UML-COMPONENT-DIAGRAM.md # UML-диаграмма компонентов
│   ├── DEPLOYMENT.md           # Инструкция по развёртыванию
│   └── CONTRIBUTING.md         # Гайд для разработчиков
├── docker-compose.yml          # Оркестрация всех сервисов
├── .env.example                # Шаблон переменных окружения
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
| ADR-002 | Y.js + Hocuspocus (CRDT) | Conflict-free real-time co-editing, курсоры, awareness. CRDT-состояние хранится в PostgreSQL (через REST API), а не на диске — **единый источник правды** для всех данных |
| ADR-003 | Spring Boot 3 (Java 21) | Рекомендованный стек задания, JPA для persistence, удобный BFF proxy |
| ADR-004 | BFF-прокси к MWS Tables | Токены не утекают в браузер, мок-режим для разработки, live discovery и explicit fallback без silent demo substitution |
| ADR-005 | IndexedDB для черновиков | Offline-first: правки не теряются при обрыве сети, conflict drafts восстанавливаются без silent discard |
| ADR-006 | CSS-переменные (Design Kit) | Единый источник истины из Figma, без Tailwind — меньше зависимостей |
| ADR-007 | SSE для AI streaming | Ответ AI появляется посимвольно, а не после 10-секундного ожидания |
| ADR-008 | Без аутентификации (локальный режим) | Проект запускается локально — один инстанс на пользователя. При серверном деплое — верификация через персональный MWS API-токен ([план](./docs/architecture.md#аутентификация-и-идентификация-пользователей)) |
| ADR-009 | PostgreSQL как единый SSOT | Y.js CRDT-состояние хранится в БД (`collab_states`), а не в файлах на диске. Collab-сервер загружает/сохраняет через REST API бэкенда. Устраняет архитектурный шов «двойного хранилища» и гарантирует консистентность при `restoreVersion` |
| ADR-010 | AI = инструмент, не чат-бот | Системные промпты запрещают диалоговое поведение. Пользователь уточняет результат через multi-turn follow-up в AiPanel, а не через «разговор с AI» |
| ADR-011 | CRDT snapshot = `byte[]` + `BYTEA`, `/collab/health` с пассивным мониторингом | `@Lob byte[]` в Hibernate 6 на Postgres биндится как OID и ломает save Y.js-снапшота (`SQLState 42804`). Plain `byte[]` на `bytea`-колонке фиксирует проблему, `/collab/health` поднимает warning-баннер при 3 подряд failed stores — деградация видна, не глотается тихо |
| ADR-012 | Live bindings: inline TipTap-атом + batch evaluate с TTL-кешем + client coalesce 50 мс | Синтаксис `{{table:id.agg(field) where filter}}` хранится в атрибутах ноды, значение считается на backend, токены не утекают. Client coalesce 50 мс схлопывает N биндингов в один HTTP-запрос; backend TTL 10 сек склеивает биндинги одной таблицы в один upstream-call к MWS |
| ADR-013 | `/ask-table` = LLM → структурированный JSON-query → in-memory фильтр | AI выдаёт `{filter, sort, limit}`, backend валидирует поля и операторы по схеме таблицы, неизвестное поле → `ok:false`, никакого SQL из LLM и никаких destructive-side-effects. Shared `TableFilterUtil` с ADR-012 — одинаковая семантика в `{{binding}}` и `/ask` |
| ADR-014 | `/extract-tasks` = двухфазный wizard + batch insert + `extractedTask` mark | LLM → suggestion list → review пользователем → `POST /api/tables/{id}/rows/batch`; source-text в документе помечается inline-маркой с `recordId` для трассировки «текст → запись» без отдельной БД-таблицы |
| ADR-015 | `/fact-check` = LLM-линтер поверх снапшота таблиц + ProseMirror decorations | Compact snapshot (≤5 таблиц × ≤50 записей, ≤6 КБ prose), строгий prompt «claim = дословная подстрока», подсветка через **DecorationSet**, а не mark — не сериализуется в контент и авто-маппится через `tr.mapping` при правках |
| ADR-016 | Demo seed = идемпотентный Node-скрипт через публичные API | `tools/seed-demo/seed.mjs` восстанавливает стенд за ≤30 сек после репетиции. Discovery datasheet'ов по имени, batch-clean + batch-insert по 10 записей, placeholders `__TASKS_ID__` в TipTap-документе. MWS Tables Fusion v1 не умеет удалять datasheet'ы — чистим записи, а не таблицы |
| ADR-017 | Fact-check JSON resilience = `max_tokens=2000` + forgiving stream-parser | `AiService.chatJson(…, maxTokens)` с override'ом бюджета + `parseJsonForgiving` в `FactCheckService`: при обрыве JSON потоково собирает уже полностью сериализованные issue-объекты из `"issues":[…`. Обрезанный 7-й issue не убивает 6 валидных findings |
| ADR-018 | Daily Digest = `/api/ai/digest` с трёхсекционным контрактом + salvageArrays | `changed / needsAttention / recommendations` как три параллельных массива, snapshot через shared `TableSnapshotUtil`, forgiving parser тот же паттерн, что ADR-017, но обобщён: обрыв в одном массиве не убивает два других. Вставка в документ как TipTap-блок (h2 + h3 + bulletList) |
| ADR-019 | C2-lite presence через Y.js awareness + TipTap-extension `CollabPresence` | `cellFocus:{tableId,recordId,fieldId}` в awareness state; `editor.storage.collabPresence` держит provider + user, NodeView читает снапшот без prop-drilling. Peer-овый фокус рендерится как `inset box-shadow` цвета автора + dot-аватар + tooltip — 0 сетевой инфраструктуры, 0 миграций |

---

## Тестирование

| Уровень | Инструмент | Тестов | Что покрыто |
|---------|-----------|--------|-------------|
| Backend unit | JUnit 5 + Mockito | 106 (в 11 классах) | PageService (CRUD, restore, optimistic lock), BindingEvaluationService, AskTableService, ExtractTasksService, FactCheckService, DigestService, TablesProxyService, CollabController, ShareService. AI-сервисы покрывают happy path + forgiving JSON parser + все deg-пути (`ok:false` контракт) |
| Frontend unit | Vitest + Testing Library | 78 (в 7 файлах) | textDiff, exportMarkdown, collabUrl, collabIdentity, collabStatus state-machine, bindingQuery парсер/стрингификатор, API client (fetch mock, 409 conflict, SSE fallback) |

### Frontend-тесты (Vitest)

**Вариант A — Node.js установлен локально (Node 18+):**

```bash
cd frontend
npm ci            # установить зависимости (один раз)
npm test          # запустить тесты
```

**Вариант B — только Docker (ничего не устанавливая на хост):**

```bash
docker run --rm -v "$(pwd)/frontend":/app -w /app node:18-alpine sh -c "npm ci && npm test"
```

Ожидаемый результат: `4 passed (4)` test-файла, `29 passed (29)` тестов.

### Backend-тесты (JUnit 5)

> В репозитории **нет Maven-wrapper** (`mvnw`), поэтому для запуска тестов используйте Docker — никакой локальной установки Java/Maven не требуется.

```bash
docker run --rm -v "$(pwd)/backend":/app -w /app maven:3.9-eclipse-temurin-21 mvn test
```

Ожидаемый результат: `BUILD SUCCESS`. Предупреждение `MWS tables discovery failed, using configured catalog fallback` — **нормальное поведение**: внешний API MWS Tables недоступен в тестовой среде, сервис автоматически переключается на локальный fallback-каталог.

> **Первый запуск** может занять 1–2 минуты (скачивание Maven-зависимостей в кеш Docker). Повторные запуски — ~10 секунд.
>
> Если Maven падает с ошибкой `bad_record_mac` / `Tag mismatch` — это транзиентная TLS-ошибка сети. Просто повторите команду (подробнее — в разделе «Общие проблемы» выше).

### Ручное тестирование

Полный набор ручных тест-кейсов для проверки функциональности: [docs/MANUAL-TEST-SUITE.md](./docs/MANUAL-TEST-SUITE.md)

Быстрый smoke-чеклист перед демо: [docs/SMOKE-CHECKLIST.md](./docs/SMOKE-CHECKLIST.md)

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
