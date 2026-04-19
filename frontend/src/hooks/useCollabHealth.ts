import { useEffect, useRef, useState } from "react";

export type CollabStoreHealth = {
  ok: number;
  failed: number;
  consecutiveFailures: number;
  lastOkAt: string | null;
  lastFailureAt: string | null;
  lastFailureReason: string | null;
};

export type CollabHealth = {
  status: "ok" | "degraded" | "unreachable" | "unknown";
  active: number;
  store: CollabStoreHealth | null;
  fetchedAt: number | null;
};

const INITIAL: CollabHealth = {
  status: "unknown",
  active: 0,
  store: null,
  fetchedAt: null,
};

/**
 * Polls the Hocuspocus `/collab/health` endpoint (proxied through Nginx) so the
 * UI can surface problems *beyond* raw connection state — most importantly,
 * "connected, but CRDT snapshots are no longer persisting to Postgres".
 *
 * We only poll when `enabled` so a page with no editor open does not burn
 * requests, and we silently mark status as "unreachable" on network errors so
 * the indicator degrades gracefully.
 */
export function useCollabHealth(enabled: boolean, intervalMs = 15000): CollabHealth {
  const [health, setHealth] = useState<CollabHealth>(INITIAL);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!enabled) {
      setHealth(INITIAL);
      return;
    }
    let cancelled = false;
    const tick = async () => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      try {
        const res = await fetch("/collab/health", { signal: ac.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as {
          status?: string;
          active?: number;
          store?: CollabStoreHealth;
        };
        if (cancelled) return;
        setHealth({
          status:
            body.status === "degraded"
              ? "degraded"
              : body.status === "ok"
                ? "ok"
                : "unknown",
          active: body.active ?? 0,
          store: body.store ?? null,
          fetchedAt: Date.now(),
        });
      } catch (err) {
        if (cancelled || (err as { name?: string })?.name === "AbortError") return;
        setHealth((prev) => ({
          ...prev,
          status: "unreachable",
          fetchedAt: Date.now(),
        }));
      }
    };
    void tick();
    const id = window.setInterval(tick, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      abortRef.current?.abort();
    };
  }, [enabled, intervalMs]);

  return health;
}
