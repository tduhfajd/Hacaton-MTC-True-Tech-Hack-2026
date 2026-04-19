import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { LiveBindingView } from "../LiveBindingView";
import type { BindingAggregation, BindingFilter } from "../../../lib/bindingQuery";

/*
 * Inline atomic node that represents a single live data binding
 * (e.g. `{{table:tasks.count() where status="done"}}`).
 *
 * Attributes are stored as plain JSON-compatible values so TipTap
 * can round-trip them through HTML / ProseMirror JSON without extra
 * serialization logic. The node view re-evaluates the binding on
 * mount and on a fixed polling interval.
 */

export type LiveBindingAttrs = {
  tableId: string;
  aggregation: BindingAggregation;
  field: string | null;
  filter: BindingFilter | null;
  label: string | null;
};

export const LiveBinding = Node.create({
  name: "liveBinding",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      tableId: { default: "" },
      aggregation: { default: "count" },
      field: { default: null },
      filter: { default: null },
      label: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-type="live-binding"]',
        getAttrs: (dom) => {
          const el = dom as HTMLElement;
          let filter: unknown = null;
          const raw = el.getAttribute("data-filter");
          if (raw) {
            try {
              filter = JSON.parse(raw);
            } catch {
              filter = null;
            }
          }
          return {
            tableId: el.getAttribute("data-table-id") ?? "",
            aggregation: el.getAttribute("data-aggregation") ?? "count",
            field: el.getAttribute("data-field") || null,
            filter,
            label: el.getAttribute("data-label") || null,
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes, node }) {
    const filterJson = node.attrs.filter ? JSON.stringify(node.attrs.filter) : null;
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-type": "live-binding",
        "data-table-id": node.attrs.tableId ?? "",
        "data-aggregation": node.attrs.aggregation ?? "count",
        "data-field": node.attrs.field ?? "",
        "data-filter": filterJson ?? "",
        "data-label": node.attrs.label ?? "",
      }),
      node.attrs.label ?? "{{…}}",
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(LiveBindingView);
  },
});
