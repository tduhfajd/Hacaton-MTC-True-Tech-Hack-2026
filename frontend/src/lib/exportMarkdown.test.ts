import { describe, it, expect } from "vitest";
import { tipTapToMarkdown } from "./exportMarkdown";

describe("tipTapToMarkdown", () => {
  it("converts a paragraph to plain text", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Hello world" }],
        },
      ],
    };
    expect(tipTapToMarkdown(doc)).toBe("Hello world");
  });

  it("converts headings with proper markdown levels", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Title" }],
        },
      ],
    };
    expect(tipTapToMarkdown(doc)).toBe("## Title");
  });

  it("converts bold and italic marks", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "bold", marks: [{ type: "bold" }] },
            { type: "text", text: " and " },
            { type: "text", text: "italic", marks: [{ type: "italic" }] },
          ],
        },
      ],
    };
    expect(tipTapToMarkdown(doc)).toBe("**bold** and *italic*");
  });

  it("converts bullet list", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Item one" }],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Item two" }],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(tipTapToMarkdown(doc)).toBe("- Item one\n- Item two");
  });

  it("converts ordered list", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "orderedList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "First" }],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Second" }],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(tipTapToMarkdown(doc)).toBe("1. First\n2. Second");
  });

  it("converts code blocks with fences", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "codeBlock",
          content: [{ type: "text", text: "const x = 1;" }],
        },
      ],
    };
    expect(tipTapToMarkdown(doc)).toBe("```\nconst x = 1;\n```");
  });

  it("converts blockquote", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "blockquote",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Quote text" }],
            },
          ],
        },
      ],
    };
    expect(tipTapToMarkdown(doc)).toBe("> Quote text");
  });

  it("converts horizontal rule", () => {
    const doc = {
      type: "doc",
      content: [{ type: "horizontalRule" }],
    };
    expect(tipTapToMarkdown(doc)).toBe("---");
  });

  it("handles wiki links", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "See " },
            { type: "wikiLink", attrs: { title: "My Page" } },
          ],
        },
      ],
    };
    expect(tipTapToMarkdown(doc)).toBe("See [[My Page]]");
  });

  it("handles embedded table reference", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "embeddedTable",
          attrs: { tableId: "tbl_123" },
        },
      ],
    };
    expect(tipTapToMarkdown(doc)).toBe("[Таблица MWS: tbl_123]");
  });

  it("returns empty string for empty doc", () => {
    expect(tipTapToMarkdown({ type: "doc" })).toBe("");
    expect(tipTapToMarkdown({ type: "doc", content: [] })).toBe("");
  });

  it("handles multiple paragraphs separated by double newlines", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Para one" }],
        },
        {
          type: "paragraph",
          content: [{ type: "text", text: "Para two" }],
        },
      ],
    };
    expect(tipTapToMarkdown(doc)).toBe("Para one\n\nPara two");
  });
});
