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

export type CreateTableTemplate = "extract-tasks";

export type CreateTableResponseDto = {
  ok: boolean;
  tableId: string | null;
  tableName: string | null;
  template: string | null;
  error: string | null;
};

/**
 * Create a new datasheet in MWS Tables from a predefined schema template.
 * Returns the same `{ok,error}` envelope as other AI endpoints so the caller
 * can surface validation errors inline (e.g. «Имя таблицы не должно быть пустым»).
 */
export async function createTable(
  name: string,
  template: CreateTableTemplate = "extract-tasks"
): Promise<CreateTableResponseDto> {
  const r = await fetch(`${base}/api/tables`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, template }),
  });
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

/* ---- Live bindings ---- */

export type BindingFilterClauseDto = {
  field: string;
  op: string;
  value: string | number;
};

export type BindingFilterDto = {
  clauses: BindingFilterClauseDto[];
  logic: string;
};

export type BindingQueryDto = {
  tableId: string;
  aggregation: string;
  field: string | null;
  filter: BindingFilterDto | null;
};

export type BindingResultDto = {
  ok: boolean;
  value: unknown;
  displayValue: string;
  error: string | null;
  matchedRecords: number;
  fetchedAt: string;
};

export async function evaluateBindings(bindings: BindingQueryDto[]): Promise<BindingResultDto[]> {
  const r = await fetch(`${base}/api/bindings/evaluate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bindings }),
  });
  if (!r.ok) throw new Error(await r.text());
  const json = await r.json();
  return json?.results ?? [];
}

/* ---- Natural-language /ask over MWS Tables ---- */

export type AskSortClause = {
  field: string;
  direction: string;
};

export type AskGeneratedQuery = {
  filter: BindingFilterDto | null;
  sort: AskSortClause | null;
  limit: number | null;
};

export type AskRecord = {
  recordId?: string;
  fields: Record<string, unknown>;
};

export type AskTableResponseDto = {
  ok: boolean;
  tableId: string | null;
  tableName: string | null;
  generatedQuery: AskGeneratedQuery | null;
  projectedFields: string[];
  fieldTypes: Record<string, string>;
  records: AskRecord[];
  matchedRecords: number;
  error: string | null;
};

export async function askTable(
  question: string,
  tableId: string | null = null,
  limit: number | null = null
): Promise<AskTableResponseDto> {
  const r = await fetch(`${base}/api/ai/ask-table`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, tableId, limit }),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

/* ---- Extract action items (/extract-tasks) ---- */

export type ExtractedTask = {
  title: string;
  assignee: string | null;
  dueDate: string | null;
  sourceText: string | null;
};

export type ExtractFieldMapping = {
  titleField: string | null;
  assigneeField: string | null;
  dueDateField: string | null;
};

export type ExtractTasksResponseDto = {
  ok: boolean;
  tableId: string | null;
  tableName: string | null;
  fieldMapping: ExtractFieldMapping | null;
  suggestions: ExtractedTask[];
  error: string | null;
};

export async function extractTasks(
  text: string,
  tableId: string,
  hints?: { titleField?: string | null; assigneeField?: string | null; dueDateField?: string | null }
): Promise<ExtractTasksResponseDto> {
  const r = await fetch(`${base}/api/ai/extract-tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      tableId,
      titleField: hints?.titleField ?? null,
      assigneeField: hints?.assigneeField ?? null,
      dueDateField: hints?.dueDateField ?? null,
    }),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export type BatchCreateRow = {
  fields: Record<string, unknown>;
  clientRef?: string | null;
};

export type BatchCreatedRow = {
  clientRef: string | null;
  recordId: string | null;
  fields: Record<string, unknown>;
  error: string | null;
};

export type BatchCreateRecordsResponseDto = {
  ok: boolean;
  tableId: string | null;
  createdCount: number;
  created: BatchCreatedRow[];
  error: string | null;
};

export async function createTableRowsBatch(
  tableId: string,
  rows: BatchCreateRow[]
): Promise<BatchCreateRecordsResponseDto> {
  const r = await fetch(
    `${base}/api/tables/${encodeURIComponent(tableId)}/rows/batch`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ records: rows }),
    }
  );
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export type FactCheckTableRef = {
  tableId: string;
  fieldHints?: string[] | null;
};

export type FactCheckIssue = {
  claim: string;
  claimValue: string | null;
  tableId: string;
  tableName: string | null;
  field: string | null;
  tableValue: string | null;
  isMismatch: boolean;
  explanation: string | null;
};

export type FactCheckResponseDto = {
  ok: boolean;
  issues: FactCheckIssue[];
  error: string | null;
};

export async function factCheck(
  pageText: string,
  tables: FactCheckTableRef[]
): Promise<FactCheckResponseDto> {
  const r = await fetch(`${base}/api/ai/fact-check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pageText, tables }),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export type DigestTableRef = {
  tableId: string;
  fieldHints?: string[] | null;
};

export type DigestSummary = {
  overview: string[];
  needsAttention: string[];
  recommendations: string[];
};

export type DigestResponseDto = {
  ok: boolean;
  summary: DigestSummary | null;
  error: string | null;
};

export async function requestDigest(
  tables: DigestTableRef[],
  timeWindowHours?: number
): Promise<DigestResponseDto> {
  const r = await fetch(`${base}/api/ai/digest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tables, timeWindowHours: timeWindowHours ?? null }),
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

/* ---- Share links ---- */

export type ShareLink = {
  id: string;
  pageId: string;
  token: string;
  name: string | null;
  createdBy: string | null;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  active: boolean;
};

export type SharedPagePublic = {
  pageId: string;
  title: string;
  icon: string | null;
  coverType: string | null;
  coverValue: string | null;
  content: string;
  revision: number;
  updatedAt: string;
  sharedBy: string | null;
  shareName: string | null;
  sharedAt: string;
  expiresAt: string | null;
};

export async function listShareLinks(pageId: string): Promise<ShareLink[]> {
  const r = await fetch(`${base}/api/pages/${encodeURIComponent(pageId)}/shares`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function createShareLink(
  pageId: string,
  body: { name?: string; createdBy?: string; expiresAt?: string | null },
): Promise<ShareLink> {
  const r = await fetch(`${base}/api/pages/${encodeURIComponent(pageId)}/shares`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function revokeShareLink(pageId: string, token: string): Promise<void> {
  const r = await fetch(
    `${base}/api/pages/${encodeURIComponent(pageId)}/shares/${encodeURIComponent(token)}`,
    { method: "DELETE" },
  );
  if (!r.ok) throw new Error(await r.text());
}

/**
 * Anonymous resolver for the public viewer.
 *
 * - 404 → token never existed or page was deleted
 * - 410 → link exists but is revoked or expired (Gone)
 */
export type SharedResolveResult =
  | { ok: true; page: SharedPagePublic }
  | { ok: false; status: 404 | 410; message: string };

export async function resolveShareToken(token: string): Promise<SharedResolveResult> {
  const r = await fetch(`${base}/api/share/${encodeURIComponent(token)}`);
  if (r.ok) return { ok: true, page: (await r.json()) as SharedPagePublic };
  if (r.status === 404 || r.status === 410) {
    const message = await r.text().catch(() => "");
    return { ok: false, status: r.status, message };
  }
  throw new Error(await r.text());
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
