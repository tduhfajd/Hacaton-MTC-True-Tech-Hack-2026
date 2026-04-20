import { useEffect, useMemo, useState } from "react";
import {
  listTables,
  extractTasks,
  createTableRowsBatch,
  createTable,
  type TableSummary,
  type ExtractedTask,
  type ExtractFieldMapping,
  type BatchCreateRow,
  type BatchCreatedRow,
} from "../../api";

/** Sentinel id used inside the table `<select>` to trigger inline-create UI. */
const NEW_TABLE_SENTINEL = "__new-table__";

/** Default name suggestion shown in the new-table input. Users can overwrite it. */
function defaultNewTableName(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Задачи · ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** Rows the UI owns during the review step — a suggestion plus edit / enabled state. */
type EditableTask = {
  localId: string;
  enabled: boolean;
  title: string;
  assignee: string;
  dueDate: string;
  sourceText: string | null;
};

/** Successfully committed row — passed back to {@code PageEditor} so it can paint
 *  the {@code extractedTask} mark over the original source text span. */
export type CommittedTask = {
  recordId: string;
  title: string;
  sourceText: string | null;
};

export type CommitResult = {
  tableId: string;
  tableName: string | null;
  created: CommittedTask[];
};

type Props = Readonly<{
  open: boolean;
  initialText: string;
  sourceLabel: string;
  onClose: () => void;
  onCommitted: (result: CommitResult) => void;
}>;

type Phase = "input" | "extracting" | "review" | "committing" | "done";

function genLocalId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function toEditable(tasks: ExtractedTask[]): EditableTask[] {
  return tasks.map((t) => ({
    localId: genLocalId(),
    enabled: true,
    title: t.title ?? "",
    assignee: t.assignee ?? "",
    dueDate: t.dueDate ?? "",
    sourceText: t.sourceText ?? null,
  }));
}

function buildBatchRow(task: EditableTask, mapping: ExtractFieldMapping): BatchCreateRow {
  const fields: Record<string, unknown> = {};
  if (mapping.titleField) fields[mapping.titleField] = task.title.trim();
  if (mapping.assigneeField && task.assignee.trim()) {
    fields[mapping.assigneeField] = task.assignee.trim();
  }
  if (mapping.dueDateField && task.dueDate.trim()) {
    fields[mapping.dueDateField] = task.dueDate.trim();
  }
  return { fields, clientRef: task.localId };
}

export function ExtractTasksModal({
  open,
  initialText,
  sourceLabel,
  onClose,
  onCommitted,
}: Props) {
  const [phase, setPhase] = useState<Phase>("input");
  const [tableId, setTableId] = useState<string>("");
  const [tables, setTables] = useState<TableSummary[]>([]);
  const [tablesLoading, setTablesLoading] = useState(false);
  const [text, setText] = useState(initialText);
  const [err, setErr] = useState<string | null>(null);

  const [suggestions, setSuggestions] = useState<EditableTask[]>([]);
  const [mapping, setMapping] = useState<ExtractFieldMapping | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);

  const [committed, setCommitted] = useState<BatchCreatedRow[]>([]);

  // New-table inline form state. Kept separate from the main `err` so a failed
  // create doesn't look like the overall flow has broken.
  const [newTableName, setNewTableName] = useState<string>(defaultNewTableName());
  const [creatingTable, setCreatingTable] = useState(false);
  const [createTableErr, setCreateTableErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPhase("input");
    setText(initialText);
    setErr(null);
    setSuggestions([]);
    setMapping(null);
    setTableName(null);
    setCommitted([]);
    setNewTableName(defaultNewTableName());
    setCreatingTable(false);
    setCreateTableErr(null);
    setTablesLoading(true);
    listTables()
      .then((list) => {
        setTables(list);
        if (list.length > 0) {
          const tasksFirst = list.find((t) => /task|задач/i.test(t.name)) ?? list[0];
          setTableId(tasksFirst.id);
        }
      })
      .catch((e: Error) => setErr(e.message || "ошибка загрузки таблиц"))
      .finally(() => setTablesLoading(false));
  }, [open, initialText]);

  const enabledCount = useMemo(
    () => suggestions.filter((s) => s.enabled && s.title.trim().length > 0).length,
    [suggestions]
  );

  if (!open) return null;

  async function handleCreateTable() {
    const trimmed = newTableName.trim();
    if (!trimmed) {
      setCreateTableErr("Введите имя таблицы.");
      return;
    }
    setCreateTableErr(null);
    setCreatingTable(true);
    try {
      const res = await createTable(trimmed, "extract-tasks");
      if (!res.ok || !res.tableId) {
        setCreateTableErr(res.error || "не удалось создать таблицу");
        return;
      }
      // Optimistically add to local list so the user sees it selected immediately.
      // listTables() will re-fetch on the next modal open.
      const created: TableSummary = { id: res.tableId, name: res.tableName ?? trimmed };
      setTables((prev) => [...prev, created]);
      setTableId(res.tableId);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ошибка запроса";
      setCreateTableErr(msg);
    } finally {
      setCreatingTable(false);
    }
  }

  async function handleExtract() {
    if (!text.trim()) {
      setErr("Выберите непустой фрагмент текста.");
      return;
    }
    if (!tableId || tableId === NEW_TABLE_SENTINEL) {
      setErr("Укажите таблицу.");
      return;
    }
    setErr(null);
    setPhase("extracting");
    try {
      const res = await extractTasks(text, tableId);
      if (!res.ok) {
        setErr(res.error || "AI не смог извлечь задачи");
        setPhase("input");
        return;
      }
      setSuggestions(toEditable(res.suggestions));
      setMapping(res.fieldMapping);
      setTableName(res.tableName);
      setPhase("review");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ошибка запроса";
      setErr(msg);
      setPhase("input");
    }
  }

  async function handleCreate() {
    if (!mapping || !tableId) return;
    const rows = suggestions
      .filter((s) => s.enabled && s.title.trim().length > 0)
      .map((s) => buildBatchRow(s, mapping));
    if (rows.length === 0) {
      setErr("Не осталось задач для создания.");
      return;
    }
    setErr(null);
    setPhase("committing");
    try {
      const res = await createTableRowsBatch(tableId, rows);
      if (!res.ok) {
        setErr(res.error || "не удалось создать записи");
        setPhase("review");
        return;
      }
      setCommitted(res.created);
      setPhase("done");

      const committedTasks: CommittedTask[] = res.created
        .filter((c) => c.recordId && c.clientRef)
        .map((c) => {
          const src = suggestions.find((s) => s.localId === c.clientRef);
          return {
            recordId: c.recordId!,
            title: src?.title ?? "",
            sourceText: src?.sourceText ?? null,
          };
        });
      onCommitted({ tableId, tableName, created: committedTasks });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ошибка запроса";
      setErr(msg);
      setPhase("review");
    }
  }

  function updateTask(localId: string, patch: Partial<EditableTask>) {
    setSuggestions((prev) =>
      prev.map((s) => (s.localId === localId ? { ...s, ...patch } : s))
    );
  }

  return (
    <div role="dialog" aria-modal="true" className="wl-modal-overlay" onClick={onClose}>
      <div
        className="wl-modal wl-extract-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="wl-extract-modal__header">
          <h2 className="wl-extract-modal__title">
            /extract-tasks — извлечь задачи из текста
          </h2>
          <p className="wl-extract-modal__subtitle">
            AI прочитает {sourceLabel} и предложит action items. Вы отредактируете список,
            снимете лишнее и создадите записи в MWS Tables одной пачкой.
          </p>
        </header>

        {phase === "input" && (
          <section className="wl-extract-modal__body">
            <label className="wl-extract-modal__field">
              <span>Текст для анализа</span>
              <textarea
                className="wl-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={8}
                placeholder="Вставьте или отредактируйте текст…"
              />
            </label>
            <label className="wl-extract-modal__field">
              <span>Целевая таблица</span>
              <select
                className="wl-input"
                value={tableId}
                onChange={(e) => {
                  setTableId(e.target.value);
                  setCreateTableErr(null);
                }}
                disabled={tablesLoading || creatingTable}
              >
                <option value="" disabled>
                  {tablesLoading ? "Загрузка…" : "— выберите —"}
                </option>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
                <option value={NEW_TABLE_SENTINEL}>
                  ➕ Создать новую таблицу…
                </option>
              </select>
            </label>
            {tableId === NEW_TABLE_SENTINEL && (
              <div className="wl-extract-modal__new-table">
                <label className="wl-extract-modal__field">
                  <span>Имя новой таблицы</span>
                  <input
                    className="wl-input"
                    value={newTableName}
                    onChange={(e) => setNewTableName(e.target.value)}
                    placeholder="Например: Задачи по спринту 14"
                    disabled={creatingTable}
                    autoFocus
                  />
                </label>
                <p className="wl-extract-modal__hint">
                  Будет создана таблица с полями <strong>Задача</strong>,{" "}
                  <strong>Исполнитель</strong>, <strong>Дедлайн</strong> (текст, например «до пятницы»),{" "}
                  <strong>Статус</strong>.
                </p>
                {createTableErr && (
                  <div className="wl-extract-modal__error">{createTableErr}</div>
                )}
                <div className="wl-extract-modal__new-table-actions">
                  <button
                    type="button"
                    className="wl-btn wl-btn-primary"
                    onClick={handleCreateTable}
                    disabled={creatingTable || !newTableName.trim()}
                  >
                    {creatingTable ? "Создаём…" : "Создать таблицу"}
                  </button>
                </div>
              </div>
            )}
            {err && <div className="wl-extract-modal__error">{err}</div>}
          </section>
        )}

        {phase === "extracting" && (
          <section className="wl-extract-modal__body wl-extract-modal__body--center">
            <div className="wl-extract-modal__spinner" aria-hidden />
            <span>AI анализирует текст…</span>
          </section>
        )}

        {phase === "review" && (
          <section className="wl-extract-modal__body">
            <div className="wl-extract-modal__mapping">
              <strong>Таблица:</strong> {tableName ?? tableId}
              {mapping ? (
                <span style={{ marginLeft: 12, color: "var(--color-text-tertiary)" }}>
                  поля: title → {mapping.titleField ?? "—"}
                  {mapping.assigneeField ? `, assignee → ${mapping.assigneeField}` : ""}
                  {mapping.dueDateField ? `, due → ${mapping.dueDateField}` : ""}
                </span>
              ) : null}
            </div>
            {suggestions.length === 0 && (
              <div className="wl-extract-modal__empty">
                AI не нашёл явных задач в тексте. Можно вернуться и отредактировать ввод.
              </div>
            )}
            <ul className="wl-extract-modal__list">
              {suggestions.map((s) => (
                <li key={s.localId} className="wl-extract-modal__row">
                  <label className="wl-extract-modal__toggle">
                    <input
                      type="checkbox"
                      checked={s.enabled}
                      onChange={(e) => updateTask(s.localId, { enabled: e.target.checked })}
                    />
                  </label>
                  <div className="wl-extract-modal__inputs">
                    <input
                      className="wl-input"
                      value={s.title}
                      onChange={(e) => updateTask(s.localId, { title: e.target.value })}
                      placeholder="Задача"
                    />
                    <div className="wl-extract-modal__sub">
                      <input
                        className="wl-input"
                        value={s.assignee}
                        onChange={(e) => updateTask(s.localId, { assignee: e.target.value })}
                        placeholder="Ответственный"
                      />
                      <input
                        className="wl-input"
                        value={s.dueDate}
                        onChange={(e) => updateTask(s.localId, { dueDate: e.target.value })}
                        placeholder="Срок"
                      />
                    </div>
                    {s.sourceText && (
                      <div className="wl-extract-modal__source" title={s.sourceText}>
                        «{s.sourceText}»
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {err && <div className="wl-extract-modal__error">{err}</div>}
          </section>
        )}

        {phase === "committing" && (
          <section className="wl-extract-modal__body wl-extract-modal__body--center">
            <div className="wl-extract-modal__spinner" aria-hidden />
            <span>Создаём записи в таблице…</span>
          </section>
        )}

        {phase === "done" && (
          <section className="wl-extract-modal__body">
            <div className="wl-extract-modal__done">
              ✅ Создано {committed.length} {pluralTask(committed.length)} в таблице{" "}
              <strong>{tableName ?? tableId}</strong>.
            </div>
            <ul className="wl-extract-modal__created">
              {committed.map((c) => (
                <li key={c.recordId ?? c.clientRef ?? Math.random()}>
                  {c.recordId ? (
                    <span>
                      <code>{c.recordId}</code>
                    </span>
                  ) : (
                    <span style={{ color: "var(--color-error)" }}>
                      ошибка: {c.error ?? "unknown"}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="wl-extract-modal__footer">
          {phase === "input" && (
            <>
              <button type="button" className="wl-btn wl-btn-ghost" onClick={onClose}>
                Отмена
              </button>
              <button
                type="button"
                className="wl-btn wl-btn-primary"
                onClick={handleExtract}
                disabled={
                  !text.trim() ||
                  !tableId ||
                  tableId === NEW_TABLE_SENTINEL ||
                  creatingTable
                }
              >
                Извлечь задачи
              </button>
            </>
          )}
          {phase === "review" && (
            <>
              <button
                type="button"
                className="wl-btn wl-btn-ghost"
                onClick={() => setPhase("input")}
              >
                ← Назад
              </button>
              <button
                type="button"
                className="wl-btn wl-btn-primary"
                onClick={handleCreate}
                disabled={enabledCount === 0}
              >
                Создать {enabledCount} {pluralTask(enabledCount)}
              </button>
            </>
          )}
          {phase === "done" && (
            <button type="button" className="wl-btn wl-btn-primary" onClick={onClose}>
              Готово
            </button>
          )}
          {(phase === "extracting" || phase === "committing") && (
            <button type="button" className="wl-btn wl-btn-ghost" disabled>
              Подождите…
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

function pluralTask(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "задачу";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "задачи";
  return "задач";
}
