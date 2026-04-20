import { describe, expect, it } from "vitest";
import { formatFieldValue, humanizeTimestampsInText, parseDateValue } from "./fieldFormat";

describe("fieldFormat", () => {
  describe("parseDateValue", () => {
    it("parses ms timestamps", () => {
      // 18.04.2026 00:00 UTC = 1776470400000. Use a local-safe anchor instead.
      const ms = new Date(2026, 3, 18).getTime();
      const d = parseDateValue(ms);
      expect(d).not.toBeNull();
      expect(d!.getFullYear()).toBe(2026);
      expect(d!.getMonth()).toBe(3);
      expect(d!.getDate()).toBe(18);
    });

    it("parses second-resolution timestamps by rescaling to ms", () => {
      const sec = Math.floor(new Date(2026, 3, 18).getTime() / 1000);
      const d = parseDateValue(sec);
      expect(d).not.toBeNull();
      expect(d!.getFullYear()).toBe(2026);
    });

    it("parses ISO date strings", () => {
      const d = parseDateValue("2026-04-18");
      expect(d).not.toBeNull();
      expect(d!.getUTCFullYear()).toBe(2026);
    });

    it("rejects small numbers to avoid misreading a Number field as epoch ms", () => {
      expect(parseDateValue(42)).toBeNull();
      expect(parseDateValue(0)).toBeNull();
    });

    it("returns null for null, undefined, empty string, and garbage", () => {
      expect(parseDateValue(null)).toBeNull();
      expect(parseDateValue(undefined)).toBeNull();
      expect(parseDateValue("")).toBeNull();
      expect(parseDateValue("not a date")).toBeNull();
    });
  });

  describe("formatFieldValue", () => {
    it("formats DateTime as DD.MM.YYYY when no time component is present", () => {
      const ms = new Date(2026, 3, 18).getTime();
      expect(formatFieldValue(ms, "DateTime")).toBe("18.04.2026");
    });

    it("includes HH:MM when the timestamp has a non-zero time component", () => {
      const ms = new Date(2026, 3, 18, 14, 30).getTime();
      const out = formatFieldValue(ms, "DateTime");
      expect(out).toMatch(/^18\.04\.2026,? 14:30$/);
    });

    it("treats CreatedTime and LastModifiedTime the same as DateTime", () => {
      const ms = new Date(2026, 3, 18).getTime();
      expect(formatFieldValue(ms, "CreatedTime")).toBe("18.04.2026");
      expect(formatFieldValue(ms, "LastModifiedTime")).toBe("18.04.2026");
    });

    it("formats Number with ru-RU grouping", () => {
      expect(formatFieldValue(1234567.89, "Number")).toMatch(/1[\u202f\u00a0 ]234[\u202f\u00a0 ]567,89/);
    });

    it("returns an empty string for null, undefined, and empty string", () => {
      expect(formatFieldValue(null)).toBe("");
      expect(formatFieldValue(undefined)).toBe("");
      expect(formatFieldValue("")).toBe("");
    });

    it("falls back to String() for unknown field types", () => {
      expect(formatFieldValue("open", "SingleSelect")).toBe("open");
      expect(formatFieldValue(42, "SingleLineText")).toBe("42");
    });

    it("JSON-stringifies object values instead of showing [object Object]", () => {
      expect(formatFieldValue({ a: 1 })).toBe('{"a":1}');
    });

    it("leaves a raw ms timestamp untouched when field type is missing (we can't guess)", () => {
      // Important: without a hint we MUST NOT reformat numbers — a Number field
      // holding 1776459600000 (a real value) would otherwise become a date.
      expect(formatFieldValue(1776459600000)).toBe("1776459600000");
    });
  });

  describe("humanizeTimestampsInText", () => {
    it("replaces bare ms timestamps with ru-RU dates", () => {
      const ms = new Date(2026, 3, 18).getTime();
      const out = humanizeTimestampsInText(`дедлайн указан как ${ms} в таблице`);
      expect(out).toContain("18.04.2026");
      expect(out).not.toContain(String(ms));
    });

    it("glues back LLM-inserted stray `T` inside a timestamp", () => {
      // Observed in the wild: model emits `1775940T200000` when it tries to
      // ISO-format a raw ms value and forgets that the underlying number is
      // already a unix timestamp. We want those to render as dates too.
      const out = humanizeTimestampsInText("значение 1775940T200000 из таблицы");
      expect(out).toMatch(/\d{2}\.\d{2}\.2026/);
      expect(out).not.toContain("1775940T200000");
    });

    it("leaves non-timestamp numbers alone", () => {
      const out = humanizeTimestampsInText("цена 1234 руб., версия 2");
      expect(out).toBe("цена 1234 руб., версия 2");
    });

    it("is a no-op on empty / undefined-ish input", () => {
      expect(humanizeTimestampsInText("")).toBe("");
    });

    it("handles multiple timestamps in one string", () => {
      const ms1 = new Date(2026, 3, 18).getTime();
      const ms2 = new Date(2026, 3, 19).getTime();
      const out = humanizeTimestampsInText(`from ${ms1} to ${ms2}`);
      expect(out).toContain("18.04.2026");
      expect(out).toContain("19.04.2026");
    });
  });
});
