import { useEffect, useState } from "react";
import { listTables, getTableViews, type TableSummary, type TableView } from "../../api";

type Props = Readonly<{
  open: boolean;
  onClose: () => void;
  onPick: (table: TableSummary & { viewId?: string | null; viewType?: string }) => void;
}>;

export function TablePickerModal({ open, onClose, onPick }: Props) {
  const [tables, setTables] = useState<TableSummary[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedTable, setSelectedTable] = useState<TableSummary | null>(null);
  const [views, setViews] = useState<TableView[]>([]);
  const [viewsLoading, setViewsLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setErr(null);
    setSelectedTable(null);
    setViews([]);
    listTables()
      .then(setTables)
      .catch((e) => setErr(String(e.message)))
      .finally(() => setLoading(false));
  }, [open]);

  function selectTable(t: TableSummary) {
    setSelectedTable(t);
    setViewsLoading(true);
    getTableViews(t.id)
      .then((v) => setViews(v))
      .catch(() => setViews([]))
      .finally(() => setViewsLoading(false));
  }

  function pickWithView(viewId?: string | null, viewType?: string) {
    if (!selectedTable) return;
    onPick({ ...selectedTable, viewId: viewId ?? selectedTable.defaultViewId ?? null, viewType: viewType ?? "Grid" });
    onClose();
  }

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" className="wl-modal-overlay" onClick={onClose}>
      <div className="wl-modal" style={{ padding: 20, minWidth: 360 }} onClick={(e) => e.stopPropagation()}>
        <h2
          style={{
            margin: "0 0 12px",
            fontFamily: "var(--font-heading)",
            fontSize: 18,
            fontWeight: 500,
          }}
        >
          {selectedTable ? `${selectedTable.name} — выберите представление` : "Таблица MWS Tables"}
        </h2>

        {!selectedTable && (
          <>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--color-text-tertiary)" }}>
              Выберите таблицу, затем представление (view).
            </p>
            {loading && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {[1, 2].map((i) => (
                  <div key={i} className="skeleton" style={{ height: 48, borderRadius: "var(--radius-lg)" }} />
                ))}
              </div>
            )}
            {err && <p style={{ color: "var(--color-error)", fontSize: 13 }}>{err}</p>}
            {!loading && !err && (
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                {tables.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      className="wl-btn"
                      onClick={() => selectTable(t)}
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
                        flexDirection: "column",
                        alignItems: "flex-start",
                        transition: "background var(--transition-fast)",
                      }}
                      onMouseOver={(e) => { e.currentTarget.style.background = "var(--color-bg-secondary)"; }}
                      onMouseOut={(e) => { e.currentTarget.style.background = "var(--color-bg-primary)"; }}
                    >
                      <span style={{ fontWeight: 500, fontSize: 14 }}>📊 {t.name}</span>
                      <span style={{ fontSize: 11, color: "var(--color-text-tertiary)", fontFamily: "monospace" }}>
                        {t.id}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {selectedTable && (
          <>
            {viewsLoading && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {[1, 2].map((i) => (
                  <div key={i} className="skeleton" style={{ height: 40, borderRadius: "var(--radius-lg)" }} />
                ))}
              </div>
            )}
            {!viewsLoading && views.length > 0 && (
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                {views.map((v) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      className="wl-btn"
                      onClick={() => pickWithView(v.id, v.type)}
                      style={{
                        width: "100%",
                        textAlign: "left",
                        padding: "8px 12px",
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
                      <span style={{ fontWeight: 500, fontSize: 13 }}>
                        {v.type === "Kanban" ? "📋" : v.type === "Calendar" ? "📅" : v.type === "Gallery" ? "◫" : v.type === "Gantt" ? "▰" : v.type === "Form" ? "📝" : "📊"} {v.name}
                      </span>
                      <span style={{ fontSize: 11, color: "var(--color-text-tertiary)", marginLeft: 8 }}>
                        {v.type}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!viewsLoading && views.length === 0 && (
              <p style={{ fontSize: 13, color: "var(--color-text-tertiary)", margin: "8px 0" }}>
                Представления не найдены — будет использован вид по умолчанию.
              </p>
            )}
            <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
              <button type="button" className="wl-btn wl-btn-ghost" onClick={() => setSelectedTable(null)}>
                ← Назад
              </button>
              {views.length === 0 && !viewsLoading && (
                <button type="button" className="wl-btn wl-btn-primary" onClick={() => pickWithView(null)}>
                  Вставить
                </button>
              )}
            </div>
          </>
        )}

        {!selectedTable && (
          <div style={{ marginTop: 16, textAlign: "right" }}>
            <button type="button" className="wl-btn wl-btn-ghost" onClick={onClose}>
              Отмена
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
