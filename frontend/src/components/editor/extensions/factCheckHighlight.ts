import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/**
 * Fact-check highlighter — ProseMirror <em>decoration</em> extension (not a mark).
 *
 * Why decorations, not marks:
 *  - highlights are ephemeral UI state, not a property of the document. Marks serialize
 *    into the page JSON and would «survive» save/load even after the user edits the
 *    underlying prose, leaving a stale red underline with nothing to click through to.
 *  - decorations auto-map through {@code tr.mapping} on every doc change, so as soon as
 *    the user edits the quoted claim, the underline follows the text; if the claim is
 *    removed entirely, the decoration disappears naturally on next {@code setIssues} call
 *    when we rebuild.
 *  - decorations are free: no schema change, no extra storage.
 *
 * Rendering contract — each decoration carries:
 *   class="wl-fact-mismatch" | "wl-fact-match"
 *   title="<tooltip>"
 *   data-fact-issue-id="<stable id>"      — used by the click-handler to notify the
 *                                            sidebar which issue to focus.
 */

export type FactCheckHighlightIssue = {
  id: string;
  claim: string;
  isMismatch: boolean;
  tooltip: string;
};

type Options = {
  onIssueClick?: (id: string) => void;
};

const pluginKey = new PluginKey<DecorationSet>("factCheckHighlight");
const META_KEY = "factCheckIssues";

export const FactCheckHighlight = Extension.create<Options>({
  name: "factCheckHighlight",

  addOptions() {
    return { onIssueClick: undefined };
  },

  addProseMirrorPlugins() {
    const opts = this.options;
    return [
      new Plugin<DecorationSet>({
        key: pluginKey,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, old) => {
            const meta = tr.getMeta(META_KEY) as FactCheckHighlightIssue[] | null | undefined;
            if (meta !== undefined) {
              return buildDecorations(tr.doc, meta ?? []);
            }
            if (tr.docChanged) {
              return old.map(tr.mapping, tr.doc);
            }
            return old;
          },
        },
        props: {
          decorations(state) {
            return pluginKey.getState(state) ?? DecorationSet.empty;
          },
          handleClick: (_view, _pos, event) => {
            const target = event.target as HTMLElement | null;
            if (!target) return false;
            const el = target.closest("[data-fact-issue-id]") as HTMLElement | null;
            if (!el) return false;
            const id = el.getAttribute("data-fact-issue-id");
            if (!id) return false;
            opts.onIssueClick?.(id);
            return false;
          },
        },
      }),
    ];
  },
});

/** Imperative setter — call from the sidebar when the issues list changes. */
export function setFactCheckIssues(editor: Editor, issues: FactCheckHighlightIssue[]): void {
  const tr = editor.state.tr.setMeta(META_KEY, issues);
  editor.view.dispatch(tr);
}

function buildDecorations(doc: PmNode, issues: FactCheckHighlightIssue[]): DecorationSet {
  if (!issues || issues.length === 0) return DecorationSet.empty;
  const decos: Decoration[] = [];

  doc.descendants((node, pos) => {
    if (!node.isText) return;
    const text = node.text ?? "";
    if (!text) return;
    for (const iss of issues) {
      const needle = iss.claim;
      if (!needle || needle.length < 2) continue;
      let from = 0;
      while (from < text.length) {
        const idx = text.indexOf(needle, from);
        if (idx < 0) break;
        const start = pos + idx;
        const end = start + needle.length;
        decos.push(
          Decoration.inline(start, end, {
            class: iss.isMismatch ? "wl-fact-mismatch" : "wl-fact-match",
            title: iss.tooltip,
            "data-fact-issue-id": iss.id,
          })
        );
        from = idx + needle.length;
      }
    }
  });

  return DecorationSet.create(doc, decos);
}
