import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import Highlight from "@tiptap/extension-highlight";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Mention from "@tiptap/extension-mention";
import { EmbeddedTable } from "../components/editor/extensions/embeddedTable";
import { ImageBlock } from "../components/editor/extensions/imageBlock";
import { CalloutBlock } from "../components/editor/extensions/calloutBlock";
import { WikiLink } from "../components/editor/extensions/wikiLink";
import { resolveShareToken, type SharedPagePublic } from "../api";

type LoadState =
  | { kind: "loading" }
  | { kind: "ok"; page: SharedPagePublic }
  | { kind: "not-found" }
  | { kind: "revoked-or-expired" }
  | { kind: "error"; message: string };

/**
 * Stand-alone read-only renderer for `/share/:token`.
 *
 * Intentionally bypasses the main app chrome (sidebar, topbar, identity
 * onboarding) — anonymous visitors should land on a minimal document view
 * that loads fast, works without JS-heavy editing extensions, and clearly
 * communicates expiry/revocation states.
 */
export function SharedPageView() {
  const { token } = useParams<{ token: string }>();
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    if (!token) {
      setState({ kind: "not-found" });
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await resolveShareToken(token);
        if (cancelled) return;
        if (res.ok) {
          setState({ kind: "ok", page: res.page });
        } else if (res.status === 410) {
          setState({ kind: "revoked-or-expired" });
        } else {
          setState({ kind: "not-found" });
        }
      } catch (e) {
        if (!cancelled) {
          setState({ kind: "error", message: String(e instanceof Error ? e.message : e) });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (state.kind === "ok") {
      const title = state.page.title || "Без названия";
      document.title = `${title} — WikiLive (общий доступ)`;
    } else if (state.kind === "loading") {
      document.title = "Загрузка… — WikiLive";
    } else {
      document.title = "Ссылка недоступна — WikiLive";
    }
  }, [state]);

  return (
    <div style={pageShellStyle}>
      {state.kind === "loading" && <LoadingView />}
      {state.kind === "not-found" && (
        <ErrorView
          title="Ссылка не найдена"
          message="Кажется, этой ссылки не существует. Проверьте, правильно ли она скопирована."
        />
      )}
      {state.kind === "revoked-or-expired" && (
        <ErrorView
          title="Ссылка больше недоступна"
          message="Владелец страницы отозвал доступ, либо у ссылки истёк срок действия."
        />
      )}
      {state.kind === "error" && (
        <ErrorView title="Не удалось загрузить страницу" message={state.message} />
      )}
      {state.kind === "ok" && <ReadOnlyPage page={state.page} />}
    </div>
  );
}

const pageShellStyle: React.CSSProperties = {
  minHeight: "100vh",
  background: "var(--color-bg-secondary, #f8fafc)",
  padding: "24px 16px",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
};

function LoadingView() {
  return (
    <div style={{ color: "var(--color-text-tertiary)", padding: 64, fontSize: 14 }}>
      Загрузка…
    </div>
  );
}

function ErrorView({ title, message }: { title: string; message: string }) {
  return (
    <div
      style={{
        background: "var(--color-bg-primary)",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-lg)",
        boxShadow: "var(--shadow-sm)",
        padding: 32,
        marginTop: 64,
        maxWidth: 480,
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: 40, marginBottom: 12 }}>🔒</div>
      <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>{title}</h1>
      <p style={{ color: "var(--color-text-secondary)", fontSize: 14, lineHeight: 1.5 }}>
        {message}
      </p>
    </div>
  );
}

function ReadOnlyPage({ page }: { page: SharedPagePublic }) {
  const doc = safeParse(page.content);

  const editor = useEditor(
    {
      editable: false,
      content: doc ?? {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "" }] }],
      },
      extensions: [
        StarterKit.configure({
          codeBlock: { HTMLAttributes: { class: "wl-code-block" } },
        }),
        Highlight,
        Underline,
        Link.configure({ openOnClick: true, autolink: true, HTMLAttributes: { rel: "noopener" } }),
        EmbeddedTable,
        ImageBlock,
        CalloutBlock,
        WikiLink,
        Mention.configure({
          HTMLAttributes: { class: "wl-mention" },
          renderLabel({ options, node }) {
            return `${options.suggestion.char}${node.attrs.label ?? node.attrs.id}`;
          },
        }),
      ],
    },
    [page.pageId, page.revision],
  );

  return (
    <article style={articleStyle}>
      {page.coverType === "gradient" && page.coverValue && (
        <div
          style={{
            height: 140,
            borderRadius: "var(--radius-lg)",
            background: page.coverValue,
            marginBottom: 16,
          }}
        />
      )}

      <header style={{ marginBottom: 20 }}>
        <h1
          style={{
            margin: 0,
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontFamily: "var(--font-heading)",
            fontSize: 32,
            lineHeight: 1.2,
          }}
        >
          {page.icon && <span>{page.icon}</span>}
          <span>{page.title || "Без названия"}</span>
        </h1>
        <ShareMeta page={page} />
      </header>

      <div className="wl-editor wl-editor-readonly">
        <EditorContent editor={editor} />
      </div>

      <footer style={footerStyle}>
        <span>WikiLive — режим «только чтение»</span>
      </footer>
    </article>
  );
}

const articleStyle: React.CSSProperties = {
  background: "var(--color-bg-primary)",
  border: "1px solid var(--color-border)",
  borderRadius: "var(--radius-lg)",
  boxShadow: "var(--shadow-sm)",
  padding: "32px clamp(16px, 4vw, 48px)",
  width: "min(820px, 100%)",
  marginTop: 16,
};

const footerStyle: React.CSSProperties = {
  marginTop: 40,
  paddingTop: 16,
  borderTop: "1px solid var(--color-border)",
  display: "flex",
  justifyContent: "space-between",
  color: "var(--color-text-tertiary)",
  fontSize: 12,
};

function ShareMeta({ page }: { page: SharedPagePublic }) {
  const parts: string[] = [];
  if (page.sharedBy) parts.push(`поделился(ась): ${page.sharedBy}`);
  parts.push(`создана ссылка: ${formatDate(page.sharedAt)}`);
  if (page.expiresAt) parts.push(`истекает: ${formatDate(page.expiresAt)}`);
  parts.push(`обновлена: ${formatDate(page.updatedAt)}`);
  return (
    <div
      style={{
        marginTop: 8,
        color: "var(--color-text-tertiary)",
        fontSize: 12,
        display: "flex",
        flexWrap: "wrap",
        gap: 10,
      }}
    >
      {parts.map((p, i) => (
        <span key={i}>{p}</span>
      ))}
    </div>
  );
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("ru-RU", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function safeParse(s: string): unknown | null {
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
