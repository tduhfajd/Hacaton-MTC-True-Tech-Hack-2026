import { useCallback, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import {
  requestDigest,
  type DigestSummary,
  type DigestTableRef,
} from "../../api";

type Props = Readonly<{ editor: Editor | null }>;

type RunState =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "error"; message: string }
  | { kind: "done"; summary: DigestSummary; builtAt: number };

/**
 * Sidebar panel that asks MWS GPT to summarise the embedded MWS Tables on the current page
 * into three parallel lists: «Сводка», «Требует внимания», «Рекомендации». Renamed from
 * «Изменения» to «Сводка» after a demo where the LLM hallucinated transitions like
 * «риск X стал Y» on data that hadn't actually changed — we never capture history, only
 * the current snapshot, so «Сводка» is the honest framing. Designed as
 * the demo-friendly «open page → ⚡ → paste bullets» flow, so it also exposes a
 * «Вставить в документ» button that drops the rendered summary directly at the current
 * caret position as a TipTap JSON block (h2 + three h3/bullet-list pairs).
 *
 * Error / empty-state contract mirrors {@code FactCheckPanel}: любая серверная проблема
 * приходит как {@code ok=false} + текстовое сообщение и рисуется как in-panel warning.
 */
export function DigestPanel({ editor }: Props) {
  const [state, setState] = useState<RunState>({ kind: "idle" });
  const editorRef = useRef<Editor | null>(editor);
  editorRef.current = editor;

  const run = useCallback(async () => {
    const ed = editorRef.current;
    if (!ed) return;
    const tables = collectTables(ed);
    if (tables.length === 0) {
      setState({
        kind: "error",
        message:
          "На странице нет встроенных таблиц — нечего суммировать. Добавьте таблицу через /table и повторите.",
      });
      return;
    }
    setState({ kind: "running" });
    try {
      const res = await requestDigest(tables, 24);
      if (!res.ok || !res.summary) {
        setState({
          kind: "error",
          message: res.error ?? "Неизвестная ошибка сервиса дайджеста.",
        });
        return;
      }
      setState({ kind: "done", summary: res.summary, builtAt: Date.now() });
    } catch (e) {
      setState({
        kind: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }, []);

  const insertIntoDocument = useCallback(() => {
    const ed = editorRef.current;
    if (!ed || state.kind !== "done") return;
    const nodes = buildDigestNodes(state.summary);
    if (nodes.length === 0) return;
    ed.chain().focus().insertContent(nodes).run();
  }, [state]);

  const totals = useMemo(() => {
    if (state.kind !== "done") return { total: 0 };
    const s = state.summary;
    return {
      total:
        s.overview.length + s.needsAttention.length + s.recommendations.length,
    };
  }, [state]);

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
        Дневной дайджест
      </h3>

      <button
        type="button"
        className="wl-btn wl-btn-primary"
        style={{ width: "100%", marginBottom: 10 }}
        onClick={() => void run()}
        disabled={state.kind === "running" || !editor}
      >
        {state.kind === "running" ? "Собираем…" : "Собрать дайджест"}
      </button>

      {state.kind === "done" && (
        <button
          type="button"
          className="wl-btn"
          style={{ width: "100%", marginBottom: 12 }}
          onClick={insertIntoDocument}
          disabled={totals.total === 0}
        >
          Вставить в документ
        </button>
      )}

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

      {state.kind === "idle" && (
        <p
          style={{
            margin: 0,
            fontSize: 12,
            color: "var(--color-text-tertiary)",
            lineHeight: 1.5,
          }}
        >
          Нажмите «Собрать дайджест», чтобы получить короткое резюме по таблицам на этой странице:
          текущая сводка, что требует внимания и что стоит сделать дальше.
        </p>
      )}

      {state.kind === "done" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <DigestGroup
            title="Сводка"
            emoji="📊"
            items={state.summary.overview}
            tone="accent"
          />
          <DigestGroup
            title="Требует внимания"
            emoji="⚠️"
            items={state.summary.needsAttention}
            tone="warning"
          />
          <DigestGroup
            title="Рекомендации"
            emoji="💡"
            items={state.summary.recommendations}
            tone="muted"
          />
          {totals.total === 0 && (
            <p style={{ margin: 0, fontSize: 12, color: "var(--color-text-tertiary)" }}>
              AI не нашёл значимых сигналов — попробуйте позже или добавьте больше таблиц.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function DigestGroup({
  title,
  emoji,
  items,
  tone,
}: {
  title: string;
  emoji: string;
  items: string[];
  tone: "accent" | "warning" | "muted";
}) {
  if (!items || items.length === 0) return null;
  const border =
    tone === "warning"
      ? "1px solid rgba(239, 68, 68, 0.3)"
      : tone === "accent"
      ? "1px solid rgba(59, 130, 246, 0.3)"
      : "1px solid var(--color-border)";
  const background =
    tone === "warning"
      ? "rgba(239, 68, 68, 0.06)"
      : tone === "accent"
      ? "rgba(59, 130, 246, 0.05)"
      : "transparent";
  return (
    <div
      style={{
        padding: "8px 10px",
        border,
        background,
        borderRadius: 6,
      }}
    >
      <div
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: "var(--color-text-secondary)",
          textTransform: "uppercase",
          letterSpacing: "0.5px",
          marginBottom: 6,
        }}
      >
        {emoji} {title}
      </div>
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.5 }}>
        {items.map((s, i) => (
          <li
            key={i}
            style={{ color: "var(--color-text-primary)", marginBottom: 4 }}
          >
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}

function collectTables(editor: Editor): DigestTableRef[] {
  const seen = new Set<string>();
  const out: DigestTableRef[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name !== "embeddedTable") return;
    const tableId = node.attrs.tableId as string | null | undefined;
    if (!tableId || seen.has(tableId)) return;
    seen.add(tableId);
    out.push({ tableId, fieldHints: null });
  });
  return out;
}

type TiptapNode = { type: string; attrs?: Record<string, unknown>; content?: TiptapNode[] };

/**
 * Build the TipTap JSON block that will be dropped into the editor when the user clicks
 * «Вставить в документ». Uses heading 2 for the card title + heading 3 per group so the
 * inserted block plays nicely with TOC and slash-menu navigation out of the box.
 */
function buildDigestNodes(summary: DigestSummary): TiptapNode[] {
  const today = new Date().toISOString().slice(0, 10);
  const nodes: TiptapNode[] = [
    heading(2, `📊 Дайджест · ${today}`),
  ];
  maybeSection(nodes, "📊 Сводка", summary.overview);
  maybeSection(nodes, "⚠️ Требует внимания", summary.needsAttention);
  maybeSection(nodes, "💡 Рекомендации", summary.recommendations);
  nodes.push({ type: "paragraph" });
  return nodes;
}

function maybeSection(acc: TiptapNode[], title: string, items: string[]) {
  if (!items || items.length === 0) return;
  acc.push(heading(3, title));
  acc.push({
    type: "bulletList",
    content: items.map((s) => ({
      type: "listItem",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: s } as unknown as TiptapNode],
        },
      ],
    })),
  });
}

function heading(level: 2 | 3, text: string): TiptapNode {
  return {
    type: "heading",
    attrs: { level },
    content: [{ type: "text", text } as unknown as TiptapNode],
  };
}
