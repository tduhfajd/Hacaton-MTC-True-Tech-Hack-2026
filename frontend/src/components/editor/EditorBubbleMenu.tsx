import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { BubbleMenu } from "@tiptap/react";

type Props = {
  editor: Editor | null;
  onAiRewrite?: () => void;
  onComment?: () => void;
};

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

export function EditorBubbleMenu({ editor, onAiRewrite, onComment }: Props) {
  const [linkInput, setLinkInput] = useState<string | null>(null);

  if (!editor) return null;

  function setLink(url: string) {
    if (url.trim()) {
      const href = url.startsWith("http") ? url : `https://${url}`;
      editor!.chain().focus().setMark("link", { href }).run();
    } else {
      editor!.chain().focus().unsetMark("link").run();
    }
    setLinkInput(null);
  }

  return (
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
        <button type="button" style={btnStyle(editor.isActive("bold"))} onClick={() => editor.chain().focus().toggleBold().run()} title="Жирный (⌘B)">
          B
        </button>
        <button type="button" style={{...btnStyle(editor.isActive("italic")), fontStyle: "italic"}} onClick={() => editor.chain().focus().toggleItalic().run()} title="Курсив (⌘I)">
          I
        </button>
        <button type="button" style={{...btnStyle(editor.isActive("underline")), textDecoration: "underline"}} onClick={() => editor.chain().focus().toggleUnderline().run()} title="Подчёркнутый (⌘U)">
          U
        </button>
        <button type="button" style={{...btnStyle(editor.isActive("strike")), textDecoration: "line-through"}} onClick={() => editor.chain().focus().toggleStrike().run()} title="Зачёркнутый">
          S
        </button>
        <span style={{ width: 1, background: "var(--color-border)", margin: "4px 2px", alignSelf: "stretch" }} />
        <button type="button" style={btnStyle(editor.isActive("highlight"))} onClick={() => editor.chain().focus().toggleHighlight().run()} title="Маркер (⌘⇧H)">
          H
        </button>
        <button type="button" style={btnStyle(editor.isActive("code"))} onClick={() => editor.chain().focus().toggleCode().run()} title="Код (⌘E)">
          {"</>"}
        </button>
        <span style={{ width: 1, background: "var(--color-border)", margin: "4px 2px", alignSelf: "stretch" }} />
        {linkInput !== null ? (
          <input
            autoFocus
            placeholder="URL…"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") setLink(linkInput);
              if (e.key === "Escape") setLinkInput(null);
            }}
            onBlur={() => setLink(linkInput)}
            style={{
              width: 140,
              fontSize: 12,
              padding: "2px 6px",
              border: "1px solid var(--color-accent)",
              borderRadius: "var(--radius-sm)",
              outline: "none",
            }}
          />
        ) : (
          <button
            type="button"
            style={btnStyle(editor.isActive("link"))}
            onClick={() => {
              if (editor.isActive("link")) {
                editor.chain().focus().unsetMark("link").run();
              } else {
                setLinkInput("");
              }
            }}
            title="Ссылка"
          >
            🔗
          </button>
        )}
        {onComment && (
          <button
            type="button"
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
  );
}
