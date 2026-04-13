import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { EmbeddedTableView } from "../EmbeddedTableView";

export const EmbeddedTable = Node.create({
  name: "embeddedTable",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      tableId: {
        default: null,
      },
      viewId: {
        default: null,
      },
      viewType: {
        default: "Grid",
      },
      displayMode: {
        default: null,
      },
      tableName: {
        default: null,
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="embedded-table"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "embedded-table" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EmbeddedTableView);
  },
});
