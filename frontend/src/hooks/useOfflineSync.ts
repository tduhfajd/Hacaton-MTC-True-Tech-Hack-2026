import { useEffect, useRef } from "react";
import { getPage, savePage } from "../api";
import {
  getSyncQueue,
  removeSyncEntry,
  saveConflictDraft,
} from "../lib/draftStore";

/**
 * Flushes the offline sync queue when the browser goes back online.
 * Entries that succeed are removed. Version conflicts keep the local
 * changes as a recoverable conflict draft instead of discarding them.
 */
export function useOfflineSync() {
  const flushing = useRef(false);

  useEffect(() => {
    async function flushQueue() {
      if (flushing.current) return;
      flushing.current = true;
      try {
        const queue = await getSyncQueue();
        for (const entry of queue) {
          try {
            await savePage(
              entry.pageId,
              entry.title,
              entry.contentJson,
              entry.expectedRevision,
              entry.author,
            );
            await removeSyncEntry(entry.pageId);
          } catch (err) {
            if (err instanceof Error && err.message === "conflict") {
              let freshRevision: number | undefined;
              try {
                const fresh = await getPage(entry.pageId);
                freshRevision = fresh.revision;
              } catch (refreshErr) {
                console.error("failed to fetch latest page after sync conflict", refreshErr);
              }
              const draft = await saveConflictDraft({
                pageId: entry.pageId,
                title: entry.title,
                contentJson: entry.contentJson,
                revision: entry.expectedRevision,
                savedAt: entry.queuedAt,
                serverRevision: freshRevision,
                conflictReason: "offline-sync",
              });
              await removeSyncEntry(entry.pageId);
              globalThis.dispatchEvent(
                new CustomEvent("wikilive-sync-conflict", {
                  detail: {
                    pageId: entry.pageId,
                    draft,
                  },
                })
              );
            }
          }
        }
      } finally {
        flushing.current = false;
      }
    }

    const onOnline = () => void flushQueue();

    globalThis.addEventListener("online", onOnline);

    if (navigator.onLine) void flushQueue();

    return () => globalThis.removeEventListener("online", onOnline);
  }, []);
}
