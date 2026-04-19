/**
 * TipTap-JSON templates for the four demo pages. Strings `__TASKS_ID__`,
 * `__RISKS_ID__` and `__TEAM_ID__` are literal placeholders — `seed.mjs`
 * does a deep string-replace with real datasheet IDs before POSTing.
 *
 * Structure shortcuts used below:
 *   p(text)           → one-paragraph text
 *   h(level, text)    → heading
 *   ul([…])           → bullet list of strings
 *   embed(id, name)   → embeddedTable node (atom)
 *   binding(id, agg, field?, filter?, label) → inline liveBinding node
 *
 * The resulting documents conform to the shape PageService stores:
 * `{"type":"doc","content":[…]}` serialised as a plain JSON string.
 */

const p = (text) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });
const pMixed = (...parts) => ({
  type: "paragraph",
  content: parts.map((x) => (typeof x === "string" ? { type: "text", text: x } : x)),
});
const h = (level, text) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
const ul = (items) => ({
  type: "bulletList",
  content: items.map((raw) => ({
    type: "listItem",
    content: [
      typeof raw === "string"
        ? p(raw)
        : { type: "paragraph", content: raw.map((x) => (typeof x === "string" ? { type: "text", text: x } : x)) },
    ],
  })),
});
const ol = (items) => ({
  type: "orderedList",
  attrs: { start: 1 },
  content: items.map((text) => ({
    type: "listItem",
    content: [p(text)],
  })),
});
const embed = (tableId, tableName) => ({
  type: "embeddedTable",
  attrs: { tableId, viewId: null, viewType: "Grid", displayMode: null, tableName },
});
const binding = (tableId, aggregation, field, filter, label) => ({
  type: "liveBinding",
  attrs: { tableId, aggregation, field: field ?? null, filter: filter ?? null, label },
});

// ── Page 1 — landing ────────────────────────────────────────────────────
const LANDING_DOC = {
  type: "doc",
  content: [
    h(1, "Добро пожаловать в WikiLive ✨"),
    p("Это внутренняя wiki «Белгород-Девелопмент», в которой текст и данные живут вместе: числа в абзацах не устаревают, AI помогает находить расхождения, а команда редактирует страницы одновременно — как в Notion, только быстрее."),
    h(2, "Прямо сейчас в Спринте 1"),
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            pMixed(
              "Активных задач: ",
              binding("__TASKS_ID__", "count", null,
                { clauses: [{ field: "Статус", op: "!=", value: "done" }], logic: "and" },
                "активные"),
            ),
          ],
        },
        {
          type: "listItem",
          content: [
            pMixed(
              "Закрыто задач: ",
              binding("__TASKS_ID__", "count", null,
                { clauses: [{ field: "Статус", op: "=", value: "done" }], logic: "and" },
                "закрыто"),
            ),
          ],
        },
        {
          type: "listItem",
          content: [
            pMixed(
              "Открытых рисков: ",
              binding("__RISKS_ID__", "count", null,
                { clauses: [{ field: "Статус", op: "=", value: "open" }], logic: "and" },
                "открыто"),
            ),
          ],
        },
      ],
    },
    p("Команда — 4 человека из Школы 21, Белгородский кампус."),
    embed("__TASKS_ID__", "Задачи спринта"),
    h(2, "Что попробовать в демо"),
    ol([
      "Открой «📋 Спринт 1 · Статус» и нажми вкладку ✓ Fact-check — AI найдёт числа в тексте, которые расходятся с таблицей.",
      "Открой «📝 Протокол stand-up 2025-04-18» и запусти /extract-tasks — AI превратит action items в строки таблицы.",
      "Открой «⚠️ Риски проекта» и нажми ⚡ Digest — AI сделает короткую сводку «что требует внимания».",
      "В любом месте набери /ask — задай вопрос к таблице человеческими словами.",
    ]),
  ],
};

// ── Page 2 — sprint-status (deliberate factual errors) ─────────────────
const SPRINT_STATUS_DOC = {
  type: "doc",
  content: [
    h(1, "Спринт 1 · Статус на 19 апреля"),
    p("Спринт почти подошёл к концу. Подведу промежуточные итоги."),
    // Intentional errors for /fact-check demo:
    //   «5 задач» — на самом деле 25
    //   «закрыто 20» — на самом деле 10
    //   «просроченных задач нет» — на самом деле 3
    //   «рефакторинг TableSnapshotUtil уже завершён» — статус in-progress
    //   «больше всего задач на Максе» — у Вадима и Андрея по 6, у Макса 5
    p("В спринте всего 5 задач, из них закрыто 20. Команда идёт с хорошим опережением графика: просроченных задач нет, все приоритеты покрыты, и рефакторинг TableSnapshotUtil уже завершён."),
    p("Больше всего задач сейчас на Максе — он закрывает UI-треки. Андрей закончил Live bindings и ушёл в пагинацию."),
    embed("__TASKS_ID__", "Задачи спринта"),
  ],
};

// ── Page 3 — stand-up protocol (several extractable action items) ───────
// Each item is phrased as a commitment with an explicit owner and due hint
// so /extract-tasks reliably picks it up: «Вадиму — подготовить …», etc.
const STANDUP_DOC = {
  type: "doc",
  content: [
    h(1, "Daily stand-up · 18 апреля 2026"),
    p("Присутствовали: Вадим, Макс, Андрей, Дмитрий."),
    h(2, "Обсудили"),
    ul([
      "Вадим: закончил /fact-check, сейчас работает над seed-стендом. По итогу: Вадиму нужно написать ADR-015 по fact-check до пятницы.",
      "Макс: TipTap тормозит при больших страницах. Договорились: Максу снять профайлер в Chrome DevTools на странице «Спринт 1» до конца недели и принести результаты на следующий stand-up.",
      "Андрей: Live bindings в проде. Андрею — закрыть пагинацию в embedded-таблицах к понедельнику и поднять PR на ревью.",
      "Дмитрий: Cell-level presence почти готова. Дмитрию — добавить tooltip с ником на hover над dot-аватаром, дедлайн — четверг.",
    ]),
    h(2, "Решения"),
    p("Итоги встречи: Вадиму — подготовить презентацию к финальному демо к субботе. Андрею — провести нагрузочную проверку коллабы на 3 клиентах до пятницы. Максу — помочь Дмитрию с CSS-tooltip на этой неделе."),
  ],
};

// ── Page 4 — risks register ─────────────────────────────────────────────
const RISKS_DOC = {
  type: "doc",
  content: [
    h(1, "Риски проекта · Спринт 1"),
    p("Регулярно обновляем реестр рисков. Ниже — текущее состояние."),
    embed("__RISKS_ID__", "Риски проекта"),
    h(2, "Митигация"),
    p("Критичные и high-риски прорабатываем в первую очередь. По каждому назначен владелец и целевой срок. Mitigated-риски оставляем в таблице для истории."),
  ],
};

/**
 * Pages are seeded top-down. `slug` is used only to resolve parent→child
 * references inside this file; it is not sent to the backend.
 * `parentSlug: null` means root-level page.
 */
export const PAGES = [
  {
    slug: "landing",
    parentSlug: null,
    title: "🏠 Добро пожаловать в WikiLive",
    doc: LANDING_DOC,
  },
  {
    slug: "sprint-status",
    parentSlug: "landing",
    title: "📋 Спринт 1 · Статус",
    doc: SPRINT_STATUS_DOC,
  },
  {
    slug: "standup",
    parentSlug: "landing",
    title: "📝 Протокол stand-up 2026-04-18",
    doc: STANDUP_DOC,
  },
  {
    slug: "risks",
    parentSlug: "landing",
    title: "⚠️ Риски проекта",
    doc: RISKS_DOC,
  },
];

/**
 * Deep string-replace of placeholders inside a JSON-serialisable object.
 * We just stringify → replace → parse, which is simpler and safer than
 * walking the tree, and TipTap documents never contain the placeholder
 * strings anywhere other than in the `tableId` attributes.
 */
export function resolvePlaceholders(doc, ids) {
  let s = JSON.stringify(doc);
  s = s.replaceAll("__TASKS_ID__", ids.tasks)
       .replaceAll("__RISKS_ID__", ids.risks)
       .replaceAll("__TEAM_ID__",  ids.team);
  return JSON.parse(s);
}
