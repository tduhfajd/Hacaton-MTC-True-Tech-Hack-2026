import { get, set, del } from "idb-keyval";
import type { Page, PageSummary } from "../api";

/* ---- Drafts (existing) ---- */

export type PageDraft = {
  pageId: string;
  title: string;
  contentJson: string;
  revision: number;
  savedAt: number;
  kind?: "local" | "conflict";
  serverRevision?: number;
  conflictDetectedAt?: number;
  conflictReason?: string;
};

function draftKey(pageId: string) {
  return `wikilive:draft:${pageId}`;
}

export async function saveDraft(d: PageDraft): Promise<void> {
  await set(draftKey(d.pageId), d);
}

export async function saveConflictDraft(
  d: Omit<PageDraft, "kind" | "conflictDetectedAt"> & {
    serverRevision?: number;
    conflictReason?: string;
  }
): Promise<PageDraft> {
  const draft: PageDraft = {
    ...d,
    kind: "conflict",
    conflictDetectedAt: Date.now(),
  };
  await saveDraft(draft);
  return draft;
}

export async function loadDraft(pageId: string): Promise<PageDraft | undefined> {
  return get(draftKey(pageId));
}

export async function clearDraft(pageId: string): Promise<void> {
  await del(draftKey(pageId));
}

/* ---- Page cache (cache-first loading) ---- */

const PAGE_CACHE_KEY = "wikilive:page-cache:";
const PAGE_LIST_KEY = "wikilive:page-list";

export async function cachePage(page: Page): Promise<void> {
  await set(PAGE_CACHE_KEY + page.id, { ...page, _cachedAt: Date.now() });
}

export async function getCachedPage(pageId: string): Promise<(Page & { _cachedAt: number }) | undefined> {
  return get(PAGE_CACHE_KEY + pageId);
}

export async function cachePageList(pages: PageSummary[]): Promise<void> {
  await set(PAGE_LIST_KEY, { pages, _cachedAt: Date.now() });
}

export async function getCachedPageList(): Promise<{ pages: PageSummary[]; _cachedAt: number } | undefined> {
  return get(PAGE_LIST_KEY);
}

/* ---- Offline sync queue ---- */

const SYNC_QUEUE_KEY = "wikilive:sync-queue";

export type SyncEntry = {
  pageId: string;
  title: string;
  contentJson: string;
  expectedRevision: number;
  queuedAt: number;
  /** Display name of the user who made the offline edit; preserved even if identity changes before sync. */
  author?: string;
};

export async function getSyncQueue(): Promise<SyncEntry[]> {
  return (await get(SYNC_QUEUE_KEY)) ?? [];
}

export async function pushSyncQueue(entry: SyncEntry): Promise<void> {
  const queue = await getSyncQueue();
  const idx = queue.findIndex((e) => e.pageId === entry.pageId);
  if (idx >= 0) queue[idx] = entry;
  else queue.push(entry);
  await set(SYNC_QUEUE_KEY, queue);
}

export async function removeSyncEntry(pageId: string): Promise<void> {
  const queue = await getSyncQueue();
  await set(SYNC_QUEUE_KEY, queue.filter((e) => e.pageId !== pageId));
}

export async function clearSyncQueue(): Promise<void> {
  await del(SYNC_QUEUE_KEY);
}
