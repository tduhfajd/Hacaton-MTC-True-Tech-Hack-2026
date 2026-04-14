import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { BubbleMenu } from "@tiptap/react";

type Props = Readonly<{
  editor: Editor | null;
  onAiRewrite?: () => void;
  onComment?: () => void;
}>;

const btnStyle = (active: boolean): React.CSSProperties => ({
  width: 28,
  height: 28,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 13,
  fontWeight: 600,
  border: "none",
  borderRadius: "var(--radius-md)",
  background: active ? "var(--color-bg-tertiary)" : "transparent",
  cursor: "pointer",
  color: active ? "var(--color-accent)" : "var(--color-text-primary)",
  transition: "background var(--transition-fast), color var(--transition-fast)",
});

function isMacPlatform() {
  return typeof navigator !== "undefined" && /Mac|iPhone|iPod|iPad/i.test(navigator.platform);
}

function formatShortcut(mac: string, win: string) {
  return isMacPlatform() ? mac : win;
}

export function EditorBubbleMenu({ editor, onAiRewrite, onComment }: Props) {
  const [linkInput, setLinkInput] = useState<string | null>(null);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkNewTab, setLinkNewTab] = useState(false);

  if (!editor) return null;

  function applyLink() {
    const url = linkInput ?? "";
    if (url.trim()) {
      const href = url.startsWith("http") ? url : `https://${url}`;
      const attrs: Record<string, unknown> = { href };
      if (linkNewTab) attrs.target = "_blank";
      if (linkLabel.trim()) {
        editor!.chain().focus().deleteSelection().insertContent({
          type: "text",
          text: linkLabel.trim(),
          marks: [{ type: "link", attrs }],
        }).run();
      } else {
        editor!.chain().focus().setMark("link", attrs).run();
      }
    } else {
      editor!.chain().focus().unsetMark("link").run();
    }
    setLinkInput(null);
    setLinkLabel("");
    setLinkNewTab(false);
  }

  function cancelLink() {
    setLinkInput(null);
    setLinkLabel("");
    setLinkNewTab(false);
  }

  function wrapSelectionInCodeBlock() {
    const { from, to, empty } = editor.state.selection;
    const text = empty ? "" : editor.state.doc.textBetween(from, to, "\n");
    editor
      .chain()
      .focus()
      .insertContentAt({ from, to }, [
        {
          type: "codeBlock",
          content: text ? [{ type: "text", text }] : [],
        },
        { type: "paragraph" },
      ])
      .run();
  }

  const keepSelection = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
  };

  return (
    <>
    <BubbleMenu
      editor={editor}
      tippyOptions={{ duration: 120, placement: "top" }}
      shouldShow={({ editor: ed, from, to }) => {
        if (from === to) return false;
        if (ed.isActive("codeBlock")) return false;
        return true;
      }}
    >
      <div
        style={{
          display: "flex",
          gap: 2,
          padding: 4,
          background: "var(--color-bg-primary)",
          borderRadius: "var(--radius-lg)",
          border: "1px solid var(--color-border)",
          boxShadow: "var(--shadow-md)",
          alignItems: "center",
        }}
      >
        <button type="button" onMouseDown={keepSelection} style={btnStyle(editor.isActive("bold"))} onClick={() => editor.chain().focus().toggleBold().run()} title={`Жирный (${formatShortcut("⌘B", "Ctrl+B")})`}>
          B
        </button>
        <button type="button" onMouseDown={keepSelection} style={{...btnStyle(editor.isActive("italic")), fontStyle: "italic"}} onClick={() => editor.chain().focus().toggleItalic().run()} title={`Курсив (${formatShortcut("⌘I", "Ctrl+I")})`}>
          I
        </button>
        <button type="button" onMouseDown={keepSelection} style={{...btnStyle(editor.isActive("underline")), textDecoration: "underline"}} onClick={() => editor.chain().focus().toggleUnderline().run()} title={`Подчёркнутый (${formatShortcut("⌘U", "Ctrl+U")})`}>
          U
        </button>
        <button type="button" onMouseDown={keepSelection} style={{...btnStyle(editor.isActive("strike")), textDecoration: "line-through"}} onClick={() => editor.chain().focus().toggleStrike().run()} title="Зачёркнутый">
          S
        </button>
        <span style={{ width: 1, background: "var(--color-border)", margin: "4px 2px", alignSelf: "stretch" }} />
        <button type="button" onMouseDown={keepSelection} style={btnStyle(editor.isActive("highlight"))} onClick={() => editor.chain().focus().toggleHighlight().run()} title={`Маркер (${formatShortcut("⌘⇧H", "Ctrl+Shift+H")})`}>
          H
        </button>
        <button type="button" onMouseDown={keepSelection} style={btnStyle(editor.isActive("code"))} onClick={() => editor.chain().focus().toggleCode().run()} title={`Инлайн-код (${formatShortcut("⌘E", "Ctrl+E")})`}>
          {"</>"}
        </button>
        <button type="button" onMouseDown={keepSelection} style={btnStyle(false)} onClick={wrapSelectionInCodeBlock} title="Блок кода">
          {"{ }"}
        </button>
        <span style={{ width: 1, background: "var(--color-border)", margin: "4px 2px", alignSelf: "stretch" }} />
        <button
          type="button"
          onMouseDown={keepSelection}
          style={btnStyle(editor.isActive("link"))}
          onClick={() => {
            if (editor.isActive("link")) {
              editor.chain().focus().unsetMark("link").run();
            } else {
              setLinkInput("");
              setLinkLabel("");
              setLinkNewTab(false);
            }
          }}
          title="Ссылка"
        >
          🔗
        </button>
        {onComment && (
          <button
            type="button"
            onMouseDown={keepSelection}
            style={{
              ...btnStyle(false),
              fontSize: 12,
              width: "auto",
              padding: "0 5px",
            }}
            onClick={onComment}
            title="Комментарий"
          >
            💬
          </button>
        )}
        {onAiRewrite && (
          <>
            <span style={{ width: 1, background: "var(--color-border)", margin: "4px 2px", alignSelf: "stretch" }} />
            <button
              type="button"
              onMouseDown={keepSelection}
              style={{
                ...btnStyle(false),
                fontSize: 11,
                width: "auto",
                padding: "0 6px",
                color: "var(--color-accent)",
                fontWeight: 500,
              }}
              onClick={onAiRewrite}
              title="AI Rewrite"
            >
              ✨ AI
            </button>
          </>
        )}
      </div>
    </BubbleMenu>

      {linkInput !== null && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 9999,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(29,32,35,0.3)",
        }} onClick={(e) => { if (e.target === e.currentTarget) cancelLink(); }}>
          <div style={{
            background: "var(--color-bg-primary)", borderRadius: "var(--radius-xl)",
            boxShadow: "var(--shadow-md)", padding: 20, width: 340,
          }}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 14, color: "var(--color-text-primary)" }}>
              Вставить ссылку
            </div>
            <label style={{ fontSize: 12, color: "var(--color-text-secondary)", display: "block", marginBottom: 4 }}>Текст ссылки</label>
            <input className="wl-input" value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} placeholder="Текст ссылки" style={{ width: "100%", marginBottom: 12 }} />
            <label style={{ fontSize: 12, color: "var(--color-text-secondary)", display: "block", marginBottom: 4 }}>Адрес</label>
            <input autoFocus className="wl-input" value={linkInput} onChange={(e) => setLinkInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") applyLink(); if (e.key === "Escape") cancelLink(); }}
              placeholder="https://..." style={{ width: "100%", marginBottom: 12 }} />
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--color-text-secondary)", marginBottom: 16, cursor: "pointer" }}>
              <input type="checkbox" checked={linkNewTab} onChange={(e) => setLinkNewTab(e.target.checked)} />
              Открывать в новой вкладке
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="wl-btn wl-btn-primary" onClick={applyLink} style={{ flex: 1 }}>Добавить</button>
              <button type="button" className="wl-btn wl-btn-secondary" onClick={cancelLink} style={{ flex: 1 }}>Отмена</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
