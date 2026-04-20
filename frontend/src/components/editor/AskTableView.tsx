import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { askTable, type AskTableResponseDto, type AskRecord } from "../../api";
import { formatFieldValue } from "../../lib/fieldFormat";

/*
 * NodeView for a `/ask` block. On mount it POSTs the question to
 * `/api/ai/ask-table` and renders either the resulting mini-table or an
 * inline error. The "how the question was interpreted" row makes the LLM
 * output auditable; the Refresh button is useful for time-relative
 * questions ("tasks this week") where the same NL prompt has to be
 * re-translated against the current data.
 */

type Status = "loading" | "ok" | "error";

function humanizeFilter(res: AskTableResponseDto): string {
  const q = res.generatedQuery;
  if (!q || !q.filter) return "фильтр не применён";
  const clauses = q.filter.clauses ?? [];
  if (clauses.length === 0) return "все записи";
  const parts = clauses.map((c) => {
    const v = typeof c.value === "string" ? `"${c.value}"` : String(c.value);
    return `${c.field} ${c.op} ${v}`;
  });
  const glue = (q.filter.logic ?? "and").toLowerCase() === "or" ? " ИЛИ " : " И ";
  const sortPart = q.sort ? ` · сортировка: ${q.sort.field} ${q.sort.direction}` : "";
  return parts.join(glue) + sortPart;
}

function pickColumns(records: AskRecord[], projected: string[]): string[] {
  // Prefer order from backend projectedFields, but only keep columns that at least one row has.
  const present = new Set<string>();
  for (const r of records) {
    for (const k of Object.keys(r.fields || {})) present.add(k);
  }
  const out: string[] = [];
  for (const f of projected) {
    if (present.has(f)) out.push(f);
  }
  // Fallback: any field seen but not listed in projection (defensive).
  for (const f of present) {
    if (!out.includes(f)) out.push(f);
  }
  return out.slice(0, 8);
}

function cellText(v: unknown, fieldType?: string): string {
  if (v == null) return "—";
  if (typeof v === "boolean") return String(v);
  // formatFieldValue takes care of DateTime (ms-timestamp → DD.MM.YYYY), Number
  // (locale grouping) and object fallback. When the field type is missing or
  // unknown it just String()'s the value, so we stay safe for text-ish fields.
  const formatted = formatFieldValue(v, fieldType);
  return formatted === "" ? "—" : formatted;
}

export function AskTableView({ node, editor, deleteNode, updateAttributes }: NodeViewProps) {
  const question: string = (node.attrs.question as string) ?? "";
  const pinnedTableId: string | null = (node.attrs.tableId as string) || null;
  const isEditable = editor?.isEditable ?? true;

  const [status, setStatus] = useState<Status>("loading");
  const [result, setResult] = useState<AskTableResponseDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [editingQuestion, setEditingQuestion] = useState(false);
  const [draftQuestion, setDraftQuestion] = useState(question);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!question.trim()) {
      setStatus("error");
      setErr("пустой вопрос");
      return;
    }
    setStatus("loading");
    setErr(null);
    try {
      const res = await askTable(question, pinnedTableId);
      if (!mounted.current) return;
      setResult(res);
      if (res.ok) {
        setStatus("ok");
      } else {
        setStatus("error");
        setErr(res.error ?? "неизвестная ошибка");
      }
    } catch (e) {
      if (!mounted.current) return;
      setStatus("error");
      setErr(e instanceof Error ? e.message : String(e));
    }
  }, [question, pinnedTableId]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns = useMemo(() => {
    if (!result || !result.records) return [];
    return pickColumns(result.records, result.projectedFields ?? []);
  }, [result]);

  const filterSummary = useMemo(() => (result ? humanizeFilter(result) : ""), [result]);

  function handleRefresh() {
    void load();
  }

  function handleDelete() {
    if (deleteNode) deleteNode();
  }

  function startEditingQuestion() {
    setDraftQuestion(question);
    setEditingQuestion(true);
  }

  function saveQuestion() {
    const next = draftQuestion.trim();
    if (!next || next === question) {
      setEditingQuestion(false);
      return;
    }
    if (updateAttributes) updateAttributes({ question: next });
    setEditingQuestion(false);
  }

  return (
    <NodeViewWrapper
      data-type="ask-table"
      className="wl-ask-table"
      data-status={status}
    >
      <div className="wl-ask-header">
        <div className="wl-ask-q">
          <span className="wl-ask-icon" aria-hidden>
            /ask
          </span>
          {editingQuestion && isEditable ? (
            <input
              className="wl-ask-question-edit"
              value={draftQuestion}
              onChange={(e) => setDraftQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveQuestion();
                if (e.key === "Escape") setEditingQuestion(false);
              }}
              autoFocus
            />
          ) : (
            <span
              className="wl-ask-question"
              title={isEditable ? "Нажмите, чтобы изменить вопрос" : undefined}
              onClick={() => {
                if (isEditable) startEditingQuestion();
              }}
            >
              «{question || "(без вопроса)"}»
            </span>
          )}
        </div>
        <div className="wl-ask-actions">
          {editingQuestion ? (
            <>
              <button type="button" onClick={saveQuestion}>
                Сохранить
              </button>
              <button type="button" onClick={() => setEditingQuestion(false)}>
                Отмена
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={status === "loading"}
                title="Пересчитать (LLM заново переводит вопрос → фильтр)"
              >
                {status === "loading" ? "…" : "Обновить"}
              </button>
              {isEditable ? (
                <button type="button" className="wl-ask-danger" onClick={handleDelete}>
                  Удалить
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>

      {status === "loading" ? (
        <div className="wl-ask-body wl-ask-loading">AI переводит вопрос → фильтр таблицы…</div>
      ) : status === "error" ? (
        <div className="wl-ask-body wl-ask-error">
          <strong>Не удалось выполнить /ask:</strong> {err}
          {result?.tableName ? (
            <div className="wl-ask-meta">Таблица: {result.tableName}</div>
          ) : null}
        </div>
      ) : result ? (
        <div className="wl-ask-body">
          <div className="wl-ask-meta">
            <strong>{result.tableName ?? result.tableId ?? "таблица"}</strong>
            {" · "}
            {result.matchedRecords} {pluralRecords(result.matchedRecords)}
            {result.matchedRecords > result.records.length
              ? ` (показано ${result.records.length})`
              : ""}
            {" · "}
            <span className="wl-ask-interpretation">{filterSummary}</span>
          </div>
          {result.records.length === 0 ? (
            <div className="wl-ask-empty">Нет записей, подходящих под условия.</div>
          ) : (
            <div className="wl-ask-table-wrap">
              <table>
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.records.map((r, idx) => (
                    <tr key={r.recordId ?? idx}>
                      {columns.map((c) => (
                        <td key={c}>{cellText(r.fields?.[c], result.fieldTypes?.[c])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </NodeViewWrapper>
  );
}

function pluralRecords(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "запись";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "записи";
  return "записей";
}
