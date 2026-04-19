import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { evaluateBinding } from "../../lib/bindingRegistry";
import { stringifyBinding, type BindingAggregation, type BindingFilter, type BindingQuery } from "../../lib/bindingQuery";
import type { BindingResultDto } from "../../api";

const POLL_INTERVAL_MS = 30000;

type Status = "idle" | "loading" | "ok" | "error";

function toQuery(attrs: Record<string, unknown>): BindingQuery {
  return {
    tableId: String(attrs.tableId ?? ""),
    aggregation: (attrs.aggregation as BindingAggregation) ?? "count",
    field: (attrs.field as string | null) ?? null,
    filter: (attrs.filter as BindingFilter | null) ?? null,
  };
}

function formatValue(result: BindingResultDto | null, fallbackLabel: string | null): string {
  if (!result || !result.ok) return fallbackLabel ?? "…";
  return result.displayValue ?? String(result.value ?? "");
}

export function LiveBindingView({ node, editor, deleteNode }: NodeViewProps) {
  const attrs = node.attrs as Record<string, unknown>;
  const query = useMemo(() => toQuery(attrs), [attrs.tableId, attrs.aggregation, attrs.field, attrs.filter]);
  const label = (attrs.label as string | null) ?? null;
  const isEditable = editor?.isEditable ?? true;

  const [status, setStatus] = useState<Status>("loading");
  const [result, setResult] = useState<BindingResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [popover, setPopover] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!query.tableId) {
      setStatus("error");
      setError("нет tableId");
      return;
    }
    setStatus("loading");
    try {
      const r = await evaluateBinding(query);
      if (!mounted.current) return;
      if (r.ok) {
        setResult(r);
        setStatus("ok");
        setError(null);
      } else {
        setResult(r);
        setStatus("error");
        setError(r.error ?? "ошибка");
      }
    } catch (e) {
      if (!mounted.current) return;
      setStatus("error");
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [query]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => {
      void load();
    }, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const formula = useMemo(() => {
    try {
      return stringifyBinding(query);
    } catch {
      return "{{invalid}}";
    }
  }, [query]);

  const valueText = formatValue(result, label);

  const handleClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPopover((p) => !p);
  }, []);

  const handleRefresh = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      void load();
    },
    [load]
  );

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      deleteNode();
    },
    [deleteNode]
  );

  let statusClass = "wl-live-binding";
  if (status === "loading") statusClass += " wl-live-binding-loading";
  else if (status === "error") statusClass += " wl-live-binding-error";
  else statusClass += " wl-live-binding-ok";

  return (
    <NodeViewWrapper as="span" className={statusClass} data-testid="live-binding">
      <span
        className="wl-live-binding-pill"
        onClick={handleClick}
        title={formula}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setPopover((p) => !p);
          }
        }}
      >
        <span className="wl-live-binding-value">
          {status === "loading" ? "…" : valueText}
        </span>
        {label && status === "ok" ? (
          <span className="wl-live-binding-label">{label}</span>
        ) : null}
      </span>
      {popover ? (
        <span className="wl-live-binding-popover" contentEditable={false}>
          <span className="wl-live-binding-popover-title">Live-биндинг</span>
          <code className="wl-live-binding-popover-formula">{formula}</code>
          {status === "error" && error ? (
            <span className="wl-live-binding-popover-error">Ошибка: {error}</span>
          ) : null}
          {status === "ok" && result ? (
            <span className="wl-live-binding-popover-meta">
              Записей: {result.matchedRecords} · обновлено {new Date(result.fetchedAt).toLocaleTimeString()}
            </span>
          ) : null}
          <span className="wl-live-binding-popover-actions">
            <button type="button" onClick={handleRefresh}>Обновить</button>
            {isEditable ? (
              <button type="button" onClick={handleDelete} className="wl-live-binding-danger">
                Удалить
              </button>
            ) : null}
            <button type="button" onClick={() => setPopover(false)}>
              Закрыть
            </button>
          </span>
        </span>
      ) : null}
    </NodeViewWrapper>
  );
}
