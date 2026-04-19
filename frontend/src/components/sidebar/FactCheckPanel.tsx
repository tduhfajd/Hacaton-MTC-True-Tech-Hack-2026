import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { factCheck, type FactCheckIssue, type FactCheckTableRef } from "../../api";
import {
  setFactCheckIssues,
  type FactCheckHighlightIssue,
} from "../editor/extensions/factCheckHighlight";

type Props = Readonly<{ editor: Editor | null }>;

type RunState =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "error"; message: string }
  | { kind: "done"; issues: FactCheckIssue[]; checkedAt: number };

/**
 * Sidebar panel that orchestrates the fact-check linter.
 *
 * Flow:
 *   1. Walks the editor doc to collect plain text + the list of embedded tables
 *      (we skip {@code askTable} — those are live questions, not static data the LLM
 *      should diff against).
 *   2. Calls {@code POST /api/ai/fact-check} with that payload.
 *   3. Pushes the resulting issues into the {@code factCheckHighlight} extension so
 *      each quoted claim gets an inline underline in the editor.
 *   4. Renders a grouped list in the sidebar — mismatches first, confirmed matches
 *      below, each card clickable to scroll the editor to the claim.
 *
 * The panel also clears editor highlights on unmount / page switch so a stale set of
 * issues never outlives a navigation.
 */
export function FactCheckPanel({ editor }: Props) {
  const [state, setState] = useState<RunState>({ kind: "idle" });
  const editorRef = useRef<Editor | null>(editor);
  editorRef.current = editor;

  const clearHighlights = useCallback(() => {
    const ed = editorRef.current;
    if (ed) setFactCheckIssues(ed, []);
  }, []);

  useEffect(() => {
    return () => clearHighlights();
  }, [clearHighlights]);

  const run = useCallback(async () => {
    const ed = editorRef.current;
    if (!ed) return;
    const pageText = ed.getText();
    if (!pageText || pageText.trim().length < 20) {
      setState({
        kind: "error",
        message: "Слишком мало текста для проверки (минимум ~20 символов).",
      });
      return;
    }
    const tables = collectTables(ed);
    if (tables.length === 0) {
      setState({
        kind: "error",
        message: "На странице нет встроенных таблиц — нечего сверять.",
      });
      return;
    }

    setState({ kind: "running" });
    clearHighlights();

    try {
      const res = await factCheck(pageText, tables);
      if (!res.ok) {
        setState({
          kind: "error",
          message: res.error ?? "Неизвестная ошибка сервиса fact-check.",
        });
        return;
      }
      const issues = res.issues ?? [];
      setState({ kind: "done", issues, checkedAt: Date.now() });
      pushHighlights(ed, issues);
    } catch (e) {
      setState({
        kind: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }, [clearHighlights]);

  const { mismatchCount, matchCount } = useMemo(() => {
    if (state.kind !== "done") return { mismatchCount: 0, matchCount: 0 };
    let m = 0;
    let ok = 0;
    for (const i of state.issues) {
      if (i.isMismatch) m++;
      else ok++;
    }
    return { mismatchCount: m, matchCount: ok };
  }, [state]);

  const focusClaim = useCallback((claim: string) => {
    const ed = editorRef.current;
    if (!ed || !claim) return;
    const text = ed.state.doc.textBetween(0, ed.state.doc.content.size, "\n");
    const idx = text.indexOf(claim);
    if (idx < 0) return;
    const pos = Math.max(1, idx + 1);
    ed.chain()
      .focus()
      .setTextSelection({ from: pos, to: pos + claim.length })
      .scrollIntoView()
      .run();
  }, []);

  return (
    <div>
      <h3
        style={{
          margin: "0 0 10px",
          fontSize: 12,
          fontWeight: 600,
          color: "var(--color-text-tertiary)",
          textTransform: "uppercase",
          letterSpacing: "0.5px",
        }}
      >
        Проверка фактов
      </h3>

      <button
        type="button"
        className="wl-btn wl-btn-primary"
        style={{ width: "100%", marginBottom: 12 }}
        onClick={() => void run()}
        disabled={state.kind === "running" || !editor}
      >
        {state.kind === "running" ? "Проверяем…" : "Проверить факты"}
      </button>

      {state.kind === "error" && (
        <p
          style={{
            margin: 0,
            padding: "8px 10px",
            fontSize: 12,
            color: "var(--color-error)",
            background: "rgba(239, 68, 68, 0.08)",
            border: "1px solid rgba(239, 68, 68, 0.3)",
            borderRadius: 6,
          }}
        >
          {state.message}
        </p>
      )}

      {state.kind === "done" && (
        <>
          <p
            style={{
              margin: "0 0 10px",
              fontSize: 12,
              color: "var(--color-text-tertiary)",
            }}
          >
            Найдено расхождений: <strong>{mismatchCount}</strong>
            {matchCount > 0 && <> · подтверждено: {matchCount}</>}
          </p>
          {state.issues.length === 0 && (
            <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-secondary)" }}>
              Проверяемых утверждений не найдено.
            </p>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[...state.issues]
              .sort((a, b) => Number(b.isMismatch) - Number(a.isMismatch))
              .map((iss, idx) => (
                <IssueCard
                  key={`${iss.tableId}-${idx}`}
                  issue={iss}
                  onClick={() => focusClaim(iss.claim)}
                />
              ))}
          </div>
        </>
      )}
    </div>
  );
}

function IssueCard({ issue, onClick }: { issue: FactCheckIssue; onClick: () => void }) {
  const mismatch = issue.isMismatch;
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "block",
        width: "100%",
        textAlign: "left",
        padding: "8px 10px",
        background: mismatch ? "rgba(239, 68, 68, 0.06)" : "rgba(59, 130, 246, 0.05)",
        border: mismatch
          ? "1px solid rgba(239, 68, 68, 0.35)"
          : "1px solid rgba(59, 130, 246, 0.3)",
        borderRadius: 6,
        cursor: "pointer",
        font: "inherit",
        color: "inherit",
      }}
    >
      <div
        style={{
          fontSize: 10,
          fontWeight: 600,
          letterSpacing: "0.5px",
          textTransform: "uppercase",
          color: mismatch ? "var(--color-error)" : "var(--color-accent)",
          marginBottom: 4,
        }}
      >
        {mismatch ? "Расхождение" : "Совпадает"}
        {issue.tableName ? ` · ${issue.tableName}` : null}
      </div>
      <div
        style={{
          fontSize: 13,
          fontWeight: 500,
          color: "var(--color-text-primary)",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        «{humanizeTimestamps(issue.claim)}»
      </div>
      <div style={{ fontSize: 12, color: "var(--color-text-secondary)", marginTop: 3 }}>
        {formatCompare(issue)}
      </div>
      {issue.explanation && (
        <div
          style={{
            fontSize: 11,
            color: "var(--color-text-tertiary)",
            marginTop: 4,
            lineHeight: 1.35,
          }}
        >
          {issue.explanation}
        </div>
      )}
    </button>
  );
}

function formatCompare(issue: FactCheckIssue): string {
  const left = humanizeTimestamps(issue.claimValue ?? "—");
  const right = humanizeTimestamps(issue.tableValue ?? "—");
  const field = issue.field ? ` (${issue.field})` : "";
  return `в тексте: ${left} · в таблице${field}: ${right}`;
}

/**
 * Заменяет в строке все последовательности из 13+ цифр (почти наверняка
 * ms-timestamp от MWS Tables DateTime) на локализованную дату `DD.MM.YYYY`.
 * LLM в snapshot таблицы видит сырые timestamp-числа и цитирует их в ответе —
 * без этой косметики пользователь видит `1775422800000` вместо `07.04.2026`.
 */
function humanizeTimestamps(input: string): string {
  if (!input) return input;
  return input.replace(/\b\d{13,}\b/g, (raw) => {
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

function collectTables(editor: Editor): FactCheckTableRef[] {
  const seen = new Set<string>();
  const out: FactCheckTableRef[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name !== "embeddedTable") return;
    const tableId = node.attrs.tableId as string | null | undefined;
    if (!tableId || seen.has(tableId)) return;
    seen.add(tableId);
    out.push({ tableId, fieldHints: null });
  });
  return out;
}

function pushHighlights(editor: Editor, issues: FactCheckIssue[]): void {
  const hl: FactCheckHighlightIssue[] = issues
    .filter((i) => i.claim && i.claim.length >= 2)
    .map((i, idx) => ({
      id: `fc-${idx}`,
      claim: i.claim,
      isMismatch: i.isMismatch,
      tooltip: buildTooltip(i),
    }));
  setFactCheckIssues(editor, hl);
}

function buildTooltip(i: FactCheckIssue): string {
  const head = i.isMismatch ? "Расхождение с таблицей" : "Подтверждено по таблице";
  const compare = formatCompare(i);
  return i.explanation ? `${head}\n${compare}\n${i.explanation}` : `${head}\n${compare}`;
}
