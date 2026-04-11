type Props = {
  open: boolean;
  onClose: () => void;
};

const rows: { keys: string; desc: string }[] = [
  { keys: "⌘S", desc: "Сохранить страницу" },
  { keys: "⌘K", desc: "Вставить ссылку на страницу" },
  { keys: "⌘/", desc: "Вставить «/» — slash-menu" },
  { keys: "⌘⇧/", desc: "Эта подсказка" },
  { keys: "⌘B", desc: "Жирный" },
  { keys: "⌘I", desc: "Курсив" },
  { keys: "⌘U", desc: "Подчёркнутый" },
  { keys: "⌘⇧H", desc: "Маркер" },
  { keys: "⌘E", desc: "Инлайн-код" },
  { keys: "Tab", desc: "Уровень списка" },
  { keys: "/", desc: "Slash-menu команд" },
  { keys: "[[", desc: "Ссылка с автодополнением" },
  { keys: "Collab", desc: "Совместное редактирование (Hocuspocus)" },
];

export function KeyboardShortcutsModal({ open, onClose }: Props) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="kbd-help-title"
      className="wl-modal-overlay"
      onClick={onClose}
    >
      <div className="wl-modal" style={{ padding: "20px 24px" }} onClick={(e) => e.stopPropagation()}>
        <h2
          id="kbd-help-title"
          style={{
            margin: "0 0 16px",
            fontFamily: "var(--font-heading)",
            fontSize: 18,
            fontWeight: 500,
          }}
        >
          Горячие клавиши
        </h2>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <tbody>
            {rows.map((r) => (
              <tr key={r.keys}>
                <td
                  style={{
                    padding: "6px 14px 6px 0",
                    verticalAlign: "top",
                    whiteSpace: "nowrap",
                  }}
                >
                  <kbd
                    style={{
                      display: "inline-block",
                      fontFamily: "var(--font-body)",
                      fontSize: 12,
                      fontWeight: 600,
                      background: "var(--color-bg-secondary)",
                      border: "1px solid var(--color-border)",
                      borderRadius: "var(--radius-sm)",
                      padding: "2px 6px",
                      color: "var(--color-text-primary)",
                    }}
                  >
                    {r.keys}
                  </kbd>
                </td>
                <td
                  style={{
                    padding: "6px 0",
                    color: "var(--color-text-secondary)",
                    verticalAlign: "top",
                  }}
                >
                  {r.desc}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ margin: "14px 0 0", fontSize: 11, color: "var(--color-text-tertiary)" }}>
          На Windows/Linux используйте Ctrl вместо ⌘
        </p>
        <div style={{ marginTop: 16, textAlign: "right" }}>
          <button type="button" className="wl-btn wl-btn-secondary" onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
