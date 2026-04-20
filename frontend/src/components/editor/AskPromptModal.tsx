import { useEffect, useState } from "react";
import { listTables, type TableSummary } from "../../api";

type PickedAsk = Readonly<{
  question: string;
  tableId: string | null;
}>;

type Props = Readonly<{
  open: boolean;
  onClose: () => void;
  onPick: (picked: PickedAsk) => void;
  /**
   * Table ids currently embedded on the page. When the page has exactly one
   * embedded table we preselect it so users don't accidentally /ask "Риски",
   * have the LLM route the question to another table ("Задачи"), and wonder
   * why the result is empty. Empty array ⇒ no preselection.
   */
  pageTableIds?: readonly string[];
}>;

const EXAMPLES = [
  "Все задачи в работе",
  "Задачи с приоритетом > 2",
  "Сортируй по сроку по возрастанию",
  "Только завершённые задачи за последнюю неделю",
];

export function AskPromptModal({ open, onClose, onPick, pageTableIds = [] }: Props) {
  const [question, setQuestion] = useState("");
  const [tableId, setTableId] = useState<string>("");
  const [tables, setTables] = useState<TableSummary[]>([]);
  const [tablesLoading, setTablesLoading] = useState(false);
  const [tablesErr, setTablesErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuestion("");
    setTableId("");
    setTablesLoading(true);
    setTablesErr(null);
    listTables()
      .then((loaded) => {
        setTables(loaded);
        // Preselect when the page embeds a single table — we only "snap" on an
        // unambiguous signal; multi-table pages keep the "let AI decide" default
        // so the LLM's routing heuristic still gets a chance.
        const uniquePageIds = Array.from(new Set(pageTableIds));
        if (uniquePageIds.length === 1) {
          const candidate = uniquePageIds[0];
          if (loaded.some((t) => t.id === candidate)) {
            setTableId(candidate!);
          }
        }
      })
      .catch((e: Error) => setTablesErr(e.message || "ошибка"))
      .finally(() => setTablesLoading(false));
    // pageTableIds is intentionally excluded — we only snap at modal open,
    // re-running on every keystroke would fight manual user choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const canInsert = question.trim().length >= 2;

  function handleInsert() {
    if (!canInsert) return;
    onPick({
      question: question.trim(),
      tableId: tableId ? tableId : null,
    });
    onClose();
  }

  return (
    <div role="dialog" aria-modal="true" className="wl-modal-overlay" onClick={onClose}>
      <div
        className="wl-modal"
        style={{ padding: 20, minWidth: 460, maxWidth: 560 }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2
          style={{
            margin: "0 0 6px",
            fontFamily: "var(--font-heading)",
            fontSize: 18,
            fontWeight: 500,
          }}
        >
          /ask — вопрос к таблице на естественном языке
        </h2>
        <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--color-text-tertiary)" }}>
          AI переведёт ваш вопрос в структурированный фильтр к MWS Tables и покажет результат
          прямо на странице. Можно пересчитать позже (полезно для «на этой неделе»).
        </p>

        <label
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 4,
            fontSize: 12,
            color: "var(--color-text-tertiary)",
            marginBottom: 12,
          }}
        >
          Ваш вопрос
          <textarea
            autoFocus
            className="wl-input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={3}
            placeholder="Например: покажи все задачи в работе с высоким приоритетом"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleInsert();
            }}
            style={{ padding: "8px 10px", resize: "vertical", fontSize: 14 }}
          />
        </label>

        <label
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 4,
            fontSize: 12,
            color: "var(--color-text-tertiary)",
            marginBottom: 14,
          }}
        >
          Таблица (необязательно — AI сам выберет)
          <select
            className="wl-input"
            value={tableId}
            onChange={(e) => setTableId(e.target.value)}
            disabled={tablesLoading}
            style={{ padding: "6px 8px" }}
          >
            <option value="">— пусть AI решит —</option>
            {tables.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          {tableId &&
          Array.from(new Set(pageTableIds)).length === 1 &&
          pageTableIds[0] === tableId ? (
            <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>
              Автоматически выбрана таблица с этой страницы. Можно изменить.
            </span>
          ) : null}
          {tablesErr ? (
            <span style={{ fontSize: 11, color: "var(--color-error)" }}>{tablesErr}</span>
          ) : null}
        </label>

        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: "var(--color-text-tertiary)", marginBottom: 4 }}>
            Примеры:
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                className="wl-btn wl-btn-ghost"
                onClick={() => setQuestion(ex)}
                style={{ fontSize: 12, padding: "4px 10px", height: "auto" }}
              >
                {ex}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="wl-btn wl-btn-ghost" onClick={onClose}>
            Отмена
          </button>
          <button
            type="button"
            className="wl-btn wl-btn-primary"
            onClick={handleInsert}
            disabled={!canInsert}
          >
            Вставить
          </button>
        </div>
      </div>
    </div>
  );
}
