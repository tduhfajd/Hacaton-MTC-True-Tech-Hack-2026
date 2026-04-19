export type PageSummary = {
  id: string;
  title: string;
  icon?: string | null;
  favorite?: boolean;
  revision: number;
  updatedAt: string;
  parentId?: string | null;
  sortIndex?: number | null;
};

export type Page = PageSummary & {
  content: string;
  coverType?: string | null;
  coverValue?: string | null;
  createdAt: string;
};

const base = "";

export async function listPages(): Promise<PageSummary[]> {
  const r = await fetch(`${base}/api/pages`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export type PagedResult = {
  content: PageSummary[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
  last: boolean;
};

export async function listPagesPaged(page: number, size = 30): Promise<PagedResult> {
  const r = await fetch(`${base}/api/pages?page=${page}&size=${size}`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function listPagesTree(): Promise<PageSummary[]> {
  const r = await fetch(`${base}/api/pages/tree`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function getPage(id: string): Promise<Page> {
  const r = await fetch(`${base}/api/pages/${id}`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function createPage(title?: string, parentId?: string): Promise<Page> {
  const r = await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: title ?? "Новая страница", parentId: parentId ?? null }),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function movePage(
  id: string,
  parentId: string | null,
  afterSiblingId: string | null
): Promise<Page> {
  const r = await fetch(`${base}/api/pages/${id}/move`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ parentId, afterSiblingId }),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export type TableSummary = {
  id: string;
  name: string;
  defaultViewId?: string | null;
};

export type MwsRecordsResponse = {
  data?: {
    records?: Array<{ recordId?: string; fields: Record<string, unknown> }>;
  };
};

export async function listTables(): Promise<TableSummary[]> {
  const r = await fetch(`${base}/api/tables`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function getTableRecords(tableId: string, viewId?: string): Promise<MwsRecordsResponse> {
  const sp = new URLSearchParams();
  sp.set("pageSize", "100");
  if (viewId) sp.set("viewId", viewId);
  const q = sp.toString();
  const r = await fetch(`${base}/api/tables/${encodeURIComponent(tableId)}/records?${q}`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export type TableField = { id: string; name: string; type: string };
export type TableView = { id: string; name: string; type: string };

export async function getTableFields(tableId: string): Promise<TableField[]> {
  const r = await fetch(`${base}/api/tables/${encodeURIComponent(tableId)}/fields`);
  if (!r.ok) throw new Error(await r.text());
  const json = await r.json();
  return json?.data?.fields ?? [];
}

export async function getTableViews(tableId: string): Promise<TableView[]> {
  const r = await fetch(`${base}/api/tables/${encodeURIComponent(tableId)}/views`);
  if (!r.ok) throw new Error(await r.text());
  const json = await r.json();
  return json?.data?.views ?? [];
}

export async function updateTableRow(
  tableId: string,
  recordId: string,
  fields: Record<string, unknown>
): Promise<unknown> {
  const r = await fetch(`${base}/api/tables/${encodeURIComponent(tableId)}/rows/${encodeURIComponent(recordId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function getBacklinks(pageId: string): Promise<PageSummary[]> {
  const r = await fetch(`${base}/api/pages/${encodeURIComponent(pageId)}/backlinks`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function savePage(
  id: string,
  title: string,
  contentJson: string,
  expectedRevision: number,
  author?: string
): Promise<Page> {
  const r = await fetch(`${base}/api/pages/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, content: contentJson, expectedRevision, author }),
  });
  if (r.status === 409) throw new Error("conflict");
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

/* ---- Versions ---- */

export type VersionSummary = {
  id: string;
  revision: number;
  title: string;
  author?: string | null;
  createdAt: string;
};

export type VersionDetail = VersionSummary & {
  pageId: string;
  content: string;
};

export async function listVersions(pageId: string): Promise<VersionSummary[]> {
  const r = await fetch(`${base}/api/pages/${encodeURIComponent(pageId)}/versions`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function getVersion(pageId: string, revision: number): Promise<VersionDetail> {
  const r = await fetch(`${base}/api/pages/${encodeURIComponent(pageId)}/versions/${revision}`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function restoreVersion(pageId: string, revision: number): Promise<Page> {
  const r = await fetch(`${base}/api/pages/${encodeURIComponent(pageId)}/versions/${revision}/restore`, {
    method: "POST",
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

/* ---- Graph ---- */

export type GraphNode = { id: string; title: string; linkCount: number };
export type GraphEdge = { from: string; to: string };
export type GraphData = { nodes: GraphNode[]; edges: GraphEdge[] };

export async function deletePage(id: string): Promise<void> {
  const r = await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
  if (!r.ok) throw new Error(await r.text());
}

export async function patchPageMeta(
  id: string,
  meta: { title?: string; icon?: string; coverType?: string; coverValue?: string; favorite?: boolean }
): Promise<Page> {
  const r = await fetch(`${base}/api/pages/${id}/meta`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(meta),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

/* ---- Comments ---- */

export type CommentData = {
  id: string;
  pageId: string;
  content: string;
  rangeFrom: number | null;
  rangeTo: number | null;
  resolved: boolean;
  author: string | null;
  createdAt: string;
  updatedAt: string;
};

export async function listComments(pageId: string): Promise<CommentData[]> {
  const r = await fetch(`${base}/api/pages/${encodeURIComponent(pageId)}/comments`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function createComment(
  pageId: string,
  content: string,
  rangeFrom?: number,
  rangeTo?: number,
  author?: string
): Promise<CommentData> {
  const r = await fetch(`${base}/api/pages/${encodeURIComponent(pageId)}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, rangeFrom, rangeTo, author }),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function toggleResolveComment(pageId: string, commentId: string): Promise<CommentData> {
  const r = await fetch(
    `${base}/api/pages/${encodeURIComponent(pageId)}/comments/${commentId}/resolve`,
    { method: "PATCH" }
  );
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function deleteComment(pageId: string, commentId: string): Promise<void> {
  const r = await fetch(
    `${base}/api/pages/${encodeURIComponent(pageId)}/comments/${commentId}`,
    { method: "DELETE" }
  );
  if (!r.ok) throw new Error(await r.text());
}

/* ---- Search ---- */

export async function searchPages(q: string): Promise<PageSummary[]> {
  const r = await fetch(`${base}/api/search?q=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function getGraph(): Promise<GraphData> {
  const r = await fetch(`${base}/api/graph`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

/* ---- AI ---- */

export type AiAction = "complete" | "summarize" | "rewrite" | "translate" | "from-table" | "explain" | "humanize";

export async function aiStatus(): Promise<{ enabled: boolean }> {
  const r = await fetch(`${base}/api/ai/status`);
  if (!r.ok) return { enabled: false };
  return r.json();
}

export async function aiCall(
  action: AiAction,
  text: string,
  lang?: string
): Promise<string> {
  const r = await fetch(`${base}/api/ai/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, action, lang }),
  });
  if (!r.ok) throw new Error(await r.text());
  const data = (await r.json()) as { result: string };
  return data.result;
}

export async function aiStream(
  action: AiAction,
  text: string,
  onChunk: (chunk: string) => void,
  onDone: () => void,
  lang?: string,
  context?: string,
  followUp?: string
): Promise<void> {
  const r = await fetch(`${base}/api/ai/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, action, lang, context, followUp }),
  });
  if (!r.ok) {
    const full = await r.text();
    throw new Error(full);
  }
  const reader = r.body?.getReader();
  if (!reader) throw new Error("No stream");
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (line.startsWith("data:")) {
        const raw = line.slice(5);
        const data = raw.startsWith(" ") ? raw.slice(1) : raw;
        if (data === "[DONE]") { onDone(); return; }
        try {
          const parsed = JSON.parse(data);
          onChunk(typeof parsed === "object" && parsed !== null ? parsed.text : String(parsed));
        } catch {
          onChunk(data);
        }
      }
      if (line.startsWith("event:done")) { onDone(); return; }
    }
  }
  onDone();
}
