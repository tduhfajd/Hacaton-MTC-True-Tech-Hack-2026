import { get, set, del } from "idb-keyval";

export type PageDraft = {
  pageId: string;
  title: string;
  contentJson: string;
  revision: number;
  savedAt: number;
};

function key(pageId: string) {
  return `wikilive:draft:${pageId}`;
}

export async function saveDraft(d: PageDraft): Promise<void> {
  await set(key(d.pageId), d);
}

export async function loadDraft(pageId: string): Promise<PageDraft | undefined> {
  return get(key(pageId));
}

export async function clearDraft(pageId: string): Promise<void> {
  await del(key(pageId));
}
