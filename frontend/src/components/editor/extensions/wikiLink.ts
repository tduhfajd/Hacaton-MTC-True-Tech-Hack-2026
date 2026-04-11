import { Mark, mergeAttributes } from "@tiptap/core";

export const WikiLink = Mark.create({
  name: "wikiLink",
  inclusive: false,

  addAttributes() {
    return {
      pageId: { default: null },
      title: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: "a[data-wiki-page-id]",
        getAttrs: (el) => {
          const node = el as HTMLElement;
          return {
            pageId: node.getAttribute("data-wiki-page-id"),
            title: node.getAttribute("data-wiki-title"),
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const pageId = HTMLAttributes.pageId as string | undefined;
    return [
      "a",
      mergeAttributes(HTMLAttributes, {
        "data-wiki-page-id": pageId,
        "data-wiki-title": HTMLAttributes.title,
        href: pageId ? `/page/${pageId}` : "#",
        class: "wiki-link",
      }),
      0,
    ];
  },
});
