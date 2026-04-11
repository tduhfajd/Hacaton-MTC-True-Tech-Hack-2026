import { Node, mergeAttributes } from "@tiptap/core";

export interface CalloutBlockOptions {
  types: string[];
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    calloutBlock: {
      setCallout: (attrs?: { type?: string }) => ReturnType;
      toggleCallout: (attrs?: { type?: string }) => ReturnType;
    };
  }
}

export const CalloutBlock = Node.create<CalloutBlockOptions>({
  name: "calloutBlock",
  group: "block",
  content: "block+",
  defining: true,

  addOptions() {
    return { types: ["info", "warning", "success", "error"] };
  },

  addAttributes() {
    return {
      type: {
        default: "info",
        parseHTML: (el) => el.getAttribute("data-callout") || "info",
        renderHTML: (attrs) => ({ "data-callout": attrs.type }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const t = HTMLAttributes["data-callout"] || "info";
    const emoji = t === "warning" ? "⚠️" : t === "success" ? "✅" : t === "error" ? "❌" : "💡";
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "callout",
        style: `border-left:4px solid ${colorFor(t)};background:${bgFor(t)};padding:12px 16px;border-radius:8px;margin:8px 0;`,
      }),
      ["span", { contenteditable: "false", style: "margin-right:8px;font-size:16px" }, emoji],
      ["div", { style: "display:inline" }, 0],
    ];
  },

  addCommands() {
    return {
      setCallout:
        (attrs) =>
        ({ commands }) =>
          commands.wrapIn(this.name, attrs),
      toggleCallout:
        (attrs) =>
        ({ commands }) =>
          commands.toggleWrap(this.name, attrs),
    };
  },
});

function colorFor(t: string): string {
  switch (t) {
    case "warning": return "#e2a308";
    case "success": return "#22c55e";
    case "error": return "#ef4444";
    default: return "#3b82f6";
  }
}

function bgFor(t: string): string {
  switch (t) {
    case "warning": return "rgba(226,163,8,0.08)";
    case "success": return "rgba(34,197,94,0.08)";
    case "error": return "rgba(239,68,68,0.08)";
    default: return "rgba(59,130,246,0.08)";
  }
}
