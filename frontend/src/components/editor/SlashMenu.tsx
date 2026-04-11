import type { Editor } from "@tiptap/core";
import { forwardRef, useEffect, useImperativeHandle, useState } from "react";

export type SlashMenuItem = {
  /** Стабильный ключ списка (например id страницы при автодополнении [[) */
  id?: string;
  title: string;
  description?: string;
  run: (editor: Editor) => void;
};

export type SlashMenuProps = {
  items: SlashMenuItem[];
  command: (item: SlashMenuItem) => void;
  editor: Editor;
};

export const SlashMenu = forwardRef<{ onKeyDown: (props: { event: KeyboardEvent }) => boolean }, SlashMenuProps>(
  (props, ref) => {
    const [selected, setSelected] = useState(0);

    useEffect(() => {
      setSelected(0);
    }, [props.items]);

    useImperativeHandle(ref, () => ({
      onKeyDown: ({ event }: { event: KeyboardEvent }) => {
        if (event.key === "ArrowUp") {
          setSelected((s) => (s + props.items.length - 1) % props.items.length);
          return true;
        }
        if (event.key === "ArrowDown") {
          setSelected((s) => (s + 1) % props.items.length);
          return true;
        }
        if (event.key === "Enter") {
          const item = props.items[selected];
          if (item) props.command(item);
          return true;
        }
        return false;
      },
    }));

    if (!props.items.length) {
      return (
        <div className="slash-menu" style={{ padding: 8, color: "#64748b", fontSize: 13 }}>
          Ничего не найдено
        </div>
      );
    }

    return (
      <div
        className="slash-menu"
        style={{
          background: "#fff",
          borderRadius: 8,
          boxShadow: "0 4px 24px rgba(0,0,0,0.12)",
          border: "1px solid #e2e8f0",
          minWidth: 220,
          maxHeight: 280,
          overflowY: "auto",
          padding: 4,
        }}
      >
        {props.items.map((item, index) => (
          <button
            key={item.id ?? item.title}
            type="button"
            onClick={() => props.command(item)}
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              padding: "8px 10px",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
              background: index === selected ? "#eff6ff" : "transparent",
              color: "#0f172a",
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 13 }}>{item.title}</div>
            {item.description ? (
              <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>{item.description}</div>
            ) : null}
          </button>
        ))}
      </div>
    );
  }
);

SlashMenu.displayName = "SlashMenu";
