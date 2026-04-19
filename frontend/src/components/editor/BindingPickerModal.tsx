import { useEffect, useMemo, useState } from "react";
import { listTables, getTableFields, type TableSummary, type TableField } from "../../api";
import type {
  BindingAggregation,
  BindingFilter,
  FilterClause,
  FilterOp,
} from "../../lib/bindingQuery";

type PickedBinding = Readonly<{
  tableId: string;
  tableName: string;
  aggregation: BindingAggregation;
  field: string | null;
  filter: BindingFilter | null;
  label: string | null;
}>;

type Props = Readonly<{
  open: boolean;
  onClose: () => void;
  onPick: (binding: PickedBinding) => void;
}>;

const AGGREGATIONS: { id: BindingAggregation; label: string; needsField: boolean; hint: string }[] = [
  { id: "count", label: "Количество", needsField: false, hint: "Число записей, подходящих под фильтр" },
  { id: "sum", label: "Сумма", needsField: true, hint: "Сумма значений числового поля" },
  { id: "avg", label: "Среднее", needsField: true, hint: "Среднее значение поля" },
  { id: "min", label: "Минимум", needsField: true, hint: "Минимум поля" },
  { id: "max", label: "Максимум", needsField: true, hint: "Максимум поля" },
  { id: "value", label: "Значение первой записи", needsField: true, hint: "Показать значение поля у первой записи" },
];

const OPS: { id: FilterOp; label: string }[] = [
  { id: "=", label: "=" },
  { id: "!=", label: "≠" },
  { id: ">", label: ">" },
  { id: ">=", label: "≥" },
  { id: "<", label: "<" },
  { id: "<=", label: "≤" },
];

export function BindingPickerModal({ open, onClose, onPick }: Props) {
  const [step, setStep] = useState<"table" | "config">("table");
  const [tables, setTables] = useState<TableSummary[]>([]);
  const [tablesLoading, setTablesLoading] = useState(false);
  const [tablesErr, setTablesErr] = useState<string | null>(null);
  const [table, setTable] = useState<TableSummary | null>(null);

  const [fields, setFields] = useState<TableField[]>([]);
  const [fieldsLoading, setFieldsLoading] = useState(false);

  const [aggregation, setAggregation] = useState<BindingAggregation>("count");
  const [field, setField] = useState<string>("");
  const [filterEnabled, setFilterEnabled] = useState(false);
  const [clauseField, setClauseField] = useState("");
  const [clauseOp, setClauseOp] = useState<FilterOp>("=");
  const [clauseValue, setClauseValue] = useState("");
  const [label, setLabel] = useState("");

  useEffect(() => {
    if (!open) return;
    setStep("table");
    setTable(null);
    setFields([]);
    setAggregation("count");
    setField("");
    setFilterEnabled(false);
    setClauseField("");
    setClauseOp("=");
    setClauseValue("");
    setLabel("");
    setTablesLoading(true);
    setTablesErr(null);
    listTables()
      .then(setTables)
      .catch((e: Error) => setTablesErr(e.message || "ошибка"))
      .finally(() => setTablesLoading(false));
  }, [open]);

  function chooseTable(t: TableSummary) {
    setTable(t);
    setStep("config");
    setFieldsLoading(true);
    getTableFields(t.id)
      .then((f) => {
        setFields(f);
        if (f.length > 0) setClauseField((prev) => prev || f[0].name);
      })
      .catch(() => setFields([]))
      .finally(() => setFieldsLoading(false));
  }

  const currentAgg = useMemo(() => AGGREGATIONS.find((a) => a.id === aggregation)!, [aggregation]);
  const fieldRequired = currentAgg.needsField;
  const fieldMissing = fieldRequired && !field;
  const filterInvalid = filterEnabled && (!clauseField || clauseValue === "");
  const canInsert = !!table && !fieldMissing && !filterInvalid;

  function handleInsert() {
    if (!table || !canInsert) return;
    const filter: BindingFilter | null = filterEnabled
      ? {
          clauses: [
            {
              field: clauseField,
              op: clauseOp,
              value: coerceValue(clauseValue),
            } satisfies FilterClause,
          ],
          logic: "and",
        }
      : null;
    onPick({
      tableId: table.id,
      tableName: table.name,
      aggregation,
      field: fieldRequired ? field : null,
      filter,
      label: label.trim() ? label.trim() : null,
    });
    onClose();
  }

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" className="wl-modal-overlay" onClick={onClose}>
      <div
        className="wl-modal"
        style={{ padding: 20, minWidth: 420, maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 style={{ margin: "0 0 12px", fontFamily: "var(--font-heading)", fontSize: 18, fontWeight: 500 }}>
          {step === "table" ? "Live-биндинг: выберите таблицу" : `Биндинг: ${table?.name}`}
        </h2>

        {step === "table" && (
          <>
            <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--color-text-tertiary)" }}>
              Выберите таблицу MWS Tables. На следующем шаге настроите агрегацию и фильтр.
            </p>
            {tablesLoading && <p style={{ fontSize: 13 }}>Загрузка…</p>}
            {tablesErr && <p style={{ color: "var(--color-error)", fontSize: 13 }}>{tablesErr}</p>}
            {!tablesLoading && !tablesErr && (
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 4, maxHeight: 320, overflowY: "auto" }}>
                {tables.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      className="wl-btn"
                      onClick={() => chooseTable(t)}
                      style={{
                        width: "100%",
                        textAlign: "left",
                        padding: "10px 12px",
                        border: "1px solid var(--color-border)",
                        borderRadius: "var(--radius-lg)",
                        background: "var(--color-bg-primary)",
                        height: "auto",
                        justifyContent: "flex-start",
                        flexDirection: "column",
                        alignItems: "flex-start",
                      }}
                    >
                      <span style={{ fontWeight: 500, fontSize: 14 }}>📊 {t.name}</span>
                      <span style={{ fontSize: 11, color: "var(--color-text-tertiary)", fontFamily: "monospace" }}>{t.id}</span>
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
          </>
        )}

        {step === "config" && table && (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "var(--color-text-tertiary)" }}>
                Агрегация
                <select
                  value={aggregation}
                  onChange={(e) => setAggregation(e.target.value as BindingAggregation)}
                  className="wl-input"
                  style={{ padding: "6px 8px" }}
                >
                  {AGGREGATIONS.map((a) => (
                    <option key={a.id} value={a.id}>{a.label}</option>
                  ))}
                </select>
                <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>{currentAgg.hint}</span>
              </label>

              {fieldRequired && (
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "var(--color-text-tertiary)" }}>
                  Поле
                  <select
                    value={field}
                    onChange={(e) => setField(e.target.value)}
                    className="wl-input"
                    style={{ padding: "6px 8px" }}
                    disabled={fieldsLoading}
                  >
                    <option value="">{fieldsLoading ? "Загрузка…" : "— выберите —"}</option>
                    {fields.map((f) => (
                      <option key={f.id} value={f.name}>{f.name} ({f.type})</option>
                    ))}
                  </select>
                </label>
              )}

              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={filterEnabled}
                  onChange={(e) => setFilterEnabled(e.target.checked)}
                />
                Фильтр (опционально)
              </label>

              {filterEnabled && (
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <select
                    value={clauseField}
                    onChange={(e) => setClauseField(e.target.value)}
                    className="wl-input"
                    style={{ flex: 1, padding: "6px 8px" }}
                    disabled={fieldsLoading}
                  >
                    {fields.map((f) => (
                      <option key={f.id} value={f.name}>{f.name}</option>
                    ))}
                  </select>
                  <select
                    value={clauseOp}
                    onChange={(e) => setClauseOp(e.target.value as FilterOp)}
                    className="wl-input"
                    style={{ width: 64, padding: "6px 8px" }}
                  >
                    {OPS.map((o) => (
                      <option key={o.id} value={o.id}>{o.label}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={clauseValue}
                    onChange={(e) => setClauseValue(e.target.value)}
                    className="wl-input"
                    style={{ flex: 1, padding: "6px 8px" }}
                    placeholder="значение"
                  />
                </div>
              )}

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "var(--color-text-tertiary)" }}>
                Подпись (необязательно)
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="wl-input"
                  style={{ padding: "6px 8px" }}
                  placeholder="например: открытых задач"
                />
              </label>
            </div>

            <div style={{ marginTop: 16, display: "flex", gap: 8, justifyContent: "space-between" }}>
              <button type="button" className="wl-btn wl-btn-ghost" onClick={() => setStep("table")}>
                ← Назад
              </button>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="wl-btn wl-btn-ghost" onClick={onClose}>
                  Отмена
                </button>
                <button type="button" className="wl-btn wl-btn-primary" onClick={handleInsert} disabled={!canInsert}>
                  Вставить
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function coerceValue(s: string): string | number {
  if (s.trim() === "") return "";
  const n = Number(s);
  if (!Number.isNaN(n) && s.trim() === String(n)) return n;
  return s;
}
