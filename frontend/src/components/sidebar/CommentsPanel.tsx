import { useEffect, useState } from "react";
import {
  listComments,
  createComment,
  toggleResolveComment,
  deleteComment,
  type CommentData,
} from "../../api";

type Props = { pageId: string };

export function CommentsPanel({ pageId }: Props) {
  const [items, setItems] = useState<CommentData[] | null>(null);
  const [draft, setDraft] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    listComments(pageId)
      .then((c) => { if (!cancelled) setItems(c); })
      .catch(() => { if (!cancelled) setItems([]); });
    return () => { cancelled = true; };
  }, [pageId]);

  async function handleCreate() {
    if (!draft.trim()) return;
    setCreating(true);
    try {
      const c = await createComment(pageId, draft.trim());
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
          fontSize: 12,
          fontWeight: 600,
          color: "var(--color-text-tertiary)",
          textTransform: "uppercase",
          letterSpacing: "0.5px",
        }}
      >
        Комментарии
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
          className="wl-btn wl-btn-primary"
          onClick={handleCreate}
          disabled={creating || !draft.trim()}
          style={{ fontSize: 11, padding: "5px 10px" }}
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
                padding: "8px 10px",
                borderRadius: "var(--radius-md)",
                background: c.resolved ? "var(--color-bg-secondary)" : "var(--color-bg-primary)",
                border: "1px solid var(--color-border)",
                opacity: c.resolved ? 0.6 : 1,
              }}
            >
              <p
                style={{
                  margin: "0 0 4px",
                  fontSize: 13,
                  color: "var(--color-text-primary)",
                  textDecoration: c.resolved ? "line-through" : "none",
                }}
              >
                {c.content}
              </p>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 11,
                  color: "var(--color-text-tertiary)",
                }}
              >
                <span>{new Date(c.createdAt).toLocaleString("ru-RU")}</span>
                <button
                  type="button"
                  onClick={() => handleToggle(c)}
                  style={{
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                    fontSize: 11,
                    color: c.resolved ? "var(--color-accent)" : "var(--color-text-tertiary)",
                    padding: 0,
                  }}
                >
                  {c.resolved ? "↩ Открыть" : "✓ Resolve"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(c)}
                  style={{
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                    fontSize: 11,
                    color: "var(--color-text-tertiary)",
                    padding: 0,
                  }}
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
