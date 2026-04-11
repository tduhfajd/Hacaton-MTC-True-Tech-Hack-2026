import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";

type TocItem = { id: string; text: string; level: number };

export function TableOfContents({ editor }: { editor: Editor | null }) {
  const [items, setItems] = useState<TocItem[]>([]);

  useEffect(() => {
    if (!editor) return;

    function extract() {
      const headings: TocItem[] = [];
      editor!.state.doc.descendants((node, pos) => {
        if (node.type.name === "heading") {
          const id = `heading-${pos}`;
          headings.push({
            id,
            text: node.textContent,
            level: node.attrs.level as number,
          });
        }
      });
      setItems(headings);
    }

    extract();
    editor.on("update", extract);
    return () => { editor.off("update", extract); };
  }, [editor]);

  if (items.length === 0) return null;

  function scrollTo(id: string) {
    const pos = parseInt(id.replace("heading-", ""), 10);
    if (!editor) return;
    editor.commands.focus();
    editor.commands.setTextSelection(pos + 1);
    const domNode = editor.view.domAtPos(pos + 1);
    const el = domNode.node instanceof HTMLElement ? domNode.node : domNode.node.parentElement;
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div>
      <h3
        style={{
          margin: "0 0 8px",
          fontSize: 12,
          fontWeight: 600,
          color: "var(--color-text-tertiary)",
          textTransform: "uppercase",
          letterSpacing: "0.5px",
        }}
      >
        Содержание
      </h3>
      <nav style={{ display: "flex", flexDirection: "column", gap: 1 }}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => scrollTo(item.id)}
            style={{
              background: "transparent",
              border: "none",
              textAlign: "left",
              fontSize: 12,
              lineHeight: "20px",
              color: "var(--color-text-secondary)",
              cursor: "pointer",
              paddingLeft: (item.level - 1) * 12 + 4,
              paddingTop: 3,
              paddingBottom: 3,
              paddingRight: 4,
              borderRadius: "var(--radius-sm)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              transition: "background var(--transition-fast)",
            }}
            onMouseOver={(e) => { e.currentTarget.style.background = "var(--color-bg-secondary)"; }}
            onMouseOut={(e) => { e.currentTarget.style.background = "transparent"; }}
          >
            {item.text || "(пусто)"}
          </button>
        ))}
      </nav>
    </div>
  );
}
