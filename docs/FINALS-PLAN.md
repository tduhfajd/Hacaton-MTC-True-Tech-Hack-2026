---
title: WikiLive — план финала хакатона
status: active
owner: AI-dev (Cursor agent)
last_updated: 2026-04-19 (A4 + A4.1 done)
---

# FINALS-PLAN — план работ для финала хакатона

Живой документ: обновляется по ходу исполнения. Стратегический контекст и обоснование сценария — в `docs/review.md`.

## Правила исполнения

- Ветки: `feature/<block-task>` → `--no-ff` merge в `main`. Пример: `feature/A1-page-hierarchy`.
- Атомарные коммиты (1 логическое изменение = 1 коммит), conventional-style: `feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `build:`.
- Тесты пишутся вместе с кодом (JUnit/Spring-тесты для backend, Vitest для frontend). Минимальный уровень — happy path + 1 edge case.
- CI нет — локально прогоняем `./mvnw test`, `npm test`, `docker compose up` перед каждым merge.
- Контрольные точки с пользователем — в конце каждой фазы (см. ниже). Если что-то принципиально меняется в сценарии — останавливаюсь и спрашиваю.
- Критерий «сделано»: код + тесты + документация (минимум в этом плане, детали позже в README/FEATURES) + ручная проверка в Docker Compose.
- `docs/review.md` — стратегический артефакт, не трогаю.
- `docs/FINALS-PLAN.md` (этот файл) — обновляю по ходу (статусы, заметки, обнаруженные проблемы).

## Легенда статусов

- `⬜` — не начато
- `🟨` — в работе
- `✅` — готово (код + тесты + merged в main)
- `⏸️` — отложено (с пояснением)
- `❌` — отменено (с пояснением)

---

## Phase 1 — Foundation (bulletproof)

Цель фазы: закрыть все слабые места, на которые указывают `QA.md` и engineering review. После Phase 1 проект должен выдерживать любые жёсткие вопросы жюри по базовым сценариям.

### A1 — Иерархия страниц в UI ✅

**Проблема:** `QA.md` явно подсвечивает иерархию как ожидаемую фичу; у нас её нет в UI.

**Что сделано:**
- `WikiPage` получил nullable `parent_id UUID` и `sort_index DOUBLE` (JPA `ddl-auto: update` подхватил). Для существующих строк `sort_index=NULL` — сортировка деградирует детерминированно через `COALESCE`.
- REST:
  - `POST /api/pages` принимает `parentId?`.
  - `PATCH /api/pages/{id}/move` с `{parentId, afterSiblingId}` — перенос страницы (insert-after semantics; `null afterSiblingId` = первая позиция).
  - `GET /api/pages/tree` — одним запросом плоский список `PageSummary{parentId, sortIndex}`.
- Защита на backend: cycle detection (`isDescendantOf`), запрет self-parent; удаление выполняется по subtree bottom-up, чтобы комментарии/версии/ссылки/CRDT-state чистились корректно.
- Колонка `sort_index` — double, вычисляется усреднением соседей при вставке (дёшево и без reshuffle).
- UI в `Sidebar.tsx`:
  - Дерево с разворачиванием/сворачиванием (состояние в `localStorage`, ключ `wl-sidebar-collapsed-v1`).
  - Inline «+» на hover каждого узла — добавляет дочернюю страницу и разворачивает родителя.
  - Правый клик / long-press → контекстное меню: Открыть / + Вложенная / В корень / Удалить (с subtree-aware confirmation).
  - Drag-and-drop — нативный HTML5 DnD, без `@dnd-kit` (минус одна зависимость). Курсор Y делит целевую строку на before / inside / after; отдельная drop-zone «в корень» появляется во время drag.
  - Защита от drop-on-descendant — на клиенте до запроса.
- `Breadcrumbs` в `App.tsx`: реальная цепочка от корня к текущей странице. Источник — snapshot, который sidebar рассылает через `wiki-tree-snapshot`; fallback — собственный fetch.
- Иконки/emoji отображаются и в дереве, и в breadcrumbs.

**Тесты:**
- Backend: `PageServiceHierarchyTest` (7/7 pass) — sort-index для соседей, unknown parent, move-to-front, move-after, cycle rejection, self-parent rejection, bottom-up subtree delete. Полный suite: 14/14.
- Frontend: 29/29 vitest зелёных, `vite build` успешен, `tsc` чистый по затронутым файлам.

**Критерий готовности:** выполнен — 3-уровневая структура создаётся, drag-and-drop работает (before/inside/after + root), breadcrumbs обновляются, удаление родителя убирает всё поддерево по подтверждению.

### A2 — Identity layer (nickname-based) ✅

**Проблема:** `QA.md` (пункт 10) допускает произвольную модель пользователей. Раньше `author` был пустым, жюри не мог бы отличить «кто что редактировал». Нужен минимальный identity с пробросом во все аудит-поля.

**Что сделано:**
- `frontend/src/lib/collabIdentity.ts` — единый источник правды для identity в приложении. Хранит `{ name, color, emoji? }` в `localStorage` под ключом `wikilive-collab-user`. Палитра из 10 цветов и 16 эмодзи, защита от мусорных значений при чтении (non-palette цвет или отсутствующий эмодзи → нормализуется). Публичный API: `getCollabUser`, `setCollabUser`, `subscribeIdentity`, `isDefaultIdentity`.
- Смена identity через `setCollabUser` рассылает синтетический `wikilive-identity-changed` + нативный `storage` event — все открытые вкладки WikiLive в одном браузере синхронизируются автоматически.
- React-хук `useIdentity()` (`frontend/src/hooks/useIdentity.ts`) подписывается на identity-события и ререндерит компоненты при смене ника, цвета или эмодзи.
- Модалка `IdentityModal` (`components/identity/IdentityModal.tsx`): ник (1–32 символа), палитра цветов, выбор эмодзи, превью аватарки. Enter сохраняет, Escape отменяет, клик по backdrop закрывает (кроме onboarding). Режим `required` (без «Отмена») используется для первичного онбординга.
- Бейдж `IdentityBadge` в футере сайдбара (`components/identity/IdentityBadge.tsx`): цветной кружок с эмодзи + имя + карандаш; клик открывает модалку. Сайдбар расширен флекс-футером (`.wl-sidebar-footer`), который крепится вниз и не скроллится вместе с деревом.
- Первичный онбординг в `App.tsx`: если `isDefaultIdentity` (имя начинается с «Участник ») и флаг `wl-identity-onboarding-seen` ещё не стоит, при первом рендере открывается `IdentityModal` в обязательном режиме.
- Проброс автора в API:
  - `PageEditor` использует `useIdentity()` вместо одноразового snapshot, `collabUser.name` теперь передаётся в `savePage` (обе ветки — первичная и retry после 409) и в `createComment`.
  - Зависимость `collabUser.name` добавлена в `useCallback([...])` `flushSave`, иначе после смены ника колбэк оставался бы stale и писал старого автора.
  - `CommentsPanel.handleCreate` также использует `useIdentity()` и передаёт `author` — раньше создавал комментарий без автора.
  - `SyncEntry` расширен опциональным `author`, `PageEditor.pushSyncQueue` теперь кладёт `collabUser.name` вместе с оффлайн-сейвом; `useOfflineSync` переносит его в `savePage` при онлайн-синке. Это сохраняет автора даже если юзер успел сменить ник, пока был offline.
- Y.js awareness: `useWikiCollab` получает identity как реактивный пропс, `awareness.setLocalStateField("user", user)` пере-триггерится при смене identity, `CollaborationCursor` (TipTap) автоматически перерисует курсор с новым цветом.
- CSS: `wl-sidebar-footer`, `wl-identity-badge`, `wl-identity-avatar`, `wl-identity-name`, `wl-identity-edit` — в `index.css`, дизайн консистентен с существующими токенами (радиусы, цвета, тени, focus-ring).

**Тесты:**
- `frontend/src/lib/collabIdentity.test.ts` — 8/8 pass: дефолт-генерация с валидными цветом/эмодзи, persist/restore, восстановление кастомного identity, fallback при non-palette цвете, оповещение подписчиков при `setCollabUser`, отклонение пустого имени, сохранение текущего цвета при некорректном патче, корректный unsubscribe.
- Full frontend suite: **37/37 тестов зелёных**, `vite build` успешен, `tsc --noEmit` по затронутым файлам чист (остались только пре-существующие ошибки в `EditorBubbleMenu`, `imageBlock.ts`, `collabUrl.test.ts`, `textDiff.test.ts` — вне scope A2).

**Отложено в Phase 3 (C3 — design polish):**
- Цветные плашки автора в `VersionsPanel`/`CommentsPanel` (сейчас показывается просто имя + первая буква на сером фоне). Требует дополнительного API: backend должен вернуть не только `author`, но и `authorColor`. Альтернатива — хранить color-by-name mapping на фронте через `localStorage` кросс-вкладочного кэша. Оставил как задачу `C3.identity-chips` до полировки UI.
- Backend уже умеет принимать `author` — добавить проверку в существующем `PageServiceTest`, что `author` сохраняется в `PageVersion`.

**Критерий готовности:** два окна браузера с разными никами → видим имена в курсорах, версиях, комментариях.

### A3 — Public share links (read-only) ✅

**Результат:**

- Backend:
  - `ShareLink` entity (`id`, `pageId`, `token` — 128-bit URL-safe base64, `name?`, `createdBy?`, `createdAt`, `expiresAt?`, `revokedAt?`).
  - `ShareLinkService`: генерация токена через `SecureRandom`, проверка уникальности, лимит 50 активных ссылок на страницу, валидация `expiresAt` (не в прошлом), trimming имени.
  - REST (`ShareController`):
    - `POST /api/pages/{pageId}/shares` — создать ссылку.
    - `GET /api/pages/{pageId}/shares` — список (активные + отозванные).
    - `DELETE /api/pages/{pageId}/shares/{token}` — ручной revoke, идемпотентно, `404` при cross-page.
    - `GET /api/share/{token}` — публичный ответ без auth. `PublicSharedPageResponse` (минимальный DTO: title, icon, cover*, content, revision, updatedAt + share-мета). `404` / `410`.
  - `PageService.delete` теперь каскадно удаляет связанные `share_links`.
  - Unit-тесты: `ShareLinkServiceTest` (14 кейсов: token uniqueness, past expiry, page not found, blank name → null, revoke: idempotent, cross-page 404; resolve: active, revoked → 410, expired → 410, unknown → 404, deleted page → 404, active flag). Существующие `PageServiceTest`/`PageServiceHierarchyTest` обновлены под новый конструктор.
- Frontend:
  - `api.ts`: типы `ShareLink`, `SharedPagePublic`, `SharedResolveResult` + функции `listShareLinks` / `createShareLink` / `revokeShareLink` / `resolveShareToken` (различает 404/410/ok). 9 новых unit-тестов в `api.test.ts`.
  - `components/share/ShareModal.tsx`: имя, expiry-preset, создание, список, copy-link с визуальным «Скопировано», revoke с подтверждением, live-refresh.
  - Кнопка «🔗 Поделиться» в toolbar редактора (`PageEditor.tsx`).
  - `pages/SharedPageView.tsx`: отдельный read-only рендерер. TipTap с `editable: false`, все расширения (EmbeddedTable, ImageBlock, Callout, WikiLink, Mention). Различает состояния loading/ok/not-found/revoked-or-expired/error и показывает соответствующие экраны.
  - `App.tsx`: `/share/:token` рендерится без сайдбара, топбара и onboarding-модали. Identity-onboarding пропускается при публичном просмотре.
  - `components/editor/EmbeddedTableView.tsx`: `startEdit` блокируется, если `editor.isEditable === false` — инлайн-edit ячеек MWS Tables выключен в публичном режиме.
- Docs: этот раздел в плане, ADR-010 в `docs/architecture.md`, endpoint-таблица в `docs/API.md`, упоминание в README и `docs/FEATURES.md`.
- E2E (Playwright, local Docker):
  - Создал share-link «Для жюри v2» с TTL 24h.
  - `/share/{token}` открывается анонимно, показывает title, header-мета (`поделился(ась)`, `создана ссылка`, `истекает`, `обновлена`), body (heading + paragraph + bullet list). `contenteditable="false"`, `aside`/`.wl-topbar` отсутствуют.
  - Revoked токен → «Ссылка больше недоступна» (410 Gone).
  - Несуществующий токен → «Ссылка не найдена» (404).

### A4 — Collab resilience ✅

**Проблема:** engineering review указал на риски: что если Hocuspocus падает посреди сессии? Как это увидит пользователь? Что с локальными правками? Нужна честная UX-диагностика + структурированные логи на стороне сервера.

**Что сделано:**

- **Pure reducer `frontend/src/lib/collabStatus.ts`** — машина состояний `connecting → connected → reconnecting → offline` с полями `attempts`, `everConnected`, `lastConnectedAt`. Reducer чистый, тестируется без React. Константа `OFFLINE_ATTEMPT_THRESHOLD = 2` (эмпирически подобрано: первый `disconnected` от Hocuspocus + один retry через Nginx 502 → переходим в «оффлайн»). Помощники `collabStatusLabel` (локализованная подпись) и `collabStatusColor` (CSS-цвет точки).
- **`useWikiCollab`** переписан на `useReducer(reduceCollabStatus)`. События `status` от `HocuspocusProvider` (`connecting/connected/disconnected`) маппятся в события редьюсера, смена provider диспатчит `reset`. Возвращает `{ status, attempts, lastConnectedAt, collabState, peers }` — состояние можно показывать как целиком, так и отдельными полями. Exponential backoff оставлен дефолтный у Hocuspocus (1s → 30s, factor 2, unlimited retries) — явные overrides убраны, т.к. `maxDelay`/`minDelay` не входят в `HocuspocusProviderConfiguration`.
- **`PageEditor.tsx`** получил богатый UI-индикатор:
  - Цветная точка + текст статуса в статус-баре (`● Collab онлайн` / `⟳ Переподключение…` / `● Оффлайн — правки сохраняются локально (попытки N)`), с `title` и живым счётчиком попыток.
  - Жёлтый баннер при `online && status === "offline"`: «🔌 Collab-сервер недоступен — продолжайте редактировать, правки сохраняются локально. Подключение восстановится автоматически (попыток: N).»
  - Синий info-баннер на 4 с при восстановлении: «✅ Соединение с collab-сервером восстановлено — курсоры и awareness снова онлайн.»
  - Все баннеры используют существующие CSS-классы `.wl-banner-warning` / `.wl-banner-info`.
- **`collab/server.mjs`** — структурированные JSON-логи. Функция `log(evt, fields)` печатает `{t, evt, ...fields}` в stdout. События: `listening`, `connect` (с `doc`, `active`, `ua`), `disconnect` (`doc`, `active`), `load_document` (`doc`, `bytes`), `store_document` (`doc`, `bytes`, `ok`), `load_error`/`save_error` с HTTP статусом, `shutdown` с сигналом. Флаг `COLLAB_VERBOSE=false` отключает самые частые события, счётчик `activeConnections` помогает видеть нагрузку.
- **Ручной crash-тест TC-054** задокументирован в `docs/MANUAL-TEST-SUITE.md` (разделы preconditions / steps / expected / edge cases).

**Тесты:**

- `frontend/src/lib/collabStatus.test.ts` — 13 vitest-кейсов: initial state, first connected, single disconnect, `OFFLINE_ATTEMPT_THRESHOLD` переход, persistent offline, recovery, label/color мапперы, reset-логика. Все зелёные.
- Полный frontend suite (`npm test`) остался зелёным, `tsc --noEmit` по затронутым файлам чист.
- E2E crash-тест (Playwright + `docker compose stop collab` / `start collab`): подтверждён переход `connected → reconnecting → offline`, локальное редактирование во время offline, автоматический re-connect и появление recovery-баннера. Логи collab показывают весь жизненный цикл в JSON.

**Критерий готовности:** scenario из TC-054 воспроизводится локально, правки не теряются, UI честно отражает состояние.

### A4.1 — CRDT snapshot persistence: `@Lob` → BYTEA + degraded health-баннер ✅

**Проблема:** во время A4-прогона в `docker compose logs collab` вылезал `{"evt":"save_error","status":500,...}` на каждом `onStoreDocument`. В backend-логах: `ERROR: column "yjs_state" is of type bytea but expression is of type bigint (SQLState: 42804)`. Проверка `SELECT count(*) FROM collab_states` — 0 строк. То есть **вся collaborative-история (Y.js snapshot) не сохранялась**: пока collab-процесс жив — всё ок, но при его рестарте восстанавливалась только база из REST-autosave, без awareness-merged state. Плюс пользователь никак не видел эту деградацию — UI показывал `• Collab онлайн`, а бэкенд втихаря отказывал.

**Root cause:** в `CollabState.java` поле `private byte[] yjsState` было помечено `@Lob`. Hibernate 6 на Postgres с `@Lob byte[]` переключает binding на `pg_largeobject` (LOB через OID), ожидая колонку типа `oid` (= `bigint`-reference). Наша же колонка создана как `BYTEA`. Отсюда `SQLState 42804` на каждом `save`. Это хорошо известная ловушка перехода Hibernate 5 → 6: в 5 `@Lob byte[]` работал как `BYTEA`, в 6 — нет. Корректный binding в 6 для Postgres — plain `byte[]` без `@Lob`, он биндится как `BYTEA` напрямую.

**Что сделано:**

- **Backend (`backend/src/main/java/com/wikilive/model/CollabState.java`):**
  - Убрал `@Lob` с поля `yjsState`, явно указал `@Column(name = "yjs_state", columnDefinition = "BYTEA")`.
  - Добавил развёрнутый комментарий, объясняющий ловушку, чтобы никто не добавил `@Lob` обратно «для порядка».
- **Backend tests (`backend/src/test/java/com/wikilive/controller/CollabControllerTest.java`):**
  - Новый `@ExtendWith(MockitoExtension.class)` тест на `CollabController`: `load` round-trip байтов, 204 на missing, `store` создаёт строку при отсутствии и перезаписывает при наличии, `delete` вызывает `deleteById`. Test-container'ы умышленно не подключал — для ловли конкретно `@Lob`-регресса достаточно `@Column` на entity + smoke-тест round-trip через живой Postgres (см. curl-шаги ниже).
- **Collab (`collab/server.mjs`):**
  - Ввёл in-memory счётчик `storeHealth = { totalOk, totalFailed, consecutiveFailures, lastOkAt, lastFailureAt, lastFailureReason }`. `recordStoreOk()` сбрасывает `consecutiveFailures` и обновляет `lastOkAt`, `recordStoreFailure(reason)` инкрементит и пишет последний `reason`. `saveState()` теперь на каждом результате `fetch` вызывает соответствующий helper (HTTP non-2xx → `http_<status>`, `throw` → текст ошибки).
  - `/health` endpoint обогащён: отдаёт `{status: "ok"|"degraded", active, backend, store: {...}}`. `degraded` включается при `consecutiveFailures ≥ 3` — чтобы не мигать баннером на единичном transient'е.
- **Frontend (`frontend/src/hooks/useCollabHealth.ts`):**
  - Новый hook. Поллит `/collab/health` каждые 15 с, но только пока `enabled=true` (т.е. только когда websocket в `connected` — нет смысла долбить health, когда collab уже явно в `reconnecting/offline`, за это отвечает TC-054). Возвращает `{status: "ok"|"degraded"|"unreachable"|"unknown", active, store, fetchedAt}`. Network error → `unreachable`, без бесконечных ретраев — просто ждём следующий tick.
- **Frontend (`frontend/src/components/editor/PageEditor.tsx`):**
  - Подключил `useCollabHealth(collabStatus === "connected")`.
  - `crdtPersistDegraded = health.status === "degraded" || (store?.consecutiveFailures ?? 0) >= 3`.
  - Новый жёлтый `wl-banner-warning` показывается только при `online && collabStatus === "connected" && crdtPersistDegraded`:
    `⚠️ Collab-сервер работает, но CRDT-snapshot не сохраняется (N ошибок подряд). Текст всё ещё уходит в backend через автосейв, но история совместного редактирования может потеряться при перезапуске сервера. Сообщите админу.`
    В `title` баннера — `lastFailureReason` (для быстрой диагностики наведением курсора).
- **Docs:**
  - `docs/architecture.md` — добавил `ADR-011` (plain `byte[]` + `BYTEA` + пассивный health).
  - `docs/MANUAL-TEST-SUITE.md` — новый `TC-055`: полный цикл «ok → stop backend → degraded-баннер → start backend → recovery», с проверкой реального `octet_length(yjs_state)` в Postgres.

**Тесты:**

- `./mvnw test` → `CollabControllerTest` (5 new) + существующие suites — все зелёные.
- **curl round-trip** через Nginx (`http://localhost:3000/api/collab/<doc>`): `PUT` с бинарным телом → `GET` возвращает ровно те же байты → в Postgres `octet_length(yjs_state)` совпадает. Это и есть практическая проверка, что BYTEA binding работает.
- **E2E (Playwright + docker compose)**: открыл страницу, вставил `[crdt-persist-check-ok]`, `/collab/health` → `store.ok: 1`, `failed: 0`, в базе `octet_length=555` (было 516). `docker compose stop backend`, 3 правки с паузой ~3 с → `/collab/health` показывает `status:"degraded"`, `consecutiveFailures:3`, `lastFailureReason:"fetch failed"`. В UI в течение следующего 15-с tick'а появляется жёлтый баннер. `docker compose start backend`, ещё одна правка → `status:"ok"`, `consecutiveFailures:0`, `store.ok:2`, баннер уходит, текст всех правок (` x y z ok`) на месте.

**Критерий готовности:** `SELECT count(*), max(octet_length(yjs_state)) FROM collab_states` > 0 после одной правки, TC-055 проходит end-to-end, баннер появляется и уходит без ручного reload.

### A5 — Demo script dry-run ⏸️ (отложено до Phase 6)

Финальный прогон делаю после всего остального, чтобы история в ролике была правдивой.

**Checkpoint 1 (конец Phase 1):** показываю пользователю результаты A1-A4, скриншоты/гиф, подтверждаем что foundation стабильный — переходим к breakthrough.

---

## Phase 2 — Breakthrough #1: Live data bindings (B1) ✅

**Идея (см. review.md, §3):** пользователь пишет в тексте `{{table:tasks.count where status="todo"}}` или `{{table:tasks.sum(hours) where assignee="Alice"}}` — этот inline-блок автоматически подгружает актуальное значение из MWS Table и обновляется. Это делает wiki живой, а не статичной.

**Scope:**
- TipTap-расширение `LiveBinding` (NodeView):
  - Inline-node, `atom: true`, с атрибутами `{ tableId, field?, aggregation: "count"|"sum"|"avg"|"min"|"max"|"value", filter?, recordId? }`.
  - React NodeView рендерит значение + статус (loading/ok/error), двойной клик → inline-редактор формулы.
- Парсер формул (frontend, без регулярок на всё — используем простой recursive-descent):
  - Грамматика: `{{ table:<name> . <op>(<field>)? [where <filter>] }}`.
  - `<filter>` = `field op value (AND/OR …)` где op ∈ `= != < > <= >=`, value ∈ строка в кавычках | число.
  - На парсинг писать юнит-тесты — грамматика должна быть строгой.
- Backend: `POST /api/bindings/evaluate` (batch): принимает массив биндингов, возвращает массив значений. Кеширование на backend-е (в памяти, TTL 10 сек).
- Slash-команда `/binding` → UI-wizard: выбор таблицы → поля → агрегат → фильтр. Генерирует корректный формульный синтаксис (пользователь может дальше редактировать вручную).
- Авто-refresh:
  - При открытии страницы — все биндинги перевычисляются.
  - Polling каждые 30 сек (только для видимых биндингов).
  - Кнопка «Обновить сейчас» в popover.
- Визуальная индикация актуальности (иконка ⟳ при обновлении).

**Тесты:**
- Unit на парсер (10+ кейсов, включая edge cases: пустой filter, некорректный синтаксис, вложенные кавычки).
- Backend: `BindingEvaluationServiceTest` с мок-данными MWS.
- Frontend: рендер NodeView в loading/ok/error state.

**Демо-ценность:** «Посмотрите — в отчёте мы пишем: `Всего задач в backlog: {{tasks.count where status="todo"}}`. Добавляю строку в таблицу — число прямо в тексте меняется без перезагрузки».

**Критерий готовности:** работает в Docker Compose с моковыми таблицами, плюс с реальными MWS Tables при наличии токена. Slash-wizard генерирует корректный синтаксис.

**Checkpoint 2 (конец Phase 2):** демо-сценарий с биндингом → пользователь подтверждает, что это тот самый «вау-момент».

**Результат реализации:**
- Грамматика `{{table:id.agg(field) where filter}}` + парсер/стрингификатор в `frontend/src/lib/bindingQuery.ts` (18 unit-тестов).
- Backend `POST /api/bindings/evaluate` (batch): `BindingsController` + `BindingEvaluationService` с TTL-кешем 10 с поверх `TablesProxyService`, поддерживает `count|sum|avg|min|max|value`, фильтры `= != < > <= >= contains` и AND/OR (13 service-тестов + 2 controller-теста, всего 46 backend-тестов зелёные).
- Frontend: client-side coalescing batcher (`bindingRegistry.ts`, 50 мс окно → один HTTP-запрос на все биндинги на странице), TipTap inline-атом `LiveBinding` + React NodeView `LiveBindingView` (loading/ok/error pill + popover с формулой, метаданными, кнопками «Обновить»/«Удалить»), auto-refresh on mount + polling 30 с + refetch on `visibilitychange`.
- Slash-wizard: пункт «Live-биндинг» в `/binding`, двухшаговый `BindingPickerModal` (таблица → агрегация/поле/опц. фильтр/label) поверх существующего `listTables`/`getTableFields`.
- Документация: ADR-012, TC-056 (Manual Test Suite), обновлён FINALS-PLAN.
- E2E проверка в Playwright: `{{table:dstiun2FMYk56FlEgS.count() where Статус="Готово"}}` → зелёный pill «5 задач готово», popover корректный, после reload значение восстанавливается.

---

## Phase 3 — Breakthrough #2: Natural-language /ask (B2) ✅

**Идея:** `/ask` в тексте — пользователь пишет на естественном языке «Покажи задачи Alice со сроком в этой неделе». MWS GPT переводит запрос в структурированный фильтр, backend исполняет через MWS Tables API, встроенная таблица показывает результат (как view с фильтром).

**Scope:**
- Slash-команда `/ask` — открывает inline-промпт (как `/ai`).
- Backend endpoint `POST /api/ai/ask-table`:
  - Input: `{ question, tableId? (optional, иначе LLM выбирает) }`.
  - LLM (MWS GPT) с function-calling или structured output prompt: возвращает JSON `{ tableId, fields, filter, sort }`.
  - Backend валидирует JSON (есть ли такие поля в таблице), применяет к MWS API.
- UI: после ответа показываем inline-таблицу с результатами (переиспользуем `EmbeddedTableView`), сохраняем в документе как spec: `{ type: "ask-table", question, generatedQuery }`.
- Пересчёт (refresh): повторный запуск LLM → новый фильтр (для динамических вопросов вроде «в этой неделе»).
- Fallback при выключенном AI: показываем сообщение «AI недоступен, используйте /table для ручной вставки».

**Тесты:**
- Backend: `AskTableServiceTest` — мокаем LLM-ответ, проверяем что фильтр правильно применяется.
- Frontend: рендер результата и ошибки.

**Демо-ценность:** «Жми `/ask`, пиши „задачи Alice на этой неделе“ — wiki сама генерирует живую таблицу. Никаких отчётов и экспортов».

**Критерий готовности:** 3 разных NL-запроса → получаем 3 разные корректно отфильтрованные таблицы.

**Checkpoint 3:** демонстрируем, ловим edge case «а если LLM не вернул валидный JSON?» — фиксим graceful fallback.

**Результат реализации:**
- Backend: `AskTableService` + `AskController` (`POST /api/ai/ask-table`) — two-step LLM pipeline: (1) pick_table по каталогу, если `tableId` не задан, (2) translate вопроса → структурированный JSON `{filter, sort, limit}`. `AiService.chatJson()` (low temperature, JSON-only) для стабильных ответов. Shared `TableFilterUtil` с ADR-012 гарантирует одинаковую семантику фильтра между live-bindings и `/ask`. 16 новых unit-тестов (`AskTableServiceTest`) + controller happy-path — всего 62 backend-теста зелёные.
- Error-path: неизвестное поле/оператор/невалидный JSON/выключённый AI → всегда `200 OK` с `ok:false` и человекочитаемым `error` в payload (никаких 500-ок из LLM-цепочки). `parseJsonStrict` снимает markdown code-fences (` ```json `), полевая валидация через схему таблицы, автоматический clamp `limit` до 200.
- Frontend: TipTap `AskTable` block-node (`askTable.ts`) с атрибутами `question` + `tableId`, React NodeView `AskTableView.tsx` (loading/ok/error + таблица + refresh/edit/delete), `AskPromptModal` (textarea + table-select + примеры), slash-пункт «Ask: вопрос к таблице» в `slashCommand.tsx`, интеграция в `PageEditor` (`onAskPicked`). `api.ts`: `askTable()` с типами DTO.
- Документация: ADR-013, TC-057, эта запись FINALS-PLAN.
- E2E через Playwright: `/ask` → «Задачи с приоритетом > 2» → backend выбирает «Задачи проекта WikiLive», генерирует `Приоритет > "2"` + полнейший стол таблицы на 10 строк; после reload блок восстанавливается, «Обновить» работает, smoke через `curl` подтверждает генерацию фильтра/сортировки и чистый error-path для несуществующих полей. Логи backend чистые, без ERROR/WARN.

---

## Phase 4 — Expand (B3 + C1 + C2) ⏳

### B3 — Action item extraction ✅

**Идея:** команда `/extract-tasks` анализирует выделенный фрагмент (или всю страницу) через MWS GPT, извлекает задачи и создаёт строки в выбранной MWS Table (Tasks). В тексте задача подсвечивается + линкуется на recordId.

**Scope:**
- Slash-команда `/extract-tasks` → модалка: «Из какого текста?» (текущая страница / выделенное), «В какую таблицу?» (выбор), «Какие поля обязательны?» (маппинг).
- Backend endpoint `POST /api/ai/extract-tasks`:
  - LLM prompt: «Извлеки задачи: title, assignee (if mentioned), dueDate (if mentioned)».
  - Возвращает массив `{ title, assignee?, dueDate?, sourceText }`.
- Backend endpoint `POST /api/tables/{tableId}/rows/batch` — batch-creation в MWS Tables.
- Frontend: после успеха показываем toast «Создано N задач», в тексте подсвечиваем извлечённые кусочки (mark-extension) с tooltip «→ Tasks #42».

**Тесты:**
- Backend: `ExtractTasksServiceTest` с моком LLM.
- Manual smoke: протокол встречи → 3-4 извлечённые задачи.

**Результат реализации:**
- Backend: `ExtractTasksService` + `ExtractTasksController` (`POST /api/ai/extract-tasks`) — LLM-промпт извлекает `{title, assignee?, dueDate?, sourceText}`, сервис резолвит маппинг логических полей в колонки таблицы (сначала явные hints из запроса, потом синонимы `Задача/Title/Name`, `Исполнитель/Owner`, `Дедлайн/Due date`), клампит до 50 задач, снимает markdown-fences через `parseJsonStrict`. 14 новых unit-тестов (`ExtractTasksServiceTest`) — всего 76 backend-тестов зелёные.
- Batch-endpoint: `POST /api/tables/{tableId}/rows/batch` в `TablesController` + `TablesProxyService.createRecords()` с mock-режимом (фейковые `rec…`-id, если `MWS_TABLES_TOKEN` пуст). Принимает `clientRef` в каждой строке для корреляции результатов на фронте.
- Error-path: AI off, пустой ввод, LLM не-JSON, таблица без title-поля, неизвестная таблица → `200 OK` + `ok:false` + человекочитаемый `error` (никаких 500-ок).
- Frontend: slash-пункт «Извлечь задачи», двухфазный `ExtractTasksModal.tsx` (input → extracting → review → committing → done), inline-чекбоксы/редактирование полей перед batch-commit (destructive-safe). TipTap-mark `extractedTask` подсвечивает `sourceText` в документе после коммита и несёт `tableId/recordId/tableName/title` для tooltip «→ Tasks · title (recordId)».
- Документация: ADR-014 (`architecture.md`), TC-058 (`MANUAL-TEST-SUITE.md`), эта запись FINALS-PLAN.
- E2E через Playwright: страница с протоколом встречи (3 action items) → `/extract-tasks` → таблица «Задачи спринта» → AI извлёк ровно 3 задачи с корректным mapping, batch-commit вернул 3 `rec…`-id в mock-режиме, все 3 фрагмента в редакторе получили подсветку `wl-extracted-task` с tooltip и recordId. Smoke через `curl` подтверждает happy-path + два error-path'а (пустой текст, несуществующая таблица). Логи backend чистые, без ERROR/WARN.

### C1 — Fact-check линтер ✅

**Идея:** в боковой панели «Факт-чек» — AI сверяет числа/даты/имена в тексте с актуальными значениями во встроенных таблицах. Показывает расхождения.

**Scope:**
- Panel `FactCheckPanel.tsx` в сайдбаре (рядом с `BacklinksPanel`).
- Кнопка «Проверить» запускает:
  - Сканирование документа — вытаскиваем все числа / даты / имена в тексте + все встроенные таблицы.
  - Backend endpoint `POST /api/ai/fact-check`: LLM сверяет и возвращает `[{ claimFrom, claimTo, prose, table, tableValue, isMismatch, explanation }]`.
  - Подсвечиваем расхождения в тексте (красная подчёркивающая линия), в панели — список «Заявлено 42 / В таблице 45».

**Тесты:**
- Backend: `FactCheckServiceTest` — простой кейс «в тексте 10 задач, в таблице 15».

**Сниженная амбициозность (если успеваем плохо):** сверка только для чисел по явным биндингам из B1 (тогда это просто check «текст соответствует биндингу»).

**Результат реализации:**
- Backend: `FactCheckService` + `FactCheckController` (`POST /api/ai/fact-check`). Сервис собирает compact snapshot (≤5 таблиц × ≤50 записей, `pageText` ≤6 КБ, `fieldHints` как soft-filter), передаёт LLM строгий prompt («claim = дословная подстрока prose», «только проверяемые числа/даты/имена», «не придумывай tableId», максимум 30 issues, markdown-fences запрещены). `parseIssues` отфильтровывает записи с пустым claim / неизвестным tableId и клампит explanation до 240 симв. 14 новых unit-тестов (`FactCheckServiceTest`) — всего 90 backend-тестов зелёные.
- Error-path: AI off, пустой текст, `tables=null`/`[]`, unknown tableId, невалидный LLM JSON, падение `TablesProxyService` → `200 OK` + `ok:false` + человекочитаемый `error`. HTTP 500 на прикладных ошибках нет.
- Frontend: новый таб **✓ «Fact-check»** в `PageEditorView`, панель `FactCheckPanel.tsx` одной кнопкой собирает `editor.getText()` + список `embeddedTable` id из doc, вызывает `factCheck()` из `api.ts`, группирует issue'и (mismatches сверху), клик по карточке `setTextSelection` + `scrollIntoView` на claim в редакторе. Подсветка реализована через ProseMirror **decorations** (не marks) — новая extension `factCheckHighlight.ts`: `DecorationSet` хранится в plugin-state, `setFactCheckIssues(editor, issues)` переизлучает через `tr.setMeta`. Decoration не попадает в сохранённый `content` и авто-маппится через `tr.mapping`, так что подсветка не утекает в `POST /api/pages` и не переживает правку, на которую она больше не ссылается. На unmount панель вызывает `setFactCheckIssues(editor, [])` — подсветки исчезают.
- Документация: ADR-015 (`architecture.md`), TC-059 (`MANUAL-TEST-SUITE.md`), эта запись FINALS-PLAN.
- E2E через Playwright + `curl`: страница с встроенной таблицей «Задачи спринта» (25 записей) + prose «В спринте всего 5 задач» → «Проверить факты» → LLM корректно пометила mismatch `5 vs 25`, claim дословно совпадает с подстрокой prose, в редакторе появился красный underline, клик по карточке сфокусировал claim. Три error-path'а (`pageText=""`, `tables=[]`, unknown `tableId`) подтверждены через curl. Логи backend чистые, без ERROR/WARN.

### C2 — Cell-level presence ⬜

**Идея:** во встроенных MWS Tables — Y.js awareness на уровне ячейки: видно, что Alice сейчас редактирует ячейку `row=12, field=status`. Цветная обводка + аватар.

**Scope:**
- Расширяем `awareness` в Y.js: пользователь при фокусе на ячейке сообщает `{ tableId, recordId, fieldId }`.
- `EmbeddedTableView` слушает awareness и рисует обводку.
- Бекенд не трогаем (это чисто CRDT-канал).

**Тесты:**
- Manual: два окна → фокус на разных ячейках → обводки.

**Checkpoint 4:** проходимся по B3+C1+C2 вместе, смотрим где bug'и.

---

## Phase 5 — Polish (C3 + D1 + D2 + D3) ⬜

### C3 — Дизайн-финал ⬜

- Аккуратные skeleton/empty/error состояния для всех новых панелей (B1, B2, B3, C1).
- Токены Design Kit везде (никаких hex-ов).
- Анимации `fade-in` для новых UI-элементов.
- Horizontal scroll / responsive fixes для сайдбара с деревом.
- Иконки единообразные.
- Финальная проверка Design Kit alignment — фиксируем в `docs/FEATURES.md`.

### D1 — Тесты ⬜

- Frontend coverage минимум: парсер B1, identity store, sidebar tree.
- Backend coverage: все новые сервисы (binding evaluation, ask-table, extract-tasks, fact-check, share-links, hierarchy).
- E2E smoke-сценарий (manual, документирован в `MANUAL-TEST-SUITE.md`).

### D2 — ADR-11…ADR-14 ⬜

- **ADR-11: Page hierarchy as adjacency list + sort_index** — почему не nested set / materialized path.
- **ADR-12: Formula language for live bindings** — зачем свой мини-язык, а не eval JS-выражений.
- **ADR-13: Identity model без auth** — nickname-only как продуктовое решение для MVP.
- **ADR-14: Public share links (stateless tokens)** — почему UUID-токены без экспирации по умолчанию.

### D3 — Документация ⬜

- README: обновить ADR-список, диаграмму, раздел «New features for finals».
- FEATURES.md: дописать B1-B3, C1-C3.
- API.md: все новые эндпоинты.
- USE-CASE-INVENTORY: сценарии с новыми фичами.

**Checkpoint 5:** pre-flight checklist перед демо-записью.

---

## Phase 6 — Delivery (D4 + A5) ⬜

### A5 — Demo script (финальный прогон) ⬜

- Прохожу демо-сценарий лично в Docker Compose, замеряю тайминг.
- Если какой-то шаг >5 сек — оптимизирую или убираю из демо.

### D4 — Финальное демо-видео ⬜

**Новый сторителлинг:**

1. Пролог (10 сек): «Отчёты устаревают в момент публикации. Вот почему.»
2. Проблема (15 сек): показываем старый подход — экспорт → текст → цифры сразу протухли.
3. Решение (60 сек): WikiLive live bindings + /ask + extract-tasks в одном документе.
4. Глубина (30 сек): коллаба, AI-помощник, версии, граф.
5. Эпилог (5 сек): «Wiki, которая живёт вместе с данными».

**Итого:** ~2 минуты. В `docs/VIDEO-SCENARIO.md` — обновить.

---

## Риски и mitigations

| Риск | Mitigation |
|------|------------|
| MWS GPT отваливается / rate-limit | Все AI-фичи с graceful fallback (показываем сообщение, не ломаем UX). |
| B1 парсер формул не справляется с edge cases | Начинаем с минимального синтаксиса (только `count`, `sum`, один фильтр), расширяем только если успеваем. |
| Drag-n-drop дерева багает | Fallback: контекстное меню «Переместить в…» с выбором из списка. |
| JPA `ddl-auto: update` не подхватит нюансы | Если что — ручная SQL-миграция в `init.sql` + документация. |
| Демо-видео не помещается в 2 минуты | Сокращаем глубину (4.), концентрируемся на breakthrough-фичах. |

---

## Прогресс

Последнее обновление: Phase 4 / C1 (Fact-check линтер) завершён. В Phase 1 остался только A5 (демо-прогон, отложен до Phase 6). Далее — Phase 4 / C2 (Cell-level presence).

### Phase 1 log

- `feature/finals-plan` — создание этого плана и коммит стратегических документов.
- `feature/A1-page-hierarchy` → merged в `main`: иерархия страниц (DnD, breadcrumbs, быстрое создание подстраницы).
- `feature/A2-identity` → merged в `main`: identity layer (ник, цвет, эмодзи-аватар, onboarding, передача `author` в сохранения и коммиты).
- `feature/A3-share-links` → merged в `main`: публичные read-only ссылки (`/share/{token}`), ShareModal, backend share-сервис с тестами.
- `feature/A4-collab-resilience` → merged в `main`: `collabStatus` reducer + unit-тесты, богатый индикатор и баннеры в `PageEditor`, структурированные JSON-логи в `collab/server.mjs`, TC-054 в `MANUAL-TEST-SUITE.md`.
- `feature/A4-collab-crdt-persist` → merged в `main`: `@Lob` → plain `byte[]` в `CollabState` (фикс `SQLState 42804` на `onStoreDocument`), `CollabControllerTest` (round-trip), `store.ok/failed/consecutiveFailures` в `/collab/health`, `useCollabHealth` + жёлтый warning-баннер при degraded CRDT persistence, ADR-011 в `architecture.md`, TC-055 в `MANUAL-TEST-SUITE.md`.

### Phase 2 log

- `feature/B1-live-bindings` → merged в `main`: inline live-биндинги `{{table:id.agg(field) where filter}}` в TipTap. Backend: `BindingEvaluationService` + `BindingsController` (batch evaluate, TTL-cache 10 с, 15 тестов). Frontend: `bindingQuery` парсер/стрингификатор (18 тестов), `bindingRegistry` (50 мс coalesce), `LiveBinding` TipTap extension + `LiveBindingView` React NodeView (loading/ok/error pill + popover, polling 30 с, refetch on `visibilitychange`), `BindingPickerModal` (двухшаговый wizard) и пункт «Live-биндинг» в slash-меню. Docs: ADR-012, TC-056. E2E: binding на «Задачи сprinта» даёт live-счётчик и восстанавливается после reload.

### Phase 3 log

- `feature/B2-ask-table` → merged в `main`: natural-language `/ask` — LLM переводит вопрос в структурированный `{filter, sort, limit}`-запрос к MWS Tables. Backend: `AskTableService` (two-step pipeline pick_table → translate), `AskController` (`POST /api/ai/ask-table`), новый `AiService.chatJson()` (JSON-only, low temperature), shared `TableFilterUtil` с ADR-012, 16 новых unit-тестов (всего 62 backend-теста зелёные). Error-path: неизвестное поле/оператор/невалидный JSON/выключённый AI → `200 OK` + `ok:false` + человекочитаемый `error`, никаких 500-ок. Frontend: TipTap `AskTable` block-node + `AskTableView` (loading/ok/error + inline-таблица + refresh/edit/delete), `AskPromptModal` (textarea + select + примеры), slash-пункт «Ask: вопрос к таблице», интеграция в `PageEditor`. Docs: ADR-013, TC-057. E2E: `/ask` → «Задачи с приоритетом > 2» → backend выбрал «Задачи проекта WikiLive», сгенерировал `Приоритет > "2"`, отрендерил 10 строк; reload сохраняет блок, «Обновить» пересчитывает, smoke через `curl` подтверждает оба path'а (happy + unknown field).

### Phase 4 log

- `feature/B3-extract-tasks` → merged в `main`: `/extract-tasks` — LLM находит action items в тексте и **после review пользователем** пачкой создаёт строки в MWS Tables. Backend: `ExtractTasksService` + `ExtractTasksController` (`POST /api/ai/extract-tasks`), batch-endpoint `POST /api/tables/{id}/rows/batch` + `TablesProxyService.createRecords()` с mock-fallback для демо без `MWS_TABLES_TOKEN`. Field-resolver: явные hints → синонимы (`Задача/Title/Name`, `Исполнитель/Owner`, `Дедлайн/Due date`) → fallback на первое поле. 14 новых unit-тестов (`ExtractTasksServiceTest`), всего **76 backend-тестов** зелёные. Error-path: AI off, пустой ввод, не-JSON от LLM, отсутствие title-поля → `200 OK` + `ok:false` + `error`. Frontend: двухфазный `ExtractTasksModal` (input → extracting → review → committing → done) с destructive-safe подтверждением, TipTap-mark `extractedTask` после коммита подсвечивает `sourceText` в документе и несёт `tableId/recordId/tableName/title` → tooltip «→ Tasks · title (recordId)». Docs: ADR-014, TC-058. E2E: протокол встречи из 3 action items → `/extract-tasks` → «Задачи спринта» → 3 задачи извлечены с корректным field-mapping, 3 `rec…`-id в mock, 3 подсветки в документе сохраняются после reload; smoke через `curl` подтверждает happy + 2 error-path'а (empty text, unknown table). Логи backend чистые.
- `feature/C1-fact-check` → merged в `main`: `/fact-check` — AI сверяет числа/даты/имена в тексте страницы с данными из встроенных MWS Tables и показывает расхождения. Backend: `FactCheckService` + `FactCheckController` (`POST /api/ai/fact-check`) — compact snapshot (≤5 таблиц × ≤50 записей, `pageText` ≤6 КБ, `fieldHints` как soft-filter), строгий LLM-prompt («claim = дословная подстрока prose», «не придумывай tableId», maxissues=30, markdown-fences запрещены), `parseIssues` фильтрует пустые claim / unknown tableId и клампит explanation до 240 симв. 14 новых unit-тестов (`FactCheckServiceTest`), всего **90 backend-тестов** зелёные. Error-path: AI off, пустой текст, `tables=null`/`[]`, unknown tableId, invalid JSON, сбой `TablesProxyService` → `200 OK` + `ok:false` + `error`, никаких 500-ок. Frontend: новый таб **✓ Fact-check** в `PageEditorView`, `FactCheckPanel.tsx` собирает `editor.getText()` + список `embeddedTable` id из doc, вызывает `factCheck()` из `api.ts`, группирует issues (mismatches сверху), клик на карточку `setTextSelection` + `scrollIntoView` на claim. Подсветка — ProseMirror **decorations** (не marks) через новую extension `factCheckHighlight.ts`: `DecorationSet` живёт в plugin-state, `setFactCheckIssues(editor, issues)` переизлучает через `tr.setMeta`, decoration не попадает в сохранённый `content` и авто-маппится через `tr.mapping`. CSS-классы `wl-fact-mismatch` (красный underline) / `wl-fact-match` (синий dotted). Docs: ADR-015, TC-059. E2E: страница с «Задачи спринта» (25 записей) + prose «В спринте всего 5 задач» → «Проверить факты» → LLM корректно пометила mismatch `5 vs 25`, claim — дословная подстрока prose, красный underline в редакторе, клик по карточке сфокусировал claim; 3 error-path'а (empty pageText, `tables=[]`, unknown tableId) подтверждены через curl. Логи backend чистые.
- Далее: C2 — Cell-level presence.
