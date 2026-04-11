import { useEffect, useState } from "react";
import {
  listVersions,
  getVersion,
  restoreVersion,
  type VersionSummary,
  type VersionDetail,
  type Page,
} from "../../api";
import { diffWords } from "../../lib/textDiff";

type Props = {
  pageId: string;
  currentRevision: number;
  onRestored: (restoredPage: Page) => void;
};

export function VersionsPanel({ pageId, currentRevision, onRestored }: Props) {
  const [items, setItems] = useState<VersionSummary[] | null>(null);
  const [selected, setSelected] = useState<VersionDetail | null>(null);
  const [prevContent, setPrevContent] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setSelected(null);
    listVersions(pageId)
      .then((v) => { if (!cancelled) setItems(v); })
      .catch(() => { if (!cancelled) setItems([]); });
    return () => { cancelled = true; };
  }, [pageId, currentRevision]);

  async function handleSelect(rev: number) {
    try {
      const detail = await getVersion(pageId, rev);
      setSelected(detail);
      if (rev > 1) {
        try {
          const prev = await getVersion(pageId, rev - 1);
          setPrevContent(extractPlainText(prev.content));
        } catch { setPrevContent(null); }
      } else {
        setPrevContent(null);
      }
    } catch { /* ignore */ }
  }

  async function handleRestore() {
    if (!selected) return;
    setRestoring(true);
    try {
      const restored = await restoreVersion(pageId, selected.revision);
      setSelected(null);
      onRestored(restored);
    } catch { /* ignore */ }
    setRestoring(false);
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
        История версий
      </h3>

      {items === null && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 36, borderRadius: "var(--radius-md)" }} />
          ))}
        </div>
      )}

      {items && items.length === 0 && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-tertiary)" }}>
          Ещё нет сохранённых версий.
        </p>
      )}

      {items && items.length > 0 && !selected && (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 2 }}>
          {items.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => handleSelect(v.revision)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  padding: "8px 10px",
                  border: "none",
                  borderRadius: "var(--radius-md)",
                  background: "transparent",
                  cursor: "pointer",
                  fontSize: 13,
                  color: "var(--color-text-primary)",
                  transition: "background var(--transition-fast)",
                }}
                onMouseOver={(e) => { e.currentTarget.style.background = "var(--color-bg-secondary)"; }}
                onMouseOut={(e) => { e.currentTarget.style.background = "transparent"; }}
              >
                <div style={{ fontWeight: 500 }}>rev {v.revision}</div>
                <div style={{ fontSize: 11, color: "var(--color-text-tertiary)", marginTop: 2 }}>
                  {new Date(v.createdAt).toLocaleString("ru-RU")}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <div className="fade-in">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 10,
            }}
          >
            <button
              type="button"
              className="wl-btn wl-btn-ghost"
              onClick={() => setSelected(null)}
              style={{ fontSize: 12 }}
            >
              ← Назад
            </button>
            <span style={{ fontSize: 12, color: "var(--color-text-tertiary)" }}>
              rev {selected.revision}
            </span>
          </div>

          <div
            style={{
              fontSize: 14,
              fontWeight: 500,
              marginBottom: 6,
              color: "var(--color-text-primary)",
            }}
          >
            {selected.title}
          </div>

          <div
            style={{
              fontSize: 11,
              color: "var(--color-text-tertiary)",
              marginBottom: 10,
            }}
          >
            {new Date(selected.createdAt).toLocaleString("ru-RU")}
          </div>

          <div
            style={{
              maxHeight: 300,
              overflow: "auto",
              fontSize: 12,
              lineHeight: "18px",
              background: "var(--color-bg-secondary)",
              borderRadius: "var(--radius-md)",
              padding: 10,
              color: "var(--color-text-secondary)",
              fontFamily: "monospace",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {prevContent !== null ? (
              diffWords(prevContent, extractPlainText(selected.content)).map((part, i) => (
                <span
                  key={i}
                  style={{
                    background:
                      part.type === "add" ? "rgba(0,180,0,0.15)" :
                      part.type === "remove" ? "rgba(220,0,0,0.12)" : "transparent",
                    textDecoration: part.type === "remove" ? "line-through" : "none",
                    color: part.type === "remove" ? "var(--color-error)" :
                           part.type === "add" ? "#0a7d0a" : undefined,
                  }}
                >
                  {part.text}
                </span>
              ))
            ) : (
              extractPlainText(selected.content)
            )}
          </div>

          <button
            type="button"
            className="wl-btn wl-btn-primary"
            onClick={handleRestore}
            disabled={restoring}
            style={{ marginTop: 10, width: "100%", fontSize: 13 }}
          >
            {restoring ? "Восстановление…" : "Восстановить эту версию"}
          </button>
        </div>
      )}
    </div>
  );
}

function extractPlainText(contentJson: string): string {
  try {
    const doc = JSON.parse(contentJson) as { content?: Array<{ content?: Array<{ text?: string }> }> };
    if (!doc.content) return "(пусто)";
    return doc.content
      .map((block) =>
        block.content
          ? block.content.map((n) => n.text ?? "").join("")
          : ""
      )
      .filter(Boolean)
      .join("\n");
  } catch {
    return contentJson.slice(0, 500);
  }
}
