import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { NodeViewProps } from "@tiptap/react";
import { NodeViewWrapper } from "@tiptap/react";
import type { HocuspocusProvider } from "@hocuspocus/provider";
import { getTableRecords, getTableFields, updateTableRow, type TableField } from "../../api";

/**
 * Remote cell focus broadcast by a peer via Y.js awareness.
 * See ADR-019 — C2-lite Presence for the wire format.
 */
type RemoteCellFocus = {
  clientId: number;
  name: string;
  color: string;
  recordId: string;
  fieldId: string;
};

type RecordRow = { recordId?: string; fields: Record<string, unknown> };
type SortDir = "asc" | "desc" | null;
type DisplayMode = "Grid" | "Gallery" | "Kanban" | "Bar" | "Line" | "Donut" | "Calendar";
type ChartDatum = { label: string; value: number };
type FieldMeta = { name: string; type: string };
const COUNT_METRIC = "__count__";

const DISPLAY_MODES: Array<{ id: DisplayMode; label: string; icon: string }> = [
  { id: "Grid", label: "Таблица", icon: "▦" },
  { id: "Gallery", label: "Карточки", icon: "◫" },
  { id: "Kanban", label: "Канбан", icon: "☰" },
  { id: "Bar", label: "Столбцы", icon: "▇" },
  { id: "Line", label: "Линия", icon: "〰" },
  { id: "Donut", label: "Кольцо", icon: "◔" },
  { id: "Calendar", label: "Календарь", icon: "📅" },
];

export function EmbeddedTableView({ node, updateAttributes, editor }: NodeViewProps) {
  const isEditable = editor?.isEditable ?? true;
  const tableId = node.attrs.tableId ?? "";
  const viewId = node.attrs.viewId ?? null;
  const sourceViewType: string = node.attrs.viewType ?? "Grid";
  const displayMode = normalizeDisplayMode(node.attrs.displayMode ?? sourceViewType);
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
  const [editErr, setEditErr] = useState<string | null>(null);
  const [fieldOrder, setFieldOrder] = useState<string[]>([]);
  const [fieldMeta, setFieldMeta] = useState<FieldMeta[]>([]);
  const [labelCol, setLabelCol] = useState<string>("");
  const [metricCol, setMetricCol] = useState<string>("");
  const editRef = useRef<HTMLInputElement>(null);
  const lastLoad = useRef(0);

  // C2-lite presence (ADR-019): a peer's edit focus on a specific cell
  // of THIS embedded table, rendered as a coloured overlay + dot avatar.
  const presenceProvider = (editor?.storage as
    | { collabPresence?: { provider?: HocuspocusProvider | null } }
    | undefined)?.collabPresence?.provider ?? null;
  const [remoteFocus, setRemoteFocus] = useState<RemoteCellFocus[]>([]);

  useEffect(() => {
    const awareness = presenceProvider?.awareness;
    if (!awareness) return;
    const myClientId = awareness.clientID;
    const sync = () => {
      const items: RemoteCellFocus[] = [];
      awareness.getStates().forEach(
        (state: Record<string, unknown>, clientId: number) => {
          if (clientId === myClientId) return;
          const cf = state.cellFocus as
            | { tableId?: string; recordId?: string; fieldId?: string }
            | null
            | undefined;
          if (!cf || cf.tableId !== tableId || !cf.recordId || !cf.fieldId) return;
          const u = state.user as { name?: string; color?: string } | undefined;
          items.push({
            clientId,
            name: u?.name ?? "Гость",
            color: u?.color ?? "#64748b",
            recordId: cf.recordId,
            fieldId: cf.fieldId,
          });
        },
      );
      setRemoteFocus(items);
    };
    awareness.on("change", sync);
    sync();
    return () => {
      awareness.off("change", sync);
    };
  }, [presenceProvider, tableId]);

  const remoteByCell = useMemo(() => {
    const map = new Map<string, RemoteCellFocus>();
    for (const item of remoteFocus) {
      map.set(`${item.recordId}\u0000${item.fieldId}`, item);
    }
    return map;
  }, [remoteFocus]);

  const setLocalCellFocus = useCallback(
    (recordId: string | undefined, fieldId: string) => {
      const awareness = presenceProvider?.awareness;
      if (!awareness || !recordId) return;
      awareness.setLocalStateField("cellFocus", { tableId, recordId, fieldId });
    },
    [presenceProvider, tableId],
  );

  const clearLocalCellFocus = useCallback(() => {
    presenceProvider?.awareness?.setLocalStateField("cellFocus", null);
  }, [presenceProvider]);

  // Clear presence if this table node unmounts (route change, deletion).
  useEffect(() => {
    return () => {
      clearLocalCellFocus();
    };
  }, [clearLocalCellFocus]);

  const load = useCallback(async () => {
    if (!tableId) {
      setErr("Не указан tableId");
      setLoading(false);
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      const [json, fields] = await Promise.all([
        getTableRecords(tableId),
        getTableFields(tableId).catch(() => []),
      ]);
      const recs = (json?.data?.records ?? []) as RecordRow[];
      setRecords(recs);
      if (fields.length > 0) {
        setFieldOrder(fields.map((f: TableField) => f.name));
        setFieldMeta(fields.map((f: TableField) => ({ name: f.name, type: f.type })));
      }
      lastLoad.current = Date.now();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [tableId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    function onFocus() {
      if (Date.now() - lastLoad.current > 15_000) void load();
    }
    globalThis.addEventListener("focus", onFocus);
    return () => globalThis.removeEventListener("focus", onFocus);
  }, [load]);

  const columns = useMemo(
    () => (fieldOrder.length > 0 ? fieldOrder : collectColumns(records)),
    [fieldOrder, records]
  );

  let displayRecords = [...records];
  if (filterCol && filterVal) {
    const q = filterVal.toLowerCase();
    displayRecords = displayRecords.filter((r) => {
      const v = r.fields[filterCol];
      return String(v ?? "").toLowerCase().includes(q);
    });
  }
  if (sortCol && sortDir) {
    displayRecords.sort((a, b) => {
      const va = a.fields[sortCol];
      const vb = b.fields[sortCol];
      const sa = va == null ? "" : String(va);
      const sb = vb == null ? "" : String(vb);
      const numA = Number(sa);
      const numB = Number(sb);
      const cmp =
        !Number.isNaN(numA) && !Number.isNaN(numB)
          ? numA - numB
          : sa.localeCompare(sb, "ru");
      return sortDir === "asc" ? cmp : -cmp;
    });
  }

  const numericColumns = useMemo(
    () => columns.filter((column) => columnHasNumericValues(column, displayRecords)),
    [columns, displayRecords]
  );
  const categoricalColumns = useMemo(
    () => columns.filter((column) => !numericColumns.includes(column)),
    [columns, numericColumns]
  );
  const metricOptions = useMemo(
    () => [COUNT_METRIC, ...numericColumns],
    [numericColumns]
  );

  useEffect(() => {
    if (!labelCol || !columns.includes(labelCol)) {
      setLabelCol(categoricalColumns[0] ?? columns[0] ?? "");
    }
  }, [labelCol, columns, categoricalColumns]);

  useEffect(() => {
    if (!metricCol || (!metricOptions.includes(metricCol) && metricCol !== COUNT_METRIC)) {
      const preferred =
        numericColumns.find((column) => column !== labelCol) ??
        numericColumns[0] ??
        COUNT_METRIC;
      setMetricCol(preferred);
    }
  }, [metricCol, metricOptions, numericColumns, labelCol]);

  const chartData = useMemo(
    () => buildChartData(displayRecords, labelCol, metricCol),
    [displayRecords, labelCol, metricCol]
  );

  const typeByCol = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of fieldMeta) m.set(f.name, f.type);
    return m;
  }, [fieldMeta]);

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
    if (!isEditable) return;
    const rec = displayRecords[rowIdx];
    setEditCell({ row: rowIdx, col });
    setEditValue(rec ? toEditString(rec.fields[col], typeByCol.get(col)) : "");
    setLocalCellFocus(rec?.recordId, col);
    setTimeout(() => editRef.current?.focus(), 30);
  }

  function commitEdit() {
    if (!editCell) return;
    const rec = displayRecords[editCell.row];
    if (rec) {
      const oldRaw = rec.fields[editCell.col];
      const oldEditString = toEditString(oldRaw, typeByCol.get(editCell.col));
      if (oldEditString !== editValue) {
        const nextValue = parseEditValue(editValue, typeByCol.get(editCell.col));
        rec.fields[editCell.col] = nextValue;
        setRecords([...records]);
        if (rec.recordId && tableId) {
          setEditErr(null);
          updateTableRow(tableId, rec.recordId, { [editCell.col]: nextValue }).catch((e) => {
            setEditErr(`Ошибка сохранения: ${e instanceof Error ? e.message : String(e)}`);
            rec.fields[editCell.col] = oldRaw;
            setRecords([...records]);
          });
        }
      }
    }
    setEditCell(null);
    clearLocalCellFocus();
  }

  function cancelEdit() {
    setEditCell(null);
    clearLocalCellFocus();
  }

  function setDisplayMode(next: DisplayMode) {
    updateAttributes({ displayMode: next });
  }

  const timeSince = lastLoad.current
    ? Math.round((Date.now() - lastLoad.current) / 1000)
    : null;

  const chartCapable = columns.length > 0;
  const chartEmpty = chartData.length === 0;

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
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 10,
            marginBottom: 8,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-text-primary)" }}>
              {modeIcon(displayMode)} {tableName}
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 400,
                  color: "var(--color-text-tertiary)",
                  marginLeft: 6,
                }}
              >
                MWS view: {sourceViewType}
              </span>
            </span>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {DISPLAY_MODES.map((mode) => {
                const active = displayMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    className="wl-btn"
                    onClick={() => setDisplayMode(mode.id)}
                    style={{
                      height: 26,
                      padding: "0 8px",
                      border: active ? "1px solid var(--color-accent)" : "1px solid var(--color-border)",
                      background: active ? "rgba(255, 0, 50, 0.08)" : "var(--color-bg-primary)",
                      color: active ? "var(--color-accent)" : "var(--color-text-secondary)",
                      fontSize: 11,
                    }}
                  >
                    {mode.icon} {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            {filterCol && isTabularMode(displayMode) && (
              <input
                className="wl-input"
                placeholder={`Фильтр: ${filterCol}`}
                value={filterVal}
                onChange={(e) => setFilterVal(e.target.value)}
                style={{ fontSize: 11, padding: "3px 6px", width: 140 }}
              />
            )}
            {isChartMode(displayMode) && chartCapable && (
              <>
                <select
                  className="wl-input"
                  value={labelCol}
                  onChange={(e) => setLabelCol(e.target.value)}
                  style={{ fontSize: 11, padding: "3px 6px", width: 150 }}
                >
                  {columns.map((column) => (
                    <option key={column} value={column}>
                      Категория: {column}
                    </option>
                  ))}
                </select>
                <select
                  className="wl-input"
                  value={metricCol}
                  onChange={(e) => setMetricCol(e.target.value)}
                  style={{ fontSize: 11, padding: "3px 6px", width: 150 }}
                >
                  {metricOptions.map((column) => (
                    <option key={column} value={column}>
                      Метрика: {column === COUNT_METRIC ? "Количество записей" : column}
                    </option>
                  ))}
                </select>
              </>
            )}
            <button
              type="button"
              className="wl-btn wl-btn-ghost"
              onClick={() => void load()}
              style={{ fontSize: 11 }}
            >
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

        {err && <div className="wl-banner wl-banner-warning" style={{ fontSize: 12 }}>{err}</div>}

        {editErr && (
          <div
            className="wl-banner wl-banner-warning"
            style={{ fontSize: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}
          >
            <span>{editErr}</span>
            <button
              type="button"
              className="wl-btn wl-btn-ghost"
              onClick={() => setEditErr(null)}
              style={{ fontSize: 11, padding: "2px 8px" }}
            >
              ✕
            </button>
          </div>
        )}

        {!loading && !err && records.length === 0 && (
          <div className="wl-banner wl-banner-info" style={{ fontSize: 12 }}>
            В этом представлении пока нет строк.
          </div>
        )}

        {!loading && !err && records.length > 0 && displayMode === "Gallery" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
            {displayRecords.map((r, ri) => {
              const firstCol = columns[0];
              const cardTitle = firstCol ? formatCell(r.fields[firstCol], typeByCol.get(firstCol)) : `#${ri + 1}`;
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
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: 14,
                      marginBottom: 8,
                      color: "var(--color-text-primary)",
                    }}
                  >
                    {cardTitle}
                  </div>
                  {columns.slice(1).map((c) => {
                    const val = formatCell(r.fields[c], typeByCol.get(c));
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

        {!loading && !err && records.length > 0 && displayMode === "Kanban" && (() => {
          const groupCol = detectGroupColumn(columns, displayRecords, fieldMeta);
          const cardTitleCol = columns.find((c) => c !== groupCol) ?? columns[0];
          const detailCols = columns.filter((c) => c !== groupCol && c !== cardTitleCol).slice(0, 4);
          const lanes = new Map<string, RecordRow[]>();
          for (const r of displayRecords) {
            const key = formatCell(r.fields[groupCol], typeByCol.get(groupCol)) || "—";
            if (!lanes.has(key)) lanes.set(key, []);
            lanes.get(key)?.push(r);
          }
          const headerPalette = [
            { bg: "#fef3c7", border: "#f59e0b", text: "#92400e" },
            { bg: "#dbeafe", border: "#3b82f6", text: "#1e40af" },
            { bg: "#d1fae5", border: "#10b981", text: "#065f46" },
            { bg: "#fce7f3", border: "#ec4899", text: "#9d174d" },
            { bg: "#ede9fe", border: "#8b5cf6", text: "#5b21b6" },
            { bg: "#ffedd5", border: "#f97316", text: "#9a3412" },
            { bg: "#e0e7ff", border: "#6366f1", text: "#3730a3" },
            { bg: "#f1f5f9", border: "#94a3b8", text: "#334155" },
          ];
          let ci = 0;
          const laneStyles: Record<string, typeof headerPalette[0]> = {};
          for (const key of lanes.keys()) {
            laneStyles[key] = headerPalette[ci % headerPalette.length];
            ci += 1;
          }
          return (
            <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4 }}>
              {Array.from(lanes.entries()).map(([laneKey, laneRecords]) => {
                const style = laneStyles[laneKey];
                return (
                  <div
                    key={laneKey}
                    style={{
                      minWidth: 210,
                      maxWidth: 300,
                      flex: "1 0 210px",
                      background: "#f8f9fa",
                      borderRadius: "var(--radius-lg)",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    <div
                      style={{
                        padding: "8px 10px",
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        borderBottom: `2px solid ${style.border}`,
                        background: style.bg,
                        borderRadius: "var(--radius-lg) var(--radius-lg) 0 0",
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          fontSize: 12,
                          color: style.text,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          flex: 1,
                        }}
                      >
                        {laneKey}
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          color: style.text,
                          background: "rgba(255,255,255,0.6)",
                          borderRadius: 10,
                          padding: "1px 8px",
                          minWidth: 20,
                          textAlign: "center",
                        }}
                      >
                        {laneRecords.length}
                      </span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: 8, flex: 1 }}>
                      {laneRecords.map((r, ri) => {
                        const title = formatCell(r.fields[cardTitleCol], typeByCol.get(cardTitleCol)) || `#${ri + 1}`;
                        return (
                          <div
                            key={r.recordId ?? ri}
                            style={{
                              background: "var(--color-bg-primary)",
                              border: "1px solid var(--color-border)",
                              borderRadius: "var(--radius-md)",
                              padding: "8px 10px",
                              fontSize: 12,
                              boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                            }}
                          >
                            <div
                              style={{
                                fontWeight: 600,
                                fontSize: 13,
                                color: "var(--color-text-primary)",
                                marginBottom: detailCols.length ? 6 : 0,
                              }}
                            >
                              {title}
                            </div>
                            {detailCols.map((c) => {
                              const val = formatCell(r.fields[c], typeByCol.get(c));
                              if (!val) return null;
                              return (
                                <div key={c} style={{ display: "flex", gap: 4, alignItems: "baseline", marginBottom: 2 }}>
                                  <span style={{ fontSize: 10, color: "var(--color-text-tertiary)", flexShrink: 0 }}>{c}:</span>
                                  <span style={{ fontSize: 11, color: "var(--color-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{val}</span>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {!loading && !err && records.length > 0 && displayMode === "Bar" && (
          chartCapable ? (
            chartEmpty ? (
              <ChartEmptyState />
            ) : (
              <BarChart data={chartData} />
            )
          ) : (
            <ChartUnsupportedState />
          )
        )}

        {!loading && !err && records.length > 0 && displayMode === "Line" && (
          chartCapable ? (
            chartEmpty ? (
              <ChartEmptyState />
            ) : (
              <LineChart data={chartData} />
            )
          ) : (
            <ChartUnsupportedState />
          )
        )}

        {!loading && !err && records.length > 0 && displayMode === "Donut" && (
          chartCapable ? (
            chartEmpty ? (
              <ChartEmptyState />
            ) : (
              <DonutChart data={chartData} />
            )
          ) : (
            <ChartUnsupportedState />
          )
        )}

        {!loading && !err && records.length > 0 && displayMode === "Calendar" && (
          <CalendarView records={displayRecords} columns={columns} fieldMeta={fieldMeta} />
        )}

        {!loading && !err && records.length > 0 && displayMode === "Grid" && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th
                      key={c}
                      style={{
                        textAlign: "left",
                        borderBottom: "2px solid var(--color-border)",
                        padding: "6px 8px",
                        color: "var(--color-text-secondary)",
                        userSelect: "none",
                        whiteSpace: "nowrap",
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      <span
                        onClick={() => toggleSort(c)}
                        style={{ cursor: "pointer" }}
                        title="Сортировка"
                      >
                        {c} {sortCol === c && sortDir === "asc" && "↑"}
                        {sortCol === c && sortDir === "desc" && "↓"}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFilterCol(filterCol === c ? null : c);
                          setFilterVal("");
                        }}
                        style={{
                          marginLeft: 4,
                          padding: "1px 4px",
                          border: "none",
                          background: filterCol === c ? "rgba(255,0,50,0.12)" : "transparent",
                          color: filterCol === c ? "var(--color-accent)" : "var(--color-text-tertiary)",
                          cursor: "pointer",
                          fontSize: 11,
                          borderRadius: "var(--radius-sm)",
                          lineHeight: 1,
                        }}
                        title="Фильтр"
                      >
                        ▼
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {displayRecords.map((r, ri) => (
                  <tr key={r.recordId ?? ri}>
                    {columns.map((c) => {
                      const peer = r.recordId
                        ? remoteByCell.get(`${r.recordId}\u0000${c}`)
                        : undefined;
                      const isMyEdit = editCell?.row === ri && editCell?.col === c;
                      return (
                        <td
                          key={c}
                          onDoubleClick={() => startEdit(ri, c)}
                          style={{
                            borderBottom: "1px solid var(--color-border)",
                            padding: "5px 8px",
                            cursor: "default",
                            background: isMyEdit
                              ? "var(--color-bg-primary)"
                              : peer
                                ? `${peer.color}14`
                                : "transparent",
                            boxShadow: peer ? `inset 0 0 0 2px ${peer.color}` : undefined,
                            position: "relative",
                          }}
                          title={
                            peer
                              ? `${peer.name} редактирует эту ячейку`
                              : "Двойной клик — редактировать"
                          }
                        >
                          {peer && (
                            <span
                              aria-hidden
                              style={{
                                position: "absolute",
                                top: -6,
                                right: -6,
                                width: 14,
                                height: 14,
                                borderRadius: "50%",
                                background: peer.color,
                                border: "2px solid var(--color-bg-primary)",
                                fontSize: 8,
                                color: "#fff",
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontWeight: 700,
                                boxShadow: "0 1px 2px rgba(0,0,0,0.15)",
                                pointerEvents: "none",
                                zIndex: 1,
                              }}
                            >
                              {peer.name.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          {isMyEdit ? (
                            <input
                              ref={editRef}
                              type={editInputType(typeByCol.get(c), editValue)}
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onBlur={commitEdit}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitEdit();
                                if (e.key === "Escape") cancelEdit();
                              }}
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
                            formatCell(r.fields[c], typeByCol.get(c))
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !err && (
          <div
            style={{
              marginTop: 8,
              fontSize: 11,
              color: "var(--color-text-tertiary)",
              display: "flex",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <span>{displayRecords.length} строк{filterVal ? ` (из ${records.length})` : ""}</span>
            {timeSince !== null && (
              <span>
                Обновлено {timeSince < 60 ? `${timeSince} сек` : `${Math.round(timeSince / 60)} мин`} назад
              </span>
            )}
            {viewId && <span>View: {viewId}</span>}
            {isChartMode(displayMode) && metricCol && (
              <span>Метрика: {metricCol === COUNT_METRIC ? "Количество записей" : metricCol}</span>
            )}
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
}

function BarChart({ data }: { data: ChartDatum[] }) {
  const max = Math.max(...data.map((item) => item.value), 1);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {data.map((item) => (
        <div key={item.label} style={{ display: "grid", gridTemplateColumns: "180px 1fr 72px", gap: 10, alignItems: "center" }}>
          <div
            style={{
              fontSize: 12,
              color: "var(--color-text-secondary)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
            title={item.label}
          >
            {item.label}
          </div>
          <div style={{ background: "rgba(0, 112, 224, 0.08)", height: 16, borderRadius: 999, overflow: "hidden" }}>
            <div
              style={{
                width: `${(item.value / max) * 100}%`,
                height: "100%",
                borderRadius: 999,
                background: "linear-gradient(90deg, #0070e0 0%, #5aa8ff 100%)",
              }}
            />
          </div>
          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-primary)", textAlign: "right" }}>
            {formatMetric(item.value)}
          </div>
        </div>
      ))}
    </div>
  );
}

function LineChart({ data }: { data: ChartDatum[] }) {
  const width = 760;
  const height = 240;
  const left = 18;
  const right = 18;
  const top = 16;
  const bottom = 26;
  const max = Math.max(...data.map((item) => item.value), 1);
  const min = Math.min(...data.map((item) => item.value), 0);
  const span = Math.max(max - min, 1);
  const step = data.length > 1 ? (width - left - right) / (data.length - 1) : 0;
  const points = data.map((item, index) => {
    const x = left + step * index;
    const y = top + ((max - item.value) / span) * (height - top - bottom);
    return { ...item, x, y };
  });
  const polyline = points.map((point) => `${point.x},${point.y}`).join(" ");

  return (
    <div style={{ overflowX: "auto" }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", minWidth: 520, display: "block" }}>
        <line x1={left} y1={height - bottom} x2={width - right} y2={height - bottom} stroke="#d7d9dd" strokeWidth="1" />
        <line x1={left} y1={top} x2={left} y2={height - bottom} stroke="#d7d9dd" strokeWidth="1" />
        <polyline fill="none" stroke="#ff0032" strokeWidth="3" points={polyline} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((point) => (
          <g key={point.label}>
            <circle cx={point.x} cy={point.y} r="4" fill="#ff0032" />
            <text x={point.x} y={height - 8} textAnchor="middle" fontSize="11" fill="#626c77">
              {truncate(point.label, 14)}
            </text>
          </g>
        ))}
      </svg>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8, marginTop: 8 }}>
        {data.map((item) => (
          <div key={item.label} style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>
            <strong style={{ color: "var(--color-text-primary)" }}>{item.label}:</strong> {formatMetric(item.value)}
          </div>
        ))}
      </div>
    </div>
  );
}

function DonutChart({ data }: { data: ChartDatum[] }) {
  const size = 220;
  const strokeWidth = 28;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = Math.max(data.reduce((sum, item) => sum + item.value, 0), 1);
  const palette = ["#ff0032", "#0070e0", "#6b5ce7", "#0ea557", "#f5a623", "#00b4d8", "#ff7b00", "#8d99ae"];
  let progress = 0;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 18, alignItems: "center" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: "block", margin: "0 auto" }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(29,32,35,0.08)"
          strokeWidth={strokeWidth}
          fill="none"
        />
        {data.map((item, index) => {
          const fraction = item.value / total;
          const dash = circumference * fraction;
          const offset = circumference - progress;
          progress += dash;
          return (
            <circle
              key={item.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={palette[index % palette.length]}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={offset}
              strokeLinecap="butt"
              fill="none"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
        })}
        <text x="50%" y="48%" textAnchor="middle" fontSize="26" fontWeight="700" fill="#1d2023">
          {data.length}
        </text>
        <text x="50%" y="60%" textAnchor="middle" fontSize="12" fill="#626c77">
          сегментов
        </text>
      </svg>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {data.map((item, index) => {
          const color = palette[index % palette.length];
          const share = ((item.value / total) * 100).toFixed(1);
          return (
            <div key={item.label} style={{ display: "grid", gridTemplateColumns: "14px 1fr auto auto", gap: 8, alignItems: "center", fontSize: 12 }}>
              <span style={{ width: 12, height: 12, borderRadius: 999, background: color, display: "inline-block" }} />
              <span style={{ color: "var(--color-text-primary)" }}>{item.label}</span>
              <span style={{ color: "var(--color-text-secondary)" }}>{formatMetric(item.value)}</span>
              <span style={{ color: "var(--color-text-tertiary)" }}>{share}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CalendarView({ records, columns, fieldMeta }: { records: RecordRow[]; columns: string[]; fieldMeta: FieldMeta[] }) {
  const [monthOffset, setMonthOffset] = useState(0);

  const dateCols = useMemo(() => {
    const dtFields = fieldMeta
      .filter((f) => f.type === "DateTime" && columns.includes(f.name))
      .map((f) => f.name);
    if (dtFields.length === 0) {
      for (const col of columns) {
        if (records.some((r) => {
          const v = r.fields[col];
          return (typeof v === "number" && v > 1_000_000_000) || (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v));
        })) {
          dtFields.push(col);
        }
      }
    }
    return dtFields;
  }, [columns, records, fieldMeta]);

  const startCol = dateCols[0] ?? null;
  const endCol = dateCols.length > 1 ? dateCols[1] : null;
  const titleCol = columns.find((c) => !dateCols.includes(c)) ?? columns[0] ?? "";

  const baseDate = useMemo(() => {
    if (!startCol) return new Date();
    for (const r of records) {
      const d = parseDate(r.fields[startCol]);
      if (d) return d;
    }
    return new Date();
  }, [startCol, records]);

  const viewDate = useMemo(() => {
    const d = new Date(baseDate);
    d.setMonth(d.getMonth() + monthOffset);
    return d;
  }, [baseDate, monthOffset]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const startDow = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  type CalEntry = { record: RecordRow; startDay: number; endDay: number; title: string; colorIdx: number };

  const entries = useMemo(() => {
    if (!startCol) return [];
    const out: CalEntry[] = [];
    const monthStart = new Date(year, month, 1);
    const monthEnd = new Date(year, month, daysInMonth, 23, 59, 59);
    records.forEach((r, idx) => {
      const s = parseDate(r.fields[startCol]);
      if (!s) return;
      const e = endCol ? parseDate(r.fields[endCol]) ?? s : s;
      if (s > monthEnd || e < monthStart) return;
      const sd = s < monthStart ? 1 : s.getDate();
      const ed = e > monthEnd ? daysInMonth : e.getDate();
      out.push({ record: r, startDay: sd, endDay: ed, title: formatCell(r.fields[titleCol]) || `#${idx + 1}`, colorIdx: idx });
    });
    return out;
  }, [startCol, endCol, titleCol, records, year, month, daysInMonth]);

  const byDay = useMemo(() => {
    const map = new Map<number, CalEntry[]>();
    for (const entry of entries) {
      for (let d = entry.startDay; d <= entry.endDay; d++) {
        if (!map.has(d)) map.set(d, []);
        map.get(d)!.push(entry);
      }
    }
    return map;
  }, [entries]);

  if (!startCol) {
    return (
      <div className="wl-banner wl-banner-info" style={{ fontSize: 12 }}>
        Для календаря нужен столбец с датами (DateTime или формат YYYY-MM-DD).
      </div>
    );
  }

  const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  const MONTHS_RU = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  const BAR_COLORS = ["#7c5cfc", "#0070e0", "#10b981", "#f59e0b", "#ec4899", "#f97316", "#6366f1", "#14b8a6", "#8b5cf6", "#ef4444"];
  const today = new Date();
  const isTodayDay = (day: number) => today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
  const cells: (number | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  function goToday() {
    const t = new Date();
    const diff = (t.getFullYear() - baseDate.getFullYear()) * 12 + (t.getMonth() - baseDate.getMonth());
    setMonthOffset(diff);
  }

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, gap: 8 }}>
        <button type="button" className="wl-btn wl-btn-ghost" onClick={() => setMonthOffset((o) => o - 1)} style={{ fontSize: 16, padding: "2px 8px" }}>‹</button>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>{MONTHS_RU[month]} {year}</span>
          <button type="button" className="wl-btn wl-btn-ghost" onClick={goToday} style={{ fontSize: 11, padding: "2px 8px" }}>Сегодня</button>
        </div>
        <button type="button" className="wl-btn wl-btn-ghost" onClick={() => setMonthOffset((o) => o + 1)} style={{ fontSize: 16, padding: "2px 8px" }}>›</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 1, background: "var(--color-border)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-lg)", overflow: "hidden" }}>
        {WEEKDAYS.map((wd) => (
          <div key={wd} style={{ padding: "6px 4px", textAlign: "center", fontSize: 11, fontWeight: 600, color: "var(--color-text-tertiary)", background: "var(--color-bg-secondary)" }}>
            {wd}
          </div>
        ))}
        {cells.map((day, i) => {
          const dayEntries = day ? byDay.get(day) ?? [] : [];
          return (
            <div
              key={i}
              style={{
                minHeight: 80,
                padding: "2px 3px",
                background: day ? "var(--color-bg-primary)" : "var(--color-bg-secondary)",
                opacity: day ? 1 : 0.35,
              }}
            >
              {day != null && (
                <>
                  <div style={{
                    fontSize: 11,
                    fontWeight: isTodayDay(day) ? 700 : 400,
                    color: isTodayDay(day) ? "#fff" : "var(--color-text-secondary)",
                    marginBottom: 3,
                    textAlign: "center",
                    width: 22,
                    height: 22,
                    lineHeight: "22px",
                    borderRadius: "50%",
                    background: isTodayDay(day) ? "#7c5cfc" : "transparent",
                    marginLeft: "auto",
                  }}>
                    {day}
                  </div>
                  {dayEntries.slice(0, 3).map((entry) => {
                    const isStart = entry.startDay === day;
                    const isEnd = entry.endDay === day;
                    const spans = entry.endDay > entry.startDay;
                    const color = BAR_COLORS[entry.colorIdx % BAR_COLORS.length];
                    return (
                      <div
                        key={entry.record.recordId ?? entry.title}
                        title={entry.title}
                        style={{
                          fontSize: 10,
                          lineHeight: "16px",
                          padding: isStart ? "0 4px" : "0 2px",
                          marginBottom: 1,
                          marginLeft: isStart || !spans ? 0 : -3,
                          marginRight: isEnd || !spans ? 0 : -3,
                          borderRadius: isStart && isEnd ? 3 : isStart ? "3px 0 0 3px" : isEnd ? "0 3px 3px 0" : 0,
                          background: color + "20",
                          borderLeft: isStart ? `3px solid ${color}` : "none",
                          color: color,
                          fontWeight: 500,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {isStart ? entry.title : "\u00A0"}
                      </div>
                    );
                  })}
                  {dayEntries.length > 3 && (
                    <div style={{ fontSize: 9, color: "var(--color-text-tertiary)", textAlign: "center" }}>+{dayEntries.length - 3}</div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function parseDate(value: unknown): Date | null {
  if (!value) return null;
  if (typeof value === "number" && value > 1_000_000_000) {
    const d = new Date(value > 1e12 ? value : value * 1000);
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === "string") {
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function ChartUnsupportedState() {
  return (
    <div className="wl-banner wl-banner-info" style={{ fontSize: 12 }}>
      Для графика нужны минимум один числовой столбец и одна колонка категории.
    </div>
  );
}

function ChartEmptyState() {
  return (
    <div className="wl-banner wl-banner-info" style={{ fontSize: 12 }}>
      Недостаточно данных для построения графика после фильтрации.
    </div>
  );
}

function buildChartData(records: RecordRow[], labelCol: string, metricCol: string): ChartDatum[] {
  if (!labelCol || !metricCol) return [];
  const grouped = new Map<string, number>();
  for (const record of records) {
    const label = formatCell(record.fields[labelCol]) || "—";
    const value =
      metricCol === COUNT_METRIC
        ? 1
        : toNumber(record.fields[metricCol]);
    if (value == null) continue;
    grouped.set(label, (grouped.get(label) ?? 0) + value);
  }
  return Array.from(grouped.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);
}

function normalizeDisplayMode(value: string): DisplayMode {
  if (value === "Gallery" || value === "Kanban" || value === "Bar" || value === "Line" || value === "Donut" || value === "Calendar") {
    return value;
  }
  return "Grid";
}

function modeIcon(mode: DisplayMode): string {
  switch (mode) {
    case "Gallery":
      return "🖼";
    case "Kanban":
      return "📋";
    case "Bar":
      return "📈";
    case "Line":
      return "📉";
    case "Donut":
      return "🥯";
    case "Calendar":
      return "📅";
    default:
      return "📊";
  }
}

function isChartMode(mode: DisplayMode): boolean {
  return mode === "Bar" || mode === "Line" || mode === "Donut";
}

function isTabularMode(mode: DisplayMode): boolean {
  return mode === "Grid" || mode === "Gallery" || mode === "Kanban";
}

function detectGroupColumn(columns: string[], records: RecordRow[], meta: FieldMeta[] = []): string {
  const SELECT_TYPES = new Set(["SingleSelect", "MultiSelect"]);
  const selectCol = meta.find((f) => SELECT_TYPES.has(f.type) && columns.includes(f.name));
  if (selectCol) {
    const unique = new Set(records.map((r) => formatCell(r.fields[selectCol.name])));
    if (unique.size >= 2) return selectCol.name;
  }

  let best = columns[0];
  let bestScore = -Infinity;
  for (const col of columns) {
    const unique = new Set(records.map((r) => formatCell(r.fields[col])));
    if (unique.size < 2) continue;
    const ratio = unique.size / Math.max(records.length, 1);
    const score = ratio >= 0.8 ? 0 : (1 - Math.abs(ratio - 0.2)) * 10;
    if (score > bestScore) {
      bestScore = score;
      best = col;
    }
  }
  return best;
}

function collectColumns(records: RecordRow[]): string[] {
  const keys = new Set<string>();
  for (const record of records) {
    Object.keys(record.fields ?? {}).forEach((key) => keys.add(key));
  }
  return Array.from(keys);
}

function columnHasNumericValues(column: string, records: RecordRow[]): boolean {
  return records.some((record) => toNumber(record.fields[column]) != null);
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const normalized = value.replace(/\s+/g, "").replace(",", ".");
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

// Формат, который пользователь видит в input'е при редактировании ячейки.
// Для DateTime показываем ISO-like (YYYY-MM-DD или YYYY-MM-DDTHH:mm),
// чтобы не дёргать raw ms-timestamp и чтобы HTML <input type="date"> принял значение.
function toEditString(value: unknown, fieldType?: string): string {
  if (value == null || value === "") return "";
  if (fieldType === "DateTime" || fieldType === "CreatedTime" || fieldType === "LastModifiedTime") {
    const d = parseDate(value);
    if (d) {
      const pad = (n: number) => String(n).padStart(2, "0");
      const y = d.getFullYear();
      const m = pad(d.getMonth() + 1);
      const day = pad(d.getDate());
      const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0 || d.getSeconds() !== 0;
      return hasTime
        ? `${y}-${m}-${day}T${pad(d.getHours())}:${pad(d.getMinutes())}`
        : `${y}-${m}-${day}`;
    }
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

// Подбирает тип HTML-инпута: нативный date-picker для DateTime без времени,
// datetime-local для DateTime со временем, number для числовых полей, text иначе.
function editInputType(fieldType: string | undefined, current: string): string {
  if (fieldType === "DateTime" || fieldType === "CreatedTime" || fieldType === "LastModifiedTime") {
    return current.includes("T") ? "datetime-local" : "date";
  }
  if (fieldType === "Number") return "number";
  return "text";
}

// Парсинг того, что юзер ввёл в input, обратно в тип, который ждёт MWS Tables.
// DateTime в MWS Tables — миллисекундный timestamp (number).
function parseEditValue(raw: string, fieldType?: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === "") return "";
  if (fieldType === "DateTime" || fieldType === "CreatedTime" || fieldType === "LastModifiedTime") {
    const d = parseDate(trimmed);
    if (d) return d.getTime();
  }
  if (fieldType === "Number") {
    const normalized = trimmed.replace(",", ".");
    const n = Number(normalized);
    if (Number.isFinite(n)) return n;
  }
  return trimmed;
}

function formatCell(value: unknown, fieldType?: string): string {
  if (value == null || value === "") return "";
  // MWS Tables DateTime/CreatedTime/LastModifiedTime приходят как ms-timestamp (1_775_422_800_000).
  // Без форматирования пользователь видит сырое число вместо даты.
  if (fieldType === "DateTime" || fieldType === "CreatedTime" || fieldType === "LastModifiedTime") {
    const d = parseDate(value);
    if (d) {
      const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0 || d.getSeconds() !== 0;
      return hasTime
        ? d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
        : d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });
    }
  }
  if (fieldType === "Number" && typeof value === "number") {
    return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 4 }).format(value);
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function formatMetric(value: number): string {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value);
}

function truncate(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}
