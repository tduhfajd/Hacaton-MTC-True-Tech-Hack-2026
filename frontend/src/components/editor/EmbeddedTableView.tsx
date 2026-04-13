import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { NodeViewProps } from "@tiptap/react";
import { NodeViewWrapper } from "@tiptap/react";
import { getTableRecords, getTableFields, updateTableRow } from "../../api";

type RecordRow = { recordId?: string; fields: Record<string, unknown> };
type SortDir = "asc" | "desc" | null;
type DisplayMode = "Grid" | "Gallery" | "Kanban" | "Bar" | "Line" | "Donut";
type ChartDatum = { label: string; value: number };
const COUNT_METRIC = "__count__";

const DISPLAY_MODES: Array<{ id: DisplayMode; label: string; icon: string }> = [
  { id: "Grid", label: "Таблица", icon: "▦" },
  { id: "Gallery", label: "Карточки", icon: "◫" },
  { id: "Kanban", label: "Канбан", icon: "☰" },
  { id: "Bar", label: "Столбцы", icon: "▇" },
  { id: "Line", label: "Линия", icon: "〰" },
  { id: "Donut", label: "Кольцо", icon: "◔" },
];

export function EmbeddedTableView({ node, updateAttributes }: NodeViewProps) {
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
  const [labelCol, setLabelCol] = useState<string>("");
  const [metricCol, setMetricCol] = useState<string>("");
  const editRef = useRef<HTMLInputElement>(null);
  const lastLoad = useRef(0);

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

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    function onFocus() {
      if (Date.now() - lastLoad.current > 15_000) void load();
    }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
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
          setEditErr(null);
          updateTableRow(tableId, rec.recordId, { [editCell.col]: editValue }).catch((e) => {
            setEditErr(`Ошибка сохранения: ${e instanceof Error ? e.message : String(e)}`);
            rec.fields[editCell.col] = oldVal;
            setRecords([...records]);
          });
        }
      }
    }
    setEditCell(null);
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

        {!loading && !err && records.length > 0 && displayMode === "Kanban" && (() => {
          const groupCol = detectGroupColumn(columns, displayRecords);
          const cardTitleCol = columns.find((c) => c !== groupCol) ?? columns[0];
          const detailCols = columns.filter((c) => c !== groupCol && c !== cardTitleCol);
          const lanes = new Map<string, RecordRow[]>();
          for (const r of displayRecords) {
            const key = formatCell(r.fields[groupCol]) || "—";
            if (!lanes.has(key)) lanes.set(key, []);
            lanes.get(key)?.push(r);
          }
          const laneColors: Record<string, string> = {};
          const palette = ["#e0f2fe", "#fef3c7", "#d1fae5", "#fce7f3", "#ede9fe", "#ffedd5", "#e0e7ff", "#f1f5f9"];
          let ci = 0;
          for (const key of lanes.keys()) {
            laneColors[key] = palette[ci % palette.length];
            ci += 1;
          }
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
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: 13,
                      marginBottom: 8,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span>{laneKey}</span>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 400,
                        opacity: 0.7,
                        background: "rgba(0,0,0,0.08)",
                        borderRadius: 10,
                        padding: "1px 7px",
                      }}
                    >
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
                          borderRadius: "var(--radius-md)",
                          padding: "8px 10px",
                          fontSize: 13,
                          boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                        }}
                      >
                        <div
                          style={{
                            fontWeight: 600,
                            marginBottom: detailCols.length ? 4 : 0,
                            color: "var(--color-text-primary)",
                          }}
                        >
                          {formatCell(r.fields[cardTitleCol]) || `#${ri + 1}`}
                        </div>
                        {detailCols.map((c) => {
                          const val = formatCell(r.fields[c]);
                          if (!val) return null;
                          return (
                            <div key={c} style={{ fontSize: 11, marginBottom: 2, color: "var(--color-text-secondary)" }}>
                              <span style={{ color: "var(--color-text-tertiary)" }}>{c}: </span>
                              {val}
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
                    {columns.map((c) => (
                      <td
                        key={c}
                        onDoubleClick={() => startEdit(ri, c)}
                        style={{
                          borderBottom: "1px solid var(--color-border)",
                          padding: "5px 8px",
                          cursor: "default",
                          background:
                            editCell?.row === ri && editCell?.col === c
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
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitEdit();
                              if (e.key === "Escape") setEditCell(null);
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
  if (value === "Gallery" || value === "Kanban" || value === "Bar" || value === "Line" || value === "Donut") {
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

function formatCell(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function formatMetric(value: number): string {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value);
}

function truncate(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}
