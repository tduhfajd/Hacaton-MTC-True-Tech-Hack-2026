import { describe, expect, it } from "vitest";
import { parseBinding, stringifyBinding, type BindingQuery } from "./bindingQuery";

describe("parseBinding", () => {
  it("parses count() with where", () => {
    const r = parseBinding('{{table:tasks.count() where status="todo"}}');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.tableId).toBe("tasks");
    expect(r.value.aggregation).toBe("count");
    expect(r.value.field).toBeNull();
    expect(r.value.filter?.clauses).toEqual([{ field: "status", op: "=", value: "todo" }]);
    expect(r.value.filter?.logic).toBe("and");
  });

  it("parses shorthand count (without parens) with where", () => {
    const r = parseBinding('{{table:tasks.count where status="todo"}}');
    // Grammar requires count() or a field. `count` without parens is treated as a field,
    // which is explicit and predictable.
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.aggregation).toBe("value");
    expect(r.value.field).toBe("count");
    // Note: we intentionally don't silently re-interpret bare `count` as an aggregate,
    // because users can have a "count" column. Wizard always emits `count()`.
    expect(r.value.filter?.clauses[0].field).toBe("status");
  });

  it("parses sum with compound and-filter", () => {
    const r = parseBinding(
      '{{table:tasks.sum(hours) where assignee="Alice" and status="done"}}'
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.aggregation).toBe("sum");
    expect(r.value.field).toBe("hours");
    expect(r.value.filter?.clauses).toEqual([
      { field: "assignee", op: "=", value: "Alice" },
      { field: "status", op: "=", value: "done" },
    ]);
    expect(r.value.filter?.logic).toBe("and");
  });

  it("parses or-filter", () => {
    const r = parseBinding('{{table:tasks.count() where status="todo" or status="doing"}}');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.filter?.logic).toBe("or");
    expect(r.value.filter?.clauses.length).toBe(2);
  });

  it("rejects mixed and/or", () => {
    const r = parseBinding(
      '{{table:tasks.count() where status="todo" and priority="P0" or assignee="Alice"}}'
    );
    expect(r.ok).toBe(false);
  });

  it("parses numeric comparison", () => {
    const r = parseBinding('{{table:tasks.count() where priority>=2}}');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.filter?.clauses).toEqual([{ field: "priority", op: ">=", value: 2 }]);
  });

  it("parses a field value (no agg)", () => {
    const r = parseBinding('{{table:products.Название}}');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.aggregation).toBe("value");
    expect(r.value.field).toBe("Название");
    expect(r.value.filter).toBeNull();
  });

  it("parses escaped quote inside string", () => {
    const r = parseBinding('{{table:docs.count() where title="He said \\"hi\\""}}');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.filter?.clauses[0].value).toBe('He said "hi"');
  });

  it("tolerates arbitrary whitespace", () => {
    const r = parseBinding(
      '  {{  table: tasks . count()   where   status = "todo"  }}  '
    );
    expect(r.ok).toBe(true);
  });

  it("rejects unterminated string", () => {
    const r = parseBinding('{{table:tasks.count() where status="todo}}');
    expect(r.ok).toBe(false);
  });

  it("rejects unknown aggregation", () => {
    const r = parseBinding('{{table:tasks.median(hours)}}');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toMatch(/неизвестная агрегация/);
  });

  it("rejects unclosed {{", () => {
    const r = parseBinding('{{table:tasks.count()');
    expect(r.ok).toBe(false);
  });

  it("rejects trailing garbage", () => {
    const r = parseBinding('{{table:tasks.count()}} extra');
    expect(r.ok).toBe(false);
  });
});

describe("stringifyBinding", () => {
  const roundtrip = (q: BindingQuery) => {
    const text = stringifyBinding(q);
    const r = parseBinding(text);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toEqual(q);
  };

  it("serialises count() + filter", () => {
    roundtrip({
      tableId: "tasks",
      aggregation: "count",
      field: null,
      filter: { clauses: [{ field: "status", op: "=", value: "todo" }], logic: "and" },
    });
  });

  it("serialises sum with compound filter", () => {
    roundtrip({
      tableId: "tasks",
      aggregation: "sum",
      field: "hours",
      filter: {
        clauses: [
          { field: "assignee", op: "=", value: "Alice" },
          { field: "status", op: "=", value: "done" },
        ],
        logic: "and",
      },
    });
  });

  it("serialises plain field value", () => {
    roundtrip({
      tableId: "products",
      aggregation: "value",
      field: "Название",
      filter: null,
    });
  });

  it("serialises numeric comparison", () => {
    roundtrip({
      tableId: "tasks",
      aggregation: "count",
      field: null,
      filter: { clauses: [{ field: "priority", op: ">=", value: 2 }], logic: "and" },
    });
  });

  it("escapes quotes in string values", () => {
    const q: BindingQuery = {
      tableId: "docs",
      aggregation: "count",
      field: null,
      filter: { clauses: [{ field: "title", op: "=", value: 'He said "hi"' }], logic: "and" },
    };
    const text = stringifyBinding(q);
    expect(text).toContain('\\"hi\\"');
    const r = parseBinding(text);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.filter?.clauses[0].value).toBe('He said "hi"');
  });
});
