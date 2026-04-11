import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { ReactRenderer } from "@tiptap/react";
import Suggestion from "@tiptap/suggestion";
import { PluginKey } from "@tiptap/pm/state";
import tippy, { type Instance } from "tippy.js";
import { listPages, type PageSummary } from "../../../api";
import { SlashMenu, type SlashMenuItem } from "../SlashMenu";
import { findWikiLinkBracketMatch, isInCodeBlock } from "./findWikiLinkBracketMatch";

export type WikiLinkBracketOptions = {
  excludePageId: string;
};

function insertWikiPageLink(editor: Editor, p: PageSummary) {
  const label = p.title?.trim() || "Страница";
  editor
    .chain()
    .focus()
    .insertContent({
      type: "text",
      text: label,
      marks: [{ type: "wikiLink", attrs: { pageId: p.id, title: label } }],
    })
    .run();
}

export const WikiLinkBracketSuggestion = Extension.create<WikiLinkBracketOptions>({
  name: "wikiLinkBracketSuggestion",

  addOptions() {
    return {
      excludePageId: "",
    };
  },

  addProseMirrorPlugins() {
    const excludePageId = this.options.excludePageId;

    return [
      Suggestion<SlashMenuItem, SlashMenuItem>({
        editor: this.editor,
        pluginKey: new PluginKey("wikiLinkBracketSuggest"),
        char: "[",
        allowedPrefixes: null,
        allowSpaces: true,
        findSuggestionMatch: findWikiLinkBracketMatch,
        allow: ({ state, range }) => {
          const $from = state.doc.resolve(range.from);
          return !isInCodeBlock($from);
        },
        items: async ({ query }) => {
          const all = await listPages();
          const q = query.trim().toLowerCase();
          const filtered = all
            .filter((p) => p.id !== excludePageId)
            .filter((p) => !q || p.title.toLowerCase().includes(q))
            .slice(0, 20);
          return filtered.map((p) => ({
            id: p.id,
            title: p.title,
            description: "Страница",
            run: (ed: Editor) => insertWikiPageLink(ed, p),
          }));
        },
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run();
          props.run(editor);
        },
        render: () => {
          let component: ReactRenderer | null = null;
          let popup: Instance | null = null;

          return {
            onStart: (props) => {
              component = new ReactRenderer(SlashMenu, {
                props: {
                  ...props,
                  items: props.items,
                  command: (item: SlashMenuItem) => {
                    props.command(item);
                  },
                },
                editor: props.editor,
              });
              const el = component.element;
              popup = tippy(document.body, {
                getReferenceClientRect: () => props.clientRect?.() ?? new DOMRect(0, 0, 0, 0),
                appendTo: () => document.body,
                content: el,
                showOnCreate: true,
                interactive: true,
                trigger: "manual",
                placement: "bottom-start",
              });
            },
            onUpdate(props) {
              component?.updateProps({
                ...props,
                items: props.items,
                command: (item: SlashMenuItem) => {
                  props.command(item);
                },
              });
              popup?.setProps({
                getReferenceClientRect: () => props.clientRect?.() ?? new DOMRect(0, 0, 0, 0),
              });
            },
            onKeyDown(props) {
              if (props.event.key === "Escape") {
                popup?.hide();
                return true;
              }
              const ref = component?.ref as { onKeyDown?: (p: { event: KeyboardEvent }) => boolean } | undefined;
              return ref?.onKeyDown?.(props) ?? false;
            },
            onExit() {
              popup?.destroy();
              component?.destroy();
              popup = null;
              component = null;
            },
          };
        },
      }),
    ];
  },
});
