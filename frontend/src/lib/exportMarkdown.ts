type TipTapNode = {
  type: string;
  content?: TipTapNode[];
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type: string }>;
};

export function tipTapToMarkdown(doc: TipTapNode): string {
  if (!doc.content) return "";
  return doc.content.map((n) => nodeToMd(n)).join("\n\n");
}

function nodeToMd(node: TipTapNode): string {
  switch (node.type) {
    case "heading": {
      const level = (node.attrs?.level as number) || 1;
      return "#".repeat(level) + " " + inlineContent(node);
    }
    case "paragraph":
      return inlineContent(node);
    case "bulletList":
      return (node.content ?? []).map((li) => "- " + listItemContent(li)).join("\n");
    case "orderedList":
      return (node.content ?? []).map((li, i) => `${i + 1}. ` + listItemContent(li)).join("\n");
    case "blockquote":
      return (node.content ?? []).map((n) => "> " + nodeToMd(n)).join("\n");
    case "codeBlock":
      return "```\n" + inlineContent(node) + "\n```";
    case "horizontalRule":
      return "---";
    case "embeddedTable":
      return `[Таблица MWS: ${node.attrs?.tableId ?? "?"}]`;
    default:
      return inlineContent(node);
  }
}

function listItemContent(li: TipTapNode): string {
  return (li.content ?? []).map((n) => inlineContent(n)).join(" ");
}

function inlineContent(node: TipTapNode): string {
  if (!node.content) return node.text ?? "";
  return node.content.map((n) => {
    let text = n.text ?? "";
    if (n.marks) {
      for (const m of n.marks) {
        if (m.type === "bold") text = `**${text}**`;
        if (m.type === "italic") text = `*${text}*`;
        if (m.type === "code") text = "`" + text + "`";
        if (m.type === "strike") text = `~~${text}~~`;
      }
    }
    if (n.type === "wikiLink") text = `[[${n.attrs?.title ?? ""}]]`;
    return text;
  }).join("");
}

export function downloadMarkdown(title: string, md: string) {
  const blob = new Blob([`# ${title}\n\n${md}`], { type: "text/markdown" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${title.replace(/[^a-zа-яё0-9]/gi, "_")}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function copyMarkdown(title: string, md: string) {
  navigator.clipboard.writeText(`# ${title}\n\n${md}`);
}

export function exportPdf(title: string) {
  const editorEl = document.querySelector(".ProseMirror");
  if (!editorEl) return;

  const printWin = window.open("", "_blank");
  if (!printWin) return;

  const styles = Array.from(document.styleSheets)
    .map((sheet) => {
      try { return Array.from(sheet.cssRules).map((r) => r.cssText).join("\n"); } catch { return ""; }
    })
    .join("\n");

  printWin.document.write(`<!DOCTYPE html><html><head>
    <title>${title}</title>
    <style>
      ${styles}
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 40px; max-width: 800px; margin: 0 auto; color: #1a1a2e; }
      h1 { margin-top: 0; }
      @media print {
        body { padding: 20px; }
        .embedded-table-block { break-inside: avoid; }
      }
    </style>
  </head><body>
    <h1>${title}</h1>
    ${editorEl.innerHTML}
  </body></html>`);
  printWin.document.close();
  setTimeout(() => {
    printWin.print();
  }, 300);
}
