import { Extension } from "@tiptap/core";

/**
 * Доп. сочетания из PLAN (W3): Tab в списках, Cmd+E — инлайн-код, Cmd+Shift+H — highlight.
 */
export const WikiLiveKeymap = Extension.create({
  name: "wikiLiveKeymap",

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (this.editor.can().sinkListItem("listItem")) {
          return this.editor.chain().focus().sinkListItem("listItem").run();
        }
        return false;
      },
      "Shift-Tab": () => {
        if (this.editor.can().liftListItem("listItem")) {
          return this.editor.chain().focus().liftListItem("listItem").run();
        }
        return false;
      },
      "Mod-e": () => this.editor.chain().focus().toggleCode().run(),
      "Mod-Shift-h": () => this.editor.chain().focus().toggleHighlight().run(),
    };
  },
});
