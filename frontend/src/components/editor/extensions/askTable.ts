import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { AskTableView } from "../AskTableView";

/*
 * Block-level atomic node that holds a natural-language `/ask` question against
 * MWS Tables. Stored attributes are only the raw user intent (question + optional
 * tableId pin). The generated filter, records, and any error live in the node
 * view's local state and are recomputed on mount / explicit refresh — this keeps
 * the document self-describing ("what did the user ask?") without freezing stale
 * data into the ProseMirror JSON.
 */

export type AskTableAttrs = {
  question: string;
  tableId: string | null;
};

export const AskTable = Node.create({
  name: "askTable",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      question: { default: "" },
      tableId: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="ask-table"]',
        getAttrs: (dom) => {
          const el = dom as HTMLElement;
          return {
            question: el.getAttribute("data-question") ?? "",
            tableId: el.getAttribute("data-table-id") || null,
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes, node }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "ask-table",
        "data-question": node.attrs.question ?? "",
        "data-table-id": node.attrs.tableId ?? "",
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AskTableView);
  },
});
