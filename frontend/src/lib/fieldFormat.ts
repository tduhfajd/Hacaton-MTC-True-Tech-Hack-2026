/**
 * Shared formatter for MWS Tables field values.
 *
 * Why this exists: MWS Tables encodes DateTime / CreatedTime / LastModifiedTime
 * as a millisecond unix timestamp (number) and numeric fields as raw numbers.
 * Dropping those into the UI without formatting shows `1775422800000` where a
 * human expects `18.04.2026`. EmbeddedTableView had a private `formatCell`
 * doing this job; AskTableView and any future consumer of MWS-Tables-shaped
 * records need the same semantics, so the logic lives here in one place.
 *
 * Not covered here: multi-select / collaborator / attachment formatting — those
 * keep their component-local renderers because they need icons/chips, not text.
 */

/** Field types we recognise for smart formatting. Strings so unknown types no-op. */
export const DATE_FIELD_TYPES: readonly string[] = [
  "DateTime",
  "CreatedTime",
  "LastModifiedTime",
];

/**
 * Parse a MWS-Tables-shaped date value into a JS Date, or null if unparseable.
 *
 * Accepts:
 *   - number  — ms timestamp (>1e12) or seconds timestamp (>1e9, rescaled).
 *                We reject small numbers so we don't misinterpret a Number
 *                field holding `42` as "1970-01-01 + 42ms".
 *   - string  — anything `new Date(str)` understands (ISO, locale, etc.).
 */
export function parseDateValue(value: unknown): Date | null {
  if (value == null || value === "") return null;
  if (typeof value === "number" && value > 1_000_000_000) {
    const d = new Date(value > 1e12 ? value : value * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === "string") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Format a raw MWS Tables cell value for display using the field type as a hint.
 *
 * - Date-like types → `DD.MM.YYYY` or `DD.MM.YYYY, HH:MM` when the value has a
 *   non-zero time component (we assume anything at 00:00:00 is a pure date).
 * - Number → `ru-RU` locale with up to 4 fraction digits
 *   (thousands grouping + comma decimal).
 * - Anything else → string coercion; objects get JSON-stringified as a defensive
 *   fallback instead of showing `[object Object]`.
 *
 * `fieldType` is optional so call-sites that don't know the schema (e.g. a
 * user-typed value being echoed back) can still use this safely.
 */
export function formatFieldValue(value: unknown, fieldType?: string): string {
  if (value == null || value === "") return "";
  if (fieldType && DATE_FIELD_TYPES.includes(fieldType)) {
    const d = parseDateValue(value);
    if (d) {
      const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0 || d.getSeconds() !== 0;
      return hasTime
        ? d.toLocaleString("ru-RU", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : d.toLocaleDateString("ru-RU", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          });
    }
  }
  if (fieldType === "Number" && typeof value === "number") {
    return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 4 }).format(value);
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

/**
 * Finds and replaces raw MWS Tables ms-timestamps inside free-form prose with
 * a locale-formatted date. Used for LLM-generated strings (fact-check claims,
 * explanations) where the model quotes schema values verbatim — without this
 * the user sees `1775422800000` instead of `07.04.2026`.
 *
 * Heuristics (intentionally conservative, tested with real LLM output):
 *   - Match runs of 13 or more digits → interpret as ms since epoch.
 *   - Also catch "<7+ digits>T<4+ digits>" mashups, which happens when the
 *     LLM almost-formats a timestamp and injects a stray `T`. We glue the
 *     halves back together before applying the main regex.
 *   - Anything that doesn't parse to a valid Date is returned unchanged.
 */
export function humanizeTimestampsInText(input: string): string {
  if (!input) return input;
  const glued = input.replace(/\b(\d{7,})T(\d{4,})\b/g, "$1$2");
  return glued.replace(/\b\d{13,}\b/g, (raw) => {
    const ms = Number(raw);
    if (!Number.isFinite(ms)) return raw;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  });
}
