import { Mark, mergeAttributes } from "@tiptap/core";

/**
 * Inline mark applied to the {@code sourceText} of an extracted action item after the user
 * commits the wizard. Stores the target table + recordId so we can render a tooltip
 * («→ Tasks #rec42») and, in the future, link to the row in MWS Tables. Intentionally not
 * {@code inclusive} — typing after the mark boundary should not extend it.
 */
export const ExtractedTask = Mark.create({
  name: "extractedTask",
  inclusive: false,

  addAttributes() {
    return {
      tableId: { default: null },
      recordId: { default: null },
      tableName: { default: null },
      title: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: "span[data-extracted-task]",
        getAttrs: (el) => {
          const node = el as HTMLElement;
          return {
            tableId: node.getAttribute("data-table-id"),
            recordId: node.getAttribute("data-record-id"),
            tableName: node.getAttribute("data-table-name"),
            title: node.getAttribute("data-task-title"),
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const recordId = HTMLAttributes.recordId as string | undefined;
    const tableName = (HTMLAttributes.tableName as string | null) ?? "Tasks";
    const title = HTMLAttributes.title as string | null;
    const tooltip = recordId
      ? `→ ${tableName}${title ? ` · ${title}` : ""} (${recordId})`
      : `→ ${tableName}`;
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-extracted-task": "true",
        "data-table-id": HTMLAttributes.tableId,
        "data-record-id": recordId,
        "data-table-name": tableName,
        "data-task-title": title,
        title: tooltip,
        class: "wl-extracted-task",
      }),
      0,
    ];
  },
});
