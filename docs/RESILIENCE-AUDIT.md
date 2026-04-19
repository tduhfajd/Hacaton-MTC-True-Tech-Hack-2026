# WikiLive — Resilience Audit (финал)

> **Зачем документ:** жюри прямо на сцене может спросить «а что будет, если MWS GPT ляжет?» — и в режиме демо у нас не будет времени фантазировать. Этот audit фиксирует **каждый** deg-путь, которые мы реально проверили кодом, тестами и `curl`'ами против живого стенда, и даёт капитану однозначный ответ «это обрабатывается вот так, UI показывает вот это, демо не падает».
>
> **Scope:** три режима деградации, с которыми реально можно столкнуться на чужом Wi-Fi у организаторов:
>
> 1. **AI off** — `MWS_GPT_API_KEY` пустой / протух / MWS GPT временно 5xx.
> 2. **MWS Tables off** — `MWS_TABLES_TOKEN` пустой / 401 / tables.mws.ru недоступен.
> 3. **Slow network** — latency до MWS GPT/Tables/collab поднялась, либо Wi-Fi устроил нам 3G.
>
> **Не в scope:** полный DR (диск упал, Postgres умер) — у нас `docker compose down && docker compose up -d` как единственный recovery, это защищается отдельным рассказом про self-contained stack.

---

## 1. Матрица deg-путей

Обозначения: ✅ — проверено и корректно деградирует, 🟡 — деградирует, но UI показывает generic-ошибку (не блокирует демо), ⛔ — критический фейл без graceful UX (мы такие случаи не нашли).

| Подсистема \ Режим            | AI off                                 | MWS Tables off                                    | Slow network                                     |
| ----------------------------- | -------------------------------------- | ------------------------------------------------- | ------------------------------------------------ |
| Редактор (TipTap)             | ✅ не зависит от AI                    | ✅ не зависит от Tables                           | ✅ local-first через Y.js                        |
| Автосохранение / revisions    | ✅ только Postgres                     | ✅ только Postgres                                | ✅ offline queue + conflict draft                |
| Live collab (Hocuspocus)      | ✅ не зависит от AI                    | ✅ не зависит от Tables                           | ✅ `reconnecting` → `offline` badge, не рвёт Y.js |
| Embedded tables (view)        | ✅ не зависит от AI                    | 🟡 блок пуст, показывает MWS-ошибку в плашке      | ✅ lazy refresh, не блокирует редактор           |
| Live bindings ({{count}})     | ✅ не зависит от AI                    | 🟡 placeholder `—` вместо числа, текст читается   | ✅ evaluated server-side, redraw при reconnect   |
| Fact-check                    | ✅ `ok:false` + inline-плашка         | ✅ `ok:false` + inline-плашка                    | ✅ 120s таймаут, кнопка остаётся активна         |
| Daily digest                  | ✅ `ok:false` + inline-плашка         | ✅ `ok:false` + inline-плашка                    | ✅ 120s таймаут, кнопка остаётся активна         |
| Extract-tasks                 | ✅ `ok:false` + inline-плашка         | ✅ `ok:false` (таблица не найдена)                | ✅ 120s таймаут, кнопка остаётся активна         |
| AI complete/summarize/rewrite | 🟡 `503 Service Unavailable` в toast   | ✅ не зависит от Tables                           | ✅ SSE stream с таймаутом 120s                   |

---

## 2. Режим 1 — AI off

**Как срабатывает:** `MWS_GPT_API_KEY` пустой / невалидный; `AiService.isEnabled()` возвращает `false` уже на bootstrap'е.

### 2.1. Контракт на backend'e

Бэкенд делит AI-эндпойнты на **две** группы — и это намеренно, чтобы панели в сайдбаре рисовали inline-ошибку, а toast-действия («AI → Дополнить») не притворялись успехом.

| Endpoint                                                         | Behavior when AI off                                                                      | UI reaction                                     |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `POST /api/ai/fact-check`                                        | `200 OK`, body `{ok:false, error:"AI отключён — не указан MWS_GPT_API_KEY."}`             | `FactCheckPanel` рисует `--color-error` плашку  |
| `POST /api/ai/digest`                                            | `200 OK`, body `{ok:false, error:"AI отключён …"}`                                        | `DigestPanel` рисует ту же плашку               |
| `POST /api/ai/extract-tasks`                                     | `200 OK`, body `{ok:false, error:"AI отключён …"}`                                        | Модалка извлечённых задач — плашка-ошибка       |
| `POST /api/ai/ask-table`                                         | `200 OK`, body `{ok:false, error:"AI отключён …"}`                                        | AskTable widget — inline-ошибка                 |
| `POST /api/ai/{complete,summarize,rewrite,translate,humanize,…}` | `503 Service Unavailable`, `reason:"AI is disabled"`                                      | Toast `«AI недоступен — попробуйте позже»`       |
| `GET /api/ai/status`                                             | `200 OK`, `{enabled:false}`                                                               | Кнопки AI-команд в редакторе блекнут            |

**Evidence (автотесты, зелёные в `mvn test`):**

- `FactCheckServiceTest#disabledAiReturnsOkFalse` — ожидает `ok:false` и `error` содержит `"AI отключён"`.
- `DigestServiceTest#aiDisabledReturnsOkFalse` — тот же контракт для digest.
- `ExtractTasksServiceTest#disabledAiReturnsOkFalse` — и для extract-tasks.
- `AskTableServiceTest` покрывает аналогичный путь для ask-table.

### 2.2. Evidence с живого стенда

Прогнан `POST` с намеренно «пустыми» инпутами — путь `ok:false + error` срабатывает, HTTP 200, тело стабильное:

```bash
# 1) Digest с несуществующим tableId — не AI off, но тот же контракт
curl -s -X POST http://localhost:3000/api/ai/digest \
  -H 'content-type: application/json' \
  -d '{"tables":[{"tableId":"dst_BOGUS"}],"timeWindowHours":24}' \
  | jq '{ok, error}'
# {"ok":false,"error":"таблица не найдена: dst_BOGUS"}

# 2) Fact-check с пустым текстом
curl -s -X POST http://localhost:3000/api/ai/fact-check \
  -H 'content-type: application/json' \
  -d '{"pageText":"","tables":[]}' \
  | jq '{ok, error}'
# {"ok":false,"error":"пустой текст — нечего проверять"}

# 3) Extract-tasks с мусорным input'ом
curl -s -X POST http://localhost:3000/api/ai/extract-tasks \
  -H 'content-type: application/json' \
  -d '{"text":"hi","tableId":"dst_BOGUS"}' \
  | jq '{ok, error}'
# {"ok":false,"error":"таблица не найдена: dst_BOGUS"}
```

**Вывод:** редактор полностью живой, страницы/таблицы грузятся, только три AI-панели и bubble-menu действия показывают inline-ошибку.

### 2.3. Как симулировать в проде для репетиции

```bash
# временно отключить AI, сохранив остальной стенд
docker compose exec backend sh -c 'echo "current key set: $([ -n "$MWS_GPT_API_KEY" ] && echo yes || echo no)"'

# вариант А: запустить backend с пустым ключом
MWS_GPT_API_KEY='' docker compose up -d --force-recreate backend

# откатить
docker compose up -d --force-recreate backend   # без override подхватит .env
```

> ⚠️ `--force-recreate backend` сбрасывает AI warmup — если делаем это перед демо, **обязательно** повторяем `Pre-flight §0.1` из `DEMO-SCRIPT.md` (три warmup curl'a).

### 2.4. Что говорить на сцене, если AI упал

Сценарий — MWS GPT вернул 5xx на `fact-check` в Scene 2:

> «Мы намеренно не маскируем сбой AI. Fact-check панель видит `ok:false` и честно пишет, что LLM недоступен — страница и таблицы продолжают жить, пользователь не теряет работу. Переключимся на Scene 4 — daily digest, который мы проверили в pre-flight, и вернёмся к fact-check в Q&A.»

---

## 3. Режим 2 — MWS Tables off

**Как срабатывает:** `MWS_TABLES_TOKEN` пустой / 401 / `tables.mws.ru` возвращает 5xx или timeout.

### 3.1. Контракт на backend'e

`TablesProxyService` имеет **два режима работы**:

1. **Live mode** (`MWS_TABLES_TOKEN` задан и `MOCK_TABLES=false`):
   - `/api/tables` → реальный каталог из MWS.
   - При сбое фоновой discovery-logики — fallback на configured catalog (см. `fetchTablesFromSpace` → `fallbackCatalog`).
   - При `token == null || isBlank()` — `503 Service Unavailable`, `"MWS_TABLES_TOKEN is not set"`.

2. **Mock/fallback mode** (`MOCK_TABLES=true` или токен отсутствует):
   - `/api/tables` возвращает demo-каталог: `demo-products`, `demo-tasks` — на случай, когда мы показываем embed-механику без живого MWS.
   - **Важно:** мы сознательно не маскируем живой failure mock-ом, как только ключ задан — падает честно (см. `DEFENSE-NOTES` в `SMOKE-CHECKLIST.md §7`).

### 3.2. Что видит UI

| Action                                         | Что реально вернётся                          | UI reaction                                   |
| ---------------------------------------------- | --------------------------------------------- | --------------------------------------------- |
| Открытие страницы с embedded-table             | `/api/tables/:id/records` → `success:false`   | Блок таблицы пустой + плашка «Не удалось загрузить записи» |
| Slash-menu → `/table`                           | `/api/tables` → `200` с fallback или список   | Меню работает, видны доступные таблицы         |
| Fact-check / digest / extract-tasks             | `TablesProxyService` бросает exception        | `ok:false + error` inline в панели            |
| `{{count}}` live binding                        | Сервер не может resolve → placeholder `—`     | Текст остаётся читаемым, число заменяется `—`  |

**Evidence (автотесты):**

- `FactCheckServiceTest#tablesProxyFailurePropagatesAsOkFalse` — эмулирует `RuntimeException("HTTP 502")` из `fetchRecords` → ожидает `ok:false`.
- `DigestServiceTest#tablesProxyFailurePropagatesAsOkFalse` — тот же контракт для digest.
- `ExtractTasksServiceTest#unknownTableFailsCleanly` — unknown `tableId` → `ok:false`.

### 3.3. Evidence с живого стенда

```bash
# bogus datasheet → 200 + success:false (это native MWS contract)
curl -s "http://localhost:3000/api/tables/dst_BOGUS/records?take=5" | jq
# {"success":false,"code":404,"message":"Не удалось найти указанную таблицу"}

# catalog всё ещё отдаётся (8 таблиц в реальном space'e)
curl -s "http://localhost:3000/api/tables" | jq 'length'
# 8
```

### 3.4. Что говорить на сцене

Сценарий — `embedded-table` в демо-странице рендерится пустым и показывает плашку:

> «MWS Tables — внешний сервис. Мы намеренно не кэшируем его ответы на клиенте — иначе жюри увидит устаревшие данные. Если таблица временно недоступна, блок рисует плашку, но сама страница и collab не ломаются. В Q&A покажу, как это спрятано в `TablesProxyService` с честным `ok:false`.»

---

## 4. Режим 3 — Slow network

**Как срабатывает:** RTT до MWS GPT / MWS Tables вырос (300ms+), либо Wi-Fi на площадке даёт обрыв → reconnect.

### 4.1. Редактор + автосохранение

- **Локальное хранилище:** `draftStore.ts` буферизует автосохранение в IndexedDB. При reconnect `useOfflineSync` (`frontend/src/hooks/useOfflineSync.ts`) пушит очередь в `/api/pages/:id`.
- **Conflict draft:** если пока мы были offline кто-то перезаписал revision, правки сохраняются отдельным draft'ом + диспатчится `wikilive-sync-conflict` → в UI появляется банер «Восстановить локальные правки».
- **Manual test:** `docs/SMOKE-CHECKLIST.md §4 Offline And Conflict Recovery` — мы проходим этот сценарий перед каждым демо.

### 4.2. Live collab (Hocuspocus)

`collabStatus.ts` реализует конечный автомат с четырьмя состояниями и порогом переключения на `offline`:

```
connecting → connected ─┬─(disconnected)─→ reconnecting ─(attempts ≥ threshold)─→ offline
                        └───(disconnected, not everConnected)───→ connecting
```

- Badge в header показывает цветной индикатор (`connected` = accent-green, `reconnecting` = warning-orange, `offline` = muted-red).
- Y.js документ **не сбрасывается** при reconnect — persisted в Hocuspocus (disk storage), проверено в `SMOKE-CHECKLIST.md §5` через `docker compose restart collab`.
- Unit tests: `frontend/src/lib/collabStatus.test.ts` закрывает переходы state-machine.

### 4.3. AI-вызовы при slow network

Реальные замеры (холодный / тёплый путь, см. `DEMO-SCRIPT.md §0.1`):

| Endpoint         | Warm latency | Cold latency | Таймаут backend           |
| ---------------- | ------------ | ------------ | ------------------------- |
| `digest`         | 4.2s         | 4.8s         | 120s (`SseEmitter`)       |
| `fact-check`     | 14.2s        | 23.6s        | 120s                      |
| `extract-tasks`  | 5.3s         | 6.3s         | 120s                      |

- Кнопки в `FactCheckPanel` / `DigestPanel` / extract-tasks блокируются только на время одного вызова, потом снова активны — повторный retry делается в один клик.
- `AiController#stream` (SSE) живёт 120 сек — если MWS GPT отвечает медленно, клиент увидит токены потоком; полный timeout = 120s.

### 4.4. Что говорить на сцене

Сценарий — collab-клиент потерял связь во время Scene 5:

> «Вот тут можно увидеть наш indicator — он перешёл в `reconnecting`. Y.js держит состояние локально и докачает его на сервер, как только сеть вернётся. Никаких lost writes — это отдельная страховка поверх того, что у нас `offline queue` для Postgres-автосэйвов.»

Сценарий — fact-check отвечает 20+ секунд:

> «Это не лаг приложения — это реальное время MWS GPT на cold path. Мы специально делаем click-first-then-narrate: пока я рассказываю, LLM уже идёт по тексту; результат возвращается ровно к концу фразы. В худшем случае жмём retry — backend держит 120s таймаут, clients не рвутся.»

---

## 5. Известные ограничения

Чтобы жюри не поймало нас на overclaim:

1. **Нет circuit-breaker для MWS GPT.** Если MWS GPT уходит в прод-инцидент на 10 минут, каждая кнопка AI будет давать 503 с паузой до 120s. Мы не делаем exponential backoff — это `Phase 6+` после хакатона.
2. **Catalog caching отсутствует.** При частых запросах к `/api/tables` мы бьём в MWS Tables каждый раз (кроме background discovery). Осознанно — не хотели подсовывать устаревший каталог жюри.
3. **Fact-check `maxTokens` = 2000.** На очень длинных страницах (>8000 слов) JSON может обрезаться. Forgiving parser (`ADR-017`) восстанавливает уже декодированные `issues`, но последние 1-2 могут теряться. Acceptable trade-off: в демо у нас текст на ~300 слов.
4. **Offline queue ≠ offline-first.** Поддерживается сценарий «кратко потерял сеть, вернулся». Полноценная работа без сети (часами) не тестировалась.
5. **AI-features = только v1-контракт.** Если MWS GPT изменит API response format (например, уберёт `choices[0].message.content`), наши сервисы упадут с `invalidLlmJsonFails`. Это видно в тестах, и UI деградирует чисто — но hot-fix тогда обязателен.

---

## 6. Pre-demo проверка (30 секунд перед выходом)

Короткий sanity-check, что все три режима действительно обработаны. Копипастим в терминал, если остались сомнения:

```bash
# AI endpoints возвращают стабильный контракт даже на мусорных инпутах
curl -s -X POST http://localhost:3000/api/ai/digest \
  -H 'content-type: application/json' \
  -d '{"tables":[{"tableId":"dst_NOPE"}],"timeWindowHours":24}' \
  | jq '.ok, .error'
# false, "таблица не найдена: dst_NOPE"

# MWS Tables возвращает native ошибку для unknown id
curl -s http://localhost:3000/api/tables/dst_NOPE/records?take=1 | jq '.success, .code'
# false, 404

# Каталог (sanity)
curl -s http://localhost:3000/api/tables | jq length
# 8

# AI enabled?
curl -s http://localhost:3000/api/ai/status | jq .enabled
# true
```

Если все четыре проверки дали ожидаемые значения — deg-контракт живой, демо защищено.

---

## 7. Связанные документы

- `docs/DEMO-SCRIPT.md` — живой demo-флоу, использует инвариант «UI показывает inline-плашку, demo не падает».
- `docs/SMOKE-CHECKLIST.md` — 7-10 минут руками перед защитой.
- `docs/MANUAL-TEST-SUITE.md` — полный список use-кейсов, включая offline/conflict recovery.
- `docs/architecture.md` — ADR-015 (fact-check inline-контракт), ADR-017 (`maxTokens=2000` + forgiving parser), ADR-018 (digest snapshot + salvage), ADR-019 (C2-lite awareness).
