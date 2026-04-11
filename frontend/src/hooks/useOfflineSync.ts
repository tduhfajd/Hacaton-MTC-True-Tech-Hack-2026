import { useEffect, useRef } from "react";
import { savePage } from "../api";
import {
  getSyncQueue,
  removeSyncEntry,
  clearDraft,
} from "../lib/draftStore";

/**
 * Flushes the offline sync queue when the browser goes back online.
 * Entries that succeed are removed; entries with version conflicts
 * are dropped (server version wins) and the local draft is cleared.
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
            );
            await removeSyncEntry(entry.pageId);
            await clearDraft(entry.pageId);
          } catch (err) {
            if (err instanceof Error && err.message === "conflict") {
              await removeSyncEntry(entry.pageId);
              await clearDraft(entry.pageId);
            }
          }
        }
      } finally {
        flushing.current = false;
      }
    }

    const onOnline = () => void flushQueue();

    window.addEventListener("online", onOnline);

    if (navigator.onLine) void flushQueue();

    return () => window.removeEventListener("online", onOnline);
  }, []);
}
