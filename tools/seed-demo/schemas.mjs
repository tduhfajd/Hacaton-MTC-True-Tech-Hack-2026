/**
 * Schemas for the three demo datasheets used by the «Белгород-Девелопмент»
 * WikiLive demo stand. Each schema matches the exact shape required by
 * MWS Tables Fusion v1: `POST /spaces/{id}/datasheets` — every field MUST
 * carry a `property` object (even if empty).
 *
 * Field-type cheatsheet (validated against the live API):
 *   SingleText   → property: {}
 *   SingleSelect → property: { options: [{ name: "…" }, …] }
 *   Number       → property: { precision: 0 }
 *   DateTime     → property: { dateFormat: "YYYY-MM-DD", includeTime: false, autoFill: false }
 */

export const TASKS_SCHEMA = {
  name: "Задачи спринта",
  fields: [
    { name: "Задача",      type: "SingleText",   property: {} },
    { name: "Исполнитель", type: "SingleText",   property: {} },
    {
      name: "Статус",
      type: "SingleSelect",
      property: { options: [{ name: "todo" }, { name: "in-progress" }, { name: "done" }] },
    },
    {
      name: "Приоритет",
      type: "SingleSelect",
      property: { options: [{ name: "1" }, { name: "2" }, { name: "3" }, { name: "4" }, { name: "5" }] },
    },
    { name: "Дедлайн",   type: "DateTime", property: { dateFormat: "YYYY-MM-DD", includeTime: false, autoFill: false } },
    { name: "Создано",   type: "DateTime", property: { dateFormat: "YYYY-MM-DD", includeTime: false, autoFill: false } },
    { name: "Обновлено", type: "DateTime", property: { dateFormat: "YYYY-MM-DD", includeTime: false, autoFill: false } },
  ],
};

export const RISKS_SCHEMA = {
  name: "Риски проекта",
  fields: [
    { name: "Риск", type: "SingleText", property: {} },
    {
      name: "Severity",
      type: "SingleSelect",
      property: { options: [{ name: "low" }, { name: "medium" }, { name: "high" }, { name: "critical" }] },
    },
    { name: "Владелец", type: "SingleText", property: {} },
    { name: "Дедлайн митигации", type: "DateTime", property: { dateFormat: "YYYY-MM-DD", includeTime: false, autoFill: false } },
    {
      name: "Статус",
      type: "SingleSelect",
      property: { options: [{ name: "open" }, { name: "mitigated" }] },
    },
  ],
};

export const TEAM_SCHEMA = {
  name: "Состав команды",
  fields: [
    { name: "Имя",      type: "SingleText", property: {} },
    { name: "Роль",     type: "SingleText", property: {} },
    { name: "Email",    type: "SingleText", property: {} },
    { name: "Telegram", type: "SingleText", property: {} },
  ],
};

/**
 * Canonical registry used by `seed.mjs`. Key = internal alias (used in
 * placeholders like `__TASKS_ID__`), value = resolved schema. Order matters
 * for deterministic logs but not for correctness.
 */
export const ALL_TABLES = [
  { key: "tasks", schema: TASKS_SCHEMA },
  { key: "risks", schema: RISKS_SCHEMA },
  { key: "team",  schema: TEAM_SCHEMA  },
];
