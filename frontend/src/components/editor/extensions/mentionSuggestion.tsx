import { ReactRenderer } from "@tiptap/react";
import tippy, { type Instance } from "tippy.js";
import type { SuggestionOptions, SuggestionProps } from "@tiptap/suggestion";
import { listPages, type PageSummary } from "../../../api";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useState,
  useCallback,
} from "react";

type MentionItem = { id: string; label: string };

const MentionList = forwardRef<
  { onKeyDown: (p: { event: KeyboardEvent }) => boolean },
  SuggestionProps<MentionItem>
>((props, ref) => {
  const [idx, setIdx] = useState(0);

  useEffect(() => setIdx(0), [props.items]);

  const select = useCallback(
    (i: number) => {
      const item = props.items[i];
      if (item) props.command(item);
    },
    [props]
  );

  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }: { event: KeyboardEvent }) => {
      if (event.key === "ArrowUp") {
        setIdx((i) => (i > 0 ? i - 1 : props.items.length - 1));
        return true;
      }
      if (event.key === "ArrowDown") {
        setIdx((i) => (i < props.items.length - 1 ? i + 1 : 0));
        return true;
      }
      if (event.key === "Enter") {
        select(idx);
        return true;
      }
      return false;
    },
  }));

  return (
    <div
      style={{
        background: "var(--color-bg-primary)",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-lg)",
        boxShadow: "var(--shadow-md)",
        padding: 4,
        maxHeight: 200,
        overflow: "auto",
        minWidth: 180,
      }}
    >
      {props.items.length === 0 && (
        <div style={{ padding: "6px 10px", fontSize: 12, color: "var(--color-text-tertiary)" }}>
          Нет результатов
        </div>
      )}
      {props.items.map((item, i) => (
        <button
          key={item.id}
          type="button"
          onClick={() => select(i)}
          style={{
            display: "block",
            width: "100%",
            textAlign: "left",
            padding: "6px 10px",
            border: "none",
            borderRadius: "var(--radius-md)",
            background: i === idx ? "var(--color-bg-secondary)" : "transparent",
            cursor: "pointer",
            fontSize: 13,
            color: "var(--color-text-primary)",
          }}
        >
          @ {item.label}
        </button>
      ))}
    </div>
  );
});

MentionList.displayName = "MentionList";

let cachedPages: PageSummary[] | null = null;

export const mentionSuggestion: Omit<SuggestionOptions<MentionItem>, "editor"> = {
  items: async ({ query }) => {
    if (!cachedPages) {
      try { cachedPages = await listPages(); } catch { cachedPages = []; }
    }
    const q = query.toLowerCase();
    return cachedPages
      .filter((p) => p.title.toLowerCase().includes(q))
      .slice(0, 8)
      .map((p) => ({ id: p.id, label: p.title }));
  },

  render: () => {
    let component: ReactRenderer | null = null;
    let popup: Instance | null = null;

    return {
      onStart: (props) => {
        component = new ReactRenderer(MentionList, { props, editor: props.editor });
        popup = tippy(document.body, {
          getReferenceClientRect: () => props.clientRect?.() ?? new DOMRect(),
          appendTo: () => document.body,
          content: component.element,
          showOnCreate: true,
          interactive: true,
          trigger: "manual",
          placement: "bottom-start",
        });
      },
      onUpdate(props) {
        component?.updateProps(props);
        popup?.setProps({
          getReferenceClientRect: () => props.clientRect?.() ?? new DOMRect(),
        });
      },
      onKeyDown(props) {
        if (props.event.key === "Escape") { popup?.hide(); return true; }
        const ref = component?.ref as
          | { onKeyDown?: (p: { event: KeyboardEvent }) => boolean }
          | undefined;
        return ref?.onKeyDown?.(props) ?? false;
      },
      onExit() {
        popup?.destroy();
        component?.destroy();
        popup = null;
        component = null;
        cachedPages = null;
      },
    };
  },
};
