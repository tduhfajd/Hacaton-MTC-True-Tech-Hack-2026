import { useCallback, useEffect, useRef, useState } from "react";
import type { NodeViewProps } from "@tiptap/react";
import { NodeViewWrapper } from "@tiptap/react";
import { getTableRecords, getTableFields, updateTableRow } from "../../api";

type RecordRow = { recordId?: string; fields: Record<string, unknown> };
type SortDir = "asc" | "desc" | null;

export function EmbeddedTableView({ node }: NodeViewProps) {
  const tableId = node.attrs.tableId ?? "";
  const viewId = node.attrs.viewId ?? null;
  const viewType: string = node.attrs.viewType ?? "Grid";
  const tableName = node.attrs.tableName ?? tableId;
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>(null);
  const [filterCol, setFilterCol] = useState<string | null>(null);
  const [filterVal, setFilterVal] = useState("");
  const [editCell, setEditCell] = useState<{ row: number; col: string } | null>(null);
  const [editValue, setEditValue] = useState("");
  const [fieldOrder, setFieldOrder] = useState<string[]>([]);
  const editRef = useRef<HTMLInputElement>(null);
  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    if (!tableId) { setErr("Не указан tableId"); setLoading(false); return; }
    setLoading(true);
    setErr(null);
    try {
      const [json, fields] = await Promise.all([
        getTableRecords(tableId, viewId || undefined),
        getTableFields(tableId).catch(() => []),
      ]);
      const recs = (json?.data?.records ?? []) as RecordRow[];
      setRecords(recs);
      if (fields.length > 0) {
        setFieldOrder(fields.map((f) => f.name));
      }
      lastLoad.current = Date.now();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [tableId, viewId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    function onFocus() {
      if (Date.now() - lastLoad.current > 15_000) void load();
    }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  const columns = fieldOrder.length > 0 ? fieldOrder : collectColumns(records);

  let displayRecords = [...records];
  if (filterCol && filterVal) {
    const q = filterVal.toLowerCase();
    displayRecords = displayRecords.filter((r) => {
      const v = r.fields[filterCol!];
      return String(v ?? "").toLowerCase().includes(q);
    });
  }
  if (sortCol && sortDir) {
    displayRecords.sort((a, b) => {
      const va = a.fields[sortCol!];
      const vb = b.fields[sortCol!];
      const sa = va == null ? "" : String(va);
      const sb = vb == null ? "" : String(vb);
      const numA = Number(sa), numB = Number(sb);
      const cmp = !isNaN(numA) && !isNaN(numB) ? numA - numB : sa.localeCompare(sb, "ru");
      return sortDir === "asc" ? cmp : -cmp;
    });
  }

  function toggleSort(col: string) {
    if (sortCol === col) {
      setSortDir(sortDir === "asc" ? "desc" : sortDir === "desc" ? null : "asc");
      if (sortDir === "desc") setSortCol(null);
    } else {
      setSortCol(col);
      setSortDir("asc");
    }
  }

  function startEdit(rowIdx: number, col: string) {
    const rec = displayRecords[rowIdx];
    setEditCell({ row: rowIdx, col });
    setEditValue(rec ? String(rec.fields[col] ?? "") : "");
    setTimeout(() => editRef.current?.focus(), 30);
  }

  function commitEdit() {
    if (!editCell) return;
    const rec = displayRecords[editCell.row];
    if (rec) {
      const oldVal = String(rec.fields[editCell.col] ?? "");
      if (oldVal !== editValue) {
        rec.fields[editCell.col] = editValue;
        setRecords([...records]);
        if (rec.recordId && tableId) {
          updateTableRow(tableId, rec.recordId, { [editCell.col]: editValue }).catch((e) =>
            console.error("Failed to persist cell edit:", e)
          );
        }
      }
    }
    setEditCell(null);
  }

  const timeSince = lastLoad.current
    ? Math.round((Date.now() - lastLoad.current) / 1000)
    : null;

  return (
    <NodeViewWrapper className="embedded-table-block">
      <div
        style={{
          border: "1px solid var(--color-border)",
          borderRadius: "var(--radius-lg)",
          padding: 12,
          background: "var(--color-bg-secondary)",
          margin: "8px 0",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-text-primary)" }}>
            {viewType === "Gallery" ? "🖼" : viewType === "Kanban" ? "📋" : "📊"} {tableName}
            {viewType !== "Grid" && <span style={{ fontSize: 11, fontWeight: 400, color: "var(--color-text-tertiary)", marginLeft: 6 }}>({viewType})</span>}
          </span>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {filterCol && (
              <input
                className="wl-input"
                placeholder={`Фильтр: ${filterCol}`}
                value={filterVal}
                onChange={(e) => setFilterVal(e.target.value)}
                style={{ fontSize: 11, padding: "3px 6px", width: 140 }}
              />
            )}
            <button type="button" className="wl-btn wl-btn-ghost" onClick={() => void load()} style={{ fontSize: 11 }}>
              ↻ Обновить
            </button>
          </div>
        </div>

        {loading && (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 24, borderRadius: "var(--radius-sm)" }} />
            ))}
          </div>
        )}
        {err && (
          <div className="wl-banner wl-banner-warning" style={{ fontSize: 12 }}>{err}</div>
        )}

        {!loading && !err && records.length > 0 && viewType === "Gallery" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
            {displayRecords.map((r, ri) => {
              const firstCol = columns[0];
              const cardTitle = firstCol ? formatCell(r.fields[firstCol]) : `#${ri + 1}`;
              return (
                <div
                  key={r.recordId ?? ri}
                  style={{
                    border: "1px solid var(--color-border)",
                    borderRadius: "var(--radius-lg)",
                    padding: 12,
                    background: "var(--color-bg-primary)",
                    fontSize: 13,
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8, color: "var(--color-text-primary)" }}>
                    {cardTitle}
                  </div>
                  {columns.slice(1).map((c) => {
                    const val = formatCell(r.fields[c]);
                    if (!val) return null;
                    return (
                      <div key={c} style={{ marginBottom: 4 }}>
                        <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>{c}: </span>
                        <span style={{ color: "var(--color-text-secondary)" }}>{val}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {!loading && !err && records.length > 0 && viewType === "Kanban" && (() => {
          const groupCol = detectGroupColumn(columns, displayRecords);
          const cardTitleCol = columns.find((c) => c !== groupCol) ?? columns[0];
          const detailCols = columns.filter((c) => c !== groupCol && c !== cardTitleCol);
          const lanes = new Map<string, RecordRow[]>();
          for (const r of displayRecords) {
            const key = formatCell(r.fields[groupCol]) || "—";
            if (!lanes.has(key)) lanes.set(key, []);
            lanes.get(key)!.push(r);
          }
          const laneColors: Record<string, string> = {};
          const palette = ["#e0f2fe", "#fef3c7", "#d1fae5", "#fce7f3", "#ede9fe", "#ffedd5", "#e0e7ff", "#f1f5f9"];
          let ci = 0;
          for (const k of lanes.keys()) { laneColors[k] = palette[ci % palette.length]; ci++; }
          return (
            <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 4 }}>
              {Array.from(lanes.entries()).map(([laneKey, laneRecords]) => (
                <div
                  key={laneKey}
                  style={{
                    minWidth: 200,
                    maxWidth: 280,
                    flex: "1 0 200px",
                    background: laneColors[laneKey] ?? "#f1f5f9",
                    borderRadius: "var(--radius-lg)",
                    padding: 10,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>{laneKey}</span>
                    <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.7, background: "rgba(0,0,0,0.08)", borderRadius: 10, padding: "1px 7px" }}>
                      {laneRecords.length}
                    </span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {laneRecords.map((r, ri) => (
                      <div
                        key={r.recordId ?? ri}
                        style={{
                          background: "var(--color-bg-primary)",
                          border: "1px solid var(--color-border)",
                          borderRadius: "var(--radius-md, 6px)",
                          padding: "8px 10px",
                          fontSize: 13,
                          boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                        }}
                      >
                        <div style={{ fontWeight: 600, marginBottom: detailCols.length ? 4 : 0, color: "var(--color-text-primary)" }}>
                          {formatCell(r.fields[cardTitleCol]) || `#${ri + 1}`}
                        </div>
                        {detailCols.map((c) => {
                          const val = formatCell(r.fields[c]);
                          if (!val) return null;
                          return (
                            <div key={c} style={{ fontSize: 11, marginBottom: 2, color: "var(--color-text-secondary)" }}>
                              <span style={{ color: "var(--color-text-tertiary)" }}>{c}: </span>{val}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}

        {!loading && !err && records.length > 0 && viewType !== "Gallery" && viewType !== "Kanban" && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th
                      key={c}
                      onClick={() => toggleSort(c)}
                      onContextMenu={(e) => { e.preventDefault(); setFilterCol(filterCol === c ? null : c); setFilterVal(""); }}
                      style={{
                        textAlign: "left",
                        borderBottom: "2px solid var(--color-border)",
                        padding: "6px 8px",
                        color: "var(--color-text-secondary)",
                        cursor: "pointer",
                        userSelect: "none",
                        whiteSpace: "nowrap",
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                      title="Клик — сортировка · ПКМ — фильтр"
                    >
                      {c}{" "}
                      {sortCol === c && sortDir === "asc" && "↑"}
                      {sortCol === c && sortDir === "desc" && "↓"}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {displayRecords.map((r, ri) => (
                  <tr key={r.recordId ?? ri}>
                    {columns.map((c) => (
                      <td
                        key={c}
                        onDoubleClick={() => startEdit(ri, c)}
                        style={{
                          borderBottom: "1px solid var(--color-border)",
                          padding: "5px 8px",
                          cursor: "default",
                          background: editCell?.row === ri && editCell?.col === c
                            ? "var(--color-bg-primary)"
                            : "transparent",
                        }}
                        title="Двойной клик — редактировать"
                      >
                        {editCell?.row === ri && editCell?.col === c ? (
                          <input
                            ref={editRef}
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={commitEdit}
                            onKeyDown={(e) => { if (e.key === "Enter") commitEdit(); if (e.key === "Escape") setEditCell(null); }}
                            style={{
                              width: "100%",
                              border: "1px solid var(--color-accent)",
                              borderRadius: "var(--radius-sm)",
                              padding: "2px 4px",
                              fontSize: 13,
                              outline: "none",
                            }}
                          />
                        ) : (
                          formatCell(r.fields[c])
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Metadata footer (I7) */}
        {!loading && !err && (
          <div
            style={{
              marginTop: 6,
              fontSize: 11,
              color: "var(--color-text-tertiary)",
              display: "flex",
              gap: 12,
            }}
          >
            <span>{displayRecords.length} строк{filterVal ? ` (из ${records.length})` : ""}</span>
            {timeSince !== null && <span>Обновлено {timeSince < 60 ? `${timeSince} сек` : `${Math.round(timeSince / 60)} мин`} назад</span>}
            {viewId && <span>View: {viewId}</span>}
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
}

function detectGroupColumn(columns: string[], records: RecordRow[]): string {
  let best = columns[0];
  let bestRatio = Infinity;
  for (const col of columns) {
    const unique = new Set(records.map((r) => formatCell(r.fields[col])));
    const ratio = unique.size / Math.max(records.length, 1);
    if (unique.size >= 2 && ratio < bestRatio) {
      bestRatio = ratio;
      best = col;
    }
  }
  return best;
}

function collectColumns(records: RecordRow[]): string[] {
  const keys = new Set<string>();
  for (const r of records) {
    if (r.fields) Object.keys(r.fields).forEach((k) => keys.add(k));
  }
  return Array.from(keys);
}

function formatCell(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
