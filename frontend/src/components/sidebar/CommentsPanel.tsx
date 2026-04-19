import { useEffect, useState } from "react";
import {
  listComments,
  createComment,
  toggleResolveComment,
  deleteComment,
  type CommentData,
} from "../../api";
import { useIdentity } from "../../hooks/useIdentity";

type Props = Readonly<{ pageId: string }>;

export function CommentsPanel({ pageId }: Props) {
  const [items, setItems] = useState<CommentData[] | null>(null);
  const [draft, setDraft] = useState("");
  const [creating, setCreating] = useState(false);
  const identity = useIdentity();

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    listComments(pageId)
      .then((c) => { if (!cancelled) setItems(c); })
      .catch(() => { if (!cancelled) setItems([]); });
    return () => { cancelled = true; };
  }, [pageId]);

  useEffect(() => {
    const onCreated = (event: Event) => {
      const detail = (event as CustomEvent<CommentData>).detail;
      if (!detail || detail.pageId !== pageId) return;
      setItems((prev) => {
        if (prev?.some((x) => x.id === detail.id)) return prev;
        return [detail, ...(prev ?? [])];
      });
    };
    globalThis.addEventListener("wikilive-comment-created", onCreated);
    return () => globalThis.removeEventListener("wikilive-comment-created", onCreated);
  }, [pageId]);

  async function handleCreate() {
    if (!draft.trim()) return;
    setCreating(true);
    try {
      const c = await createComment(pageId, draft.trim(), undefined, undefined, identity.name);
      setItems((prev) => [c, ...(prev ?? [])]);
      setDraft("");
    } catch { /* ignore */ }
    setCreating(false);
  }

  async function handleToggle(c: CommentData) {
    try {
      const updated = await toggleResolveComment(pageId, c.id);
      setItems((prev) => prev?.map((x) => (x.id === c.id ? updated : x)) ?? []);
    } catch { /* ignore */ }
  }

  async function handleDelete(c: CommentData) {
    try {
      await deleteComment(pageId, c.id);
      setItems((prev) => prev?.filter((x) => x.id !== c.id) ?? []);
    } catch { /* ignore */ }
  }

  return (
    <div>
      <h3
        style={{
          margin: "0 0 10px",
          fontSize: 14,
          fontWeight: 600,
          color: "var(--color-text-primary)",
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <span style={{ color: "var(--color-violet)" }}>💬</span> Комментарии
      </h3>

      {/* New comment */}
      <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
        <input
          className="wl-input"
          placeholder="Новый комментарий…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); }}
          style={{ flex: 1, fontSize: 12, padding: "5px 8px" }}
        />
        <button
          type="button"
          className="wl-btn"
          onClick={handleCreate}
          disabled={creating || !draft.trim()}
          style={{ fontSize: 11, padding: "5px 10px", background: "var(--color-violet)", color: "#fff" }}
        >
          →
        </button>
      </div>

      {items === null && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {[1, 2].map((i) => (
            <div key={i} className="skeleton" style={{ height: 40, borderRadius: "var(--radius-md)" }} />
          ))}
        </div>
      )}

      {items && items.length === 0 && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-tertiary)" }}>
          Нет комментариев. Добавьте первый!
        </p>
      )}

      {items && items.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {items.map((c) => (
            <div
              key={c.id}
              style={{
                padding: "10px 12px",
                borderRadius: "var(--radius-md)",
                background: c.resolved ? "var(--color-bg-secondary)" : "var(--color-bg-primary)",
                border: c.resolved ? "1px solid var(--color-border)" : "1px solid var(--color-violet-border)",
                opacity: c.resolved ? 0.6 : 1,
              }}
            >
              <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <span style={{
                  width: 24, height: 24, borderRadius: "50%",
                  background: "var(--color-violet)", color: "#fff",
                  fontSize: 11, fontWeight: 700,
                  display: "inline-flex", alignItems: "center", justifyContent: "center",
                  flexShrink: 0,
                }}>
                  {(c.author ?? "U").slice(0, 1).toUpperCase()}
                </span>
                <div style={{ flex: 1 }}>
                  <p style={{
                    margin: "0 0 4px", fontSize: 13,
                    color: "var(--color-text-primary)",
                    textDecoration: c.resolved ? "line-through" : "none",
                  }}>
                    {c.content}
                  </p>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: "var(--color-text-tertiary)" }}>
                    <span>{new Date(c.createdAt).toLocaleString("ru-RU")}</span>
                    <button type="button" onClick={() => handleToggle(c)} style={{
                      background: "transparent", border: "none", cursor: "pointer", fontSize: 11, padding: 0,
                      color: c.resolved ? "var(--color-violet)" : "var(--color-text-tertiary)",
                    }}>
                      {c.resolved ? "↩ Открыть" : "✓ Resolve"}
                    </button>
                    <button type="button" onClick={() => handleDelete(c)} style={{
                      background: "transparent", border: "none", cursor: "pointer", fontSize: 11, padding: 0,
                      color: "var(--color-text-tertiary)",
                    }}>
                      ✕
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
