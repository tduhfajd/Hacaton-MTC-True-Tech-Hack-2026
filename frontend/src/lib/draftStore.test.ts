import { beforeEach, describe, expect, it, vi } from "vitest";

// jsdom has no IndexedDB, so we mock idb-keyval with an in-memory Map before
// importing the module under test. This mirrors idb-keyval's Promise-based API
// and is enough to exercise our thin wrapper in draftStore.
vi.mock("idb-keyval", () => {
  const store = new Map<string, unknown>();
  return {
    get: vi.fn(async (key: string) => store.get(key)),
    set: vi.fn(async (key: string, value: unknown) => {
      store.set(key, value);
    }),
    del: vi.fn(async (key: string) => {
      store.delete(key);
    }),
    __store: store,
  };
});

const {
  cachePage,
  clearDraft,
  clearSyncQueue,
  getCachedPage,
  getSyncQueue,
  loadDraft,
  pushSyncQueue,
  removeSyncEntry,
  saveConflictDraft,
  saveDraft,
} = await import("./draftStore");

const TEST_PAGE = {
  id: "page-1",
  title: "Rev 1 title",
  content: '{"type":"doc","content":[]}',
  revision: 1,
  createdAt: 0,
  updatedAt: 0,
};

describe("draftStore", () => {
  beforeEach(async () => {
    await clearDraft(TEST_PAGE.id);
    await clearSyncQueue();
  });

  describe("drafts", () => {
    it("round-trips a local draft through IndexedDB", async () => {
      await saveDraft({
        pageId: TEST_PAGE.id,
        title: "Edited title",
        contentJson: '{"type":"doc","content":[{"type":"paragraph"}]}',
        revision: 1,
        savedAt: 1_700_000_000_000,
      });

      const loaded = await loadDraft(TEST_PAGE.id);
      expect(loaded).toBeDefined();
      expect(loaded?.title).toBe("Edited title");
      expect(loaded?.revision).toBe(1);
      expect(loaded?.kind).toBeUndefined();
    });

    it("clearDraft removes a previously saved draft", async () => {
      await saveDraft({
        pageId: TEST_PAGE.id,
        title: "Edited",
        contentJson: "{}",
        revision: 1,
        savedAt: 0,
      });
      await clearDraft(TEST_PAGE.id);
      const loaded = await loadDraft(TEST_PAGE.id);
      expect(loaded).toBeUndefined();
    });

    it("saveConflictDraft stamps kind=conflict and conflictDetectedAt", async () => {
      const draft = await saveConflictDraft({
        pageId: TEST_PAGE.id,
        title: "Offline edit",
        contentJson: "{}",
        revision: 2,
        savedAt: 1_700_000_000_000,
        serverRevision: 3,
        conflictReason: "autosave",
      });

      expect(draft.kind).toBe("conflict");
      expect(draft.conflictDetectedAt).toBeGreaterThan(0);
      expect(draft.serverRevision).toBe(3);
      expect(draft.conflictReason).toBe("autosave");

      const loaded = await loadDraft(TEST_PAGE.id);
      expect(loaded?.kind).toBe("conflict");
    });
  });

  describe("page cache (cache-first reads)", () => {
    it("cachePage / getCachedPage round-trip includes _cachedAt timestamp", async () => {
      const before = Date.now();
      await cachePage(TEST_PAGE);
      const cached = await getCachedPage(TEST_PAGE.id);
      expect(cached).toBeDefined();
      expect(cached?.id).toBe(TEST_PAGE.id);
      expect(cached?._cachedAt).toBeGreaterThanOrEqual(before);
    });
  });

  describe("offline sync queue", () => {
    it("pushSyncQueue appends new entries and deduplicates by pageId", async () => {
      await pushSyncQueue({
        pageId: TEST_PAGE.id,
        title: "First offline edit",
        contentJson: "{}",
        expectedRevision: 1,
        queuedAt: 1,
      });
      await pushSyncQueue({
        pageId: TEST_PAGE.id,
        title: "Second offline edit (supersedes first)",
        contentJson: "{}",
        expectedRevision: 1,
        queuedAt: 2,
      });

      const queue = await getSyncQueue();
      expect(queue).toHaveLength(1);
      expect(queue[0].title).toBe("Second offline edit (supersedes first)");
      expect(queue[0].queuedAt).toBe(2);
    });

    it("removeSyncEntry drops a single entry by pageId", async () => {
      await pushSyncQueue({
        pageId: "page-a",
        title: "A",
        contentJson: "{}",
        expectedRevision: 1,
        queuedAt: 1,
      });
      await pushSyncQueue({
        pageId: "page-b",
        title: "B",
        contentJson: "{}",
        expectedRevision: 1,
        queuedAt: 2,
      });

      await removeSyncEntry("page-a");

      const queue = await getSyncQueue();
      expect(queue).toHaveLength(1);
      expect(queue[0].pageId).toBe("page-b");
    });
  });

  describe("regression: flush-on-navigate", () => {
    // Reproduction of the bug where offline edits were lost if the user
    // navigated to another page within the debounce window (see
    // PageEditor.tsx "Flush any pending local draft on unmount" comment).
    //
    // The editor-side fix is an unmount/beforeunload flush that calls
    // persistDraftRef.current() before clearing the debounce timer. Here we
    // simulate that pattern end-to-end at the storage layer: schedule a
    // debounced save, "unmount" before the timer fires, flush synchronously,
    // and confirm the draft is retrievable from IndexedDB.
    it("synchronous flush before clearing a pending timer persists the draft", async () => {
      let pending: ReturnType<typeof setTimeout> | null = null;
      const persistDraft = () =>
        saveDraft({
          pageId: TEST_PAGE.id,
          title: "Typed while offline",
          contentJson: '{"type":"doc","content":[{"type":"paragraph"}]}',
          revision: 1,
          savedAt: Date.now(),
        });

      // Simulate scheduleIdb — debounces the write.
      pending = setTimeout(() => {
        void persistDraft();
      }, 400);

      // Simulate unmount BEFORE the debounce fires (navigation path).
      // Without the flush, this clearTimeout would drop the write entirely.
      if (pending) {
        clearTimeout(pending);
        pending = null;
        await persistDraft(); // <- the fix
      }

      const loaded = await loadDraft(TEST_PAGE.id);
      expect(loaded?.title).toBe("Typed while offline");
    });

    it("without the flush, the draft is lost (characterizes the pre-fix bug)", async () => {
      let pending: ReturnType<typeof setTimeout> | null = null;
      const persistDraft = () =>
        saveDraft({
          pageId: TEST_PAGE.id,
          title: "Lost edit",
          contentJson: "{}",
          revision: 1,
          savedAt: Date.now(),
        });

      pending = setTimeout(() => {
        void persistDraft();
      }, 400);

      // Pre-fix behaviour: timer cleared, flush NOT called.
      if (pending) {
        clearTimeout(pending);
        pending = null;
      }

      // Wait longer than the debounce to confirm the scheduled write never
      // ran (clearTimeout cancels it cleanly).
      await new Promise((r) => setTimeout(r, 500));

      const loaded = await loadDraft(TEST_PAGE.id);
      expect(loaded).toBeUndefined();
    });
  });
});
