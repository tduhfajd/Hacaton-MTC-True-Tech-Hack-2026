# WikiLive — Инструкция по развёртыванию

## Требования

- Docker 24+ и Docker Compose v2
- 2 ГБ свободной оперативной памяти
- Порты 3000, 1234 свободны

## Вариант 1: Docker Compose (рекомендуемый)

```bash
# 1. Клонировать репозиторий
git clone <repo-url> && cd wikilive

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
| `collab` | Node.js 20 Alpine | 1234 | — |
| `frontend` | multi-stage npm → Nginx Alpine | **3000** | — |

### Порядок запуска

1. PostgreSQL стартует и проходит healthcheck
2. Backend ждёт `db: healthy`, запускается, применяет JPA auto-DDL
3. Frontend и Collab стартуют параллельно
4. Nginx проксирует `/api/*` на backend, остальное — SPA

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

# Список таблиц
curl http://localhost:3000/api/tables

# AI статус
curl http://localhost:3000/api/ai/status

# Создать страницу
curl -X POST http://localhost:3000/api/pages \
  -H 'Content-Type: application/json' \
  -d '{"title":"Тестовая страница"}'
```

## Остановка

```bash
docker compose down          # остановить
docker compose down -v       # остановить + удалить данные БД
```
