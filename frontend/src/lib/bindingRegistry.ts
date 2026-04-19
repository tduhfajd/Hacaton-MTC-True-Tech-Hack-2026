import { evaluateBindings, type BindingQueryDto, type BindingResultDto } from "../api";
import type { BindingQuery } from "./bindingQuery";

/*
 * Browser-side coalescing batcher for binding evaluation.
 *
 * Many LiveBinding node views on a page will each request an evaluation
 * on mount (and later on poll). To avoid O(n) HTTP round-trips we collect
 * queries within a short window (COALESCE_MS) and fire a single POST with
 * the full batch. The backend has its own TTL cache on top of that, so
 * queries sharing a table will further coalesce into a single upstream call.
 */

const COALESCE_MS = 50;

type Pending = {
  query: BindingQuery;
  resolve: (r: BindingResultDto) => void;
  reject: (e: unknown) => void;
};

let queue: Pending[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function toDto(q: BindingQuery): BindingQueryDto {
  return {
    tableId: q.tableId,
    aggregation: q.aggregation,
    field: q.field,
    filter: q.filter
      ? {
          clauses: q.filter.clauses.map((c) => ({ field: c.field, op: c.op, value: c.value })),
          logic: q.filter.logic,
        }
      : null,
  };
}

async function flush(): Promise<void> {
  const current = queue;
  queue = [];
  timer = null;
  if (current.length === 0) return;
  try {
    const results = await evaluateBindings(current.map((p) => toDto(p.query)));
    current.forEach((p, idx) => {
      const r = results[idx];
      if (r) p.resolve(r);
      else p.reject(new Error("no result for index " + idx));
    });
  } catch (err) {
    current.forEach((p) => p.reject(err));
  }
}

export function evaluateBinding(query: BindingQuery): Promise<BindingResultDto> {
  return new Promise((resolve, reject) => {
    queue.push({ query, resolve, reject });
    if (timer == null) {
      timer = setTimeout(() => {
        void flush();
      }, COALESCE_MS);
    }
  });
}

/** Testing hook — flush immediately and reset the queue. */
export function __resetBindingRegistryForTests(): void {
  if (timer != null) {
    clearTimeout(timer);
    timer = null;
  }
  queue = [];
}
