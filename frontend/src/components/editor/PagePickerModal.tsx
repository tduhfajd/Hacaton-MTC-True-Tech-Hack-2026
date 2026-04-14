import { useEffect, useMemo, useState } from "react";
import { listPages, type PageSummary } from "../../api";

type Props = Readonly<{
  open: boolean;
  currentPageId: string;
  onClose: () => void;
  onPick: (page: PageSummary) => void;
}>;

export function PagePickerModal({ open, currentPageId, onClose, onPick }: Props) {
  const [pages, setPages] = useState<PageSummary[]>([]);
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQ("");
    setLoading(true);
    setErr(null);
    listPages()
      .then(setPages)
      .catch((e) => setErr(String(e.message)))
      .finally(() => setLoading(false));
  }, [open]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return pages
      .filter((p) => p.id !== currentPageId)
      .filter((p) => !needle || p.title.toLowerCase().includes(needle));
  }, [pages, q, currentPageId]);

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" className="wl-modal-overlay" onClick={onClose}>
      <div className="wl-modal" style={{ padding: 20 }} onClick={(e) => e.stopPropagation()}>
        <h2
          style={{
            margin: "0 0 8px",
            fontFamily: "var(--font-heading)",
            fontSize: 18,
            fontWeight: 500,
          }}
        >
          Ссылка на страницу
        </h2>
        <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--color-text-tertiary)" }}>
          Выберите страницу — вставится внутренняя ссылка.
        </p>
        <input
          type="search"
          className="wl-input"
          placeholder="Поиск по названию…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
          style={{ width: "100%", marginBottom: 12 }}
        />
        {loading && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 40, borderRadius: "var(--radius-lg)" }} />
            ))}
          </div>
        )}
        {err && <p style={{ color: "var(--color-error)", fontSize: 13 }}>{err}</p>}
        {!loading && !err && filtered.length === 0 && (
          <p style={{ color: "var(--color-text-tertiary)", fontSize: 13 }}>Нет совпадений.</p>
        )}
        {!loading && !err && filtered.length > 0 && (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 4, maxHeight: 320, overflowY: "auto" }}>
            {filtered.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="wl-btn"
                  onClick={() => {
                    onPick(p);
                    onClose();
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "10px 12px",
                    border: "1px solid var(--color-border)",
                    borderRadius: "var(--radius-lg)",
                    background: "var(--color-bg-primary)",
                    height: "auto",
                    cursor: "pointer",
                    justifyContent: "flex-start",
                    transition: "background var(--transition-fast)",
                  }}
                  onMouseOver={(e) => { e.currentTarget.style.background = "var(--color-bg-secondary)"; }}
                  onMouseOut={(e) => { e.currentTarget.style.background = "var(--color-bg-primary)"; }}
                >
                  <span style={{ fontWeight: 500, fontSize: 14 }}>{p.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div style={{ marginTop: 16, textAlign: "right" }}>
          <button type="button" className="wl-btn wl-btn-ghost" onClick={onClose}>
            Отмена
          </button>
        </div>
      </div>
    </div>
  );
}
