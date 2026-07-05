# WikiLive — Инструкция по развёртыванию

**Развёрнутый проект:** [https://mwstables.vadimevgrafov.ru](https://mwstables.vadimevgrafov.ru)

> **Если `git clone` не удаётся** — скачайте репозиторий архивом:
> [Скачать ZIP](https://github.com/tduhfajd/Hackathon-MTC-True-Tech-Hack-2026/archive/refs/heads/main.zip), распакуйте и перейдите в папку `Hackathon-MTC-True-Tech-Hack-2026-main`.

## Требования

- Docker 24+ и Docker Compose v2
- 2 ГБ свободной оперативной памяти
- Порты 3000, 1234 свободны

## Вариант 1: Docker Compose (рекомендуемый)

```bash
# 1. Клонировать репозиторий
git clone https://github.com/tduhfajd/Hackathon-MTC-True-Tech-Hack-2026.git
cd Hackathon-MTC-True-Tech-Hack-2026

# 2. Создать файл переменных окружения
cp .env.example .env

# 3. (Опционально) Настроить реальные ключи в .env:
#    MWS_TABLES_TOKEN, MWS_SPACE_ID, MWS_GPT_API_KEY

# 4. Запустить
docker compose up --build
```

Приложение будет доступно по адресу **http://localhost:3000**.

### Что поднимается

| Сервис | Образ | Порт | Healthcheck |
|--------|-------|------|-------------|
| `db` | `postgres:16-alpine` | 5432 (внутренний) | `pg_isready` |
| `backend` | multi-stage Maven → JRE 21 Alpine | 8080 (внутренний) | `wget /actuator/health` |
| `collab` | Node.js 20 Alpine | 1234 | `wget /health` |
| `frontend` | multi-stage npm → Nginx Alpine | **3000** | — |

### Порядок запуска

1. **PostgreSQL** стартует и проходит healthcheck (`pg_isready`)
2. **Backend** ждёт `db: healthy`, запускается, применяет JPA auto-DDL (создаёт таблицы `wiki_pages`, `page_versions`, `page_links`, `comments`, `collab_states`)
3. **Collab** ждёт `backend: healthy`, стартует и проходит healthcheck. CRDT-состояние хранит **не на диске**, а в PostgreSQL через REST API бэкенда (`GET/PUT /api/collab/{docName}`)
4. **Frontend** стартует после backend/collab
5. Nginx проксирует `/api/*` на backend, остальное — SPA
6. WebSocket collab идёт через same-origin proxy `/collab`, поэтому фронтенду не нужен отдельный внешний порт `1234`

> **Архитектурный момент:** Collab-сервер **не имеет собственного persistent state** (нет volumes, нет файлов). Весь Y.js CRDT-state проходит через backend в PostgreSQL. При потере контейнера `collab` данные не теряются — при перезапуске он загружает состояние из БД.

## Вариант 1b: Публичный сервер за reverse proxy

Если на сервере уже есть общий `nginx-proxy` / `acme-companion`, используйте
отдельный compose-файл:

```bash
git clone https://github.com/tduhfajd/Hackathon-MTC-True-Tech-Hack-2026.git
cd Hackathon-MTC-True-Tech-Hack-2026
cp .env.example .env
docker compose -p wikilive -f docker-compose.server.yml up -d --build
```

`docker-compose.server.yml`:

- не публикует `backend` и `collab` наружу напрямую;
- подключает `frontend` к внешней сети `nginx-net`;
- публикует домен через `VIRTUAL_HOST` / `LETSENCRYPT_HOST`;
- проксирует collab по `wss://<domain>/collab`.

## Вариант 2: Без Docker (локальная разработка)

### PostgreSQL

```bash
docker run -d --name wikilive-pg -p 5432:5432 \
  -e POSTGRES_DB=wikilive \
  -e POSTGRES_USER=wikilive \
  -e POSTGRES_PASSWORD=wikilive \
  postgres:16-alpine
```

### Backend

```bash
cp .env.example .env
cd backend
mvn spring-boot:run
```

Backend запустится на `http://localhost:8080`.

### Frontend

```bash
cd frontend
npm install --legacy-peer-deps
npm run dev
```

Vite Dev Server на `http://localhost:5173`, проксирует `/api` на `:8080`.

### Collab

```bash
cd collab
npm install
npm start
```

WebSocket сервер на `ws://localhost:1234`.

Локальный healthcheck: `http://localhost:1234/health`

Для persistence Y.js-состояния collab-сервер обращается к backend по адресу `BACKEND_URL` (по умолчанию `http://localhost:8080`). Убедитесь, что backend запущен до старта collab.

```bash
BACKEND_URL=http://localhost:8080 npm start
```

## Конфигурация MWS Tables

### Мок-режим (по умолчанию)

Не требует настройки. `MOCK_TABLES=true` → демо-таблицы с тестовыми данными.

### Реальный API

```env
MOCK_TABLES=false
MWS_TABLES_TOKEN=uskXXXXXXXXXXXXXX
MWS_SPACE_ID=spcXXXXXXXXXXX
```

При указании `MWS_SPACE_ID` таблицы пространства обнаруживаются автоматически через `GET /spaces/{id}/nodes`.

## Конфигурация AI (MWS GPT)

```env
MWS_GPT_API_KEY=sk-XXXXXXXXXXXXXXXX
MWS_GPT_BASE_URL=https://api.gpt.mws.ru
```

Без ключа AI-функции отключены (`GET /api/ai/status → { enabled: false }`).

## Проверка работоспособности

```bash
# Healthcheck
curl http://localhost:3000/actuator/health
curl http://localhost:1234/health

# Список таблиц
curl http://localhost:3000/api/tables

# AI статус
curl http://localhost:3000/api/ai/status

# Создать страницу
curl -X POST http://localhost:3000/api/pages \
  -H 'Content-Type: application/json' \
  -d '{"title":"Тестовая страница"}'
```

Для публичного домена за reverse proxy:

```bash
curl https://<domain>/actuator/health
curl https://<domain>/collab/health
curl https://<domain>/api/pages
```

Полный предзащитный прогон: [SMOKE-CHECKLIST.md](./SMOKE-CHECKLIST.md)

## Аутентификация пользователей

### Почему сейчас нет аутентификации

Текущая конфигурация рассчитана на **локальный запуск** (каждый разработчик
поднимает свой инстанс через Docker Compose). В этом режиме за каждым
инстансом работает один человек — аутентификация не требуется.

Общий API-токен MWS Tables (`MWS_TABLES_TOKEN`) используется бэкендом как
сервисный ключ для доступа к пространству.

### Что делать при развёртывании на сервере

При переходе к серверному деплою (один общий инстанс для команды)
необходимо добавить идентификацию пользователей:

1. **Экран входа**: пользователь вводит своё имя и персональный MWS API-токен
   (каждый участник пространства MWS Tables имеет свой уникальный токен
   в разделе «Мои настройки → Разработчик»)
2. **Верификация через MWS API**: бэкенд проверяет токен вызовом
   `GET https://tables.mws.ru/fusion/v1/spaces` — если целевое пространство
   присутствует в ответе, пользователь является участником
3. **Авторство**: в модели данных добавить поля `created_by` / `updated_by`
   в таблицы `wiki_pages` и `page_versions`
4. **Сессия**: после успешной верификации — JWT или cookie-сессия

Подробная диаграмма и план доработки: [architecture.md](./architecture.md#аутентификация-и-идентификация-пользователей)

> **Примечание:** эндпоинт `GET /user/me` (получение профиля по токену)
> на `tables.mws.ru` недоступен — имя пользователя вводится вручную при входе.
> Эндпоинты `/spaces/{id}/members` и `/spaces/{id}/teams` также не реализованы
> в текущей версии MWS Tables API.

## Остановка

```bash
docker compose down          # остановить
docker compose down -v       # остановить + удалить данные БД
```
