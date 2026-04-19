import { useEffect, useMemo, useReducer, useState } from "react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
import { collabWebSocketUrl } from "../lib/collabUrl";
import type { CollabUser } from "../lib/collabIdentity";
import {
  initialCollabState,
  reduceCollabStatus,
  type CollabEvent,
  type CollabState,
} from "../lib/collabStatus";

export type CollabPeer = { clientId: number; name: string; color: string };

export function useWikiCollab(pageId: string, user: CollabUser) {
  const ydoc = useMemo(() => new Y.Doc(), [pageId]);

  const provider = useMemo(
    () =>
      // Hocuspocus defaults already do exponential backoff with jitter on
      // the embedded WebSocket: initialDelay 0ms → delay 1s → factor 2 →
      // maxDelay 30s, unlimited retries. Good enough for our resilience
      // story — see ADR-011.
      new HocuspocusProvider({
        url: collabWebSocketUrl(),
        name: `wikilive-page-${pageId}`,
        document: ydoc,
      }),
    [pageId, ydoc],
  );

  const [collabState, dispatch] = useReducer<
    (s: CollabState, e: CollabEvent) => CollabState
  >(reduceCollabStatus, initialCollabState);

  const [peers, setPeers] = useState<CollabPeer[]>([]);

  // Reset state machine when the underlying provider changes (new page).
  useEffect(() => {
    dispatch({ type: "reset" });
  }, [provider]);

  useEffect(() => {
    const onStatus = (ev: { status: string }) => {
      if (ev.status === "connected") dispatch({ type: "provider", status: "connected" });
      else if (ev.status === "disconnected")
        dispatch({ type: "provider", status: "disconnected" });
      else dispatch({ type: "provider", status: "connecting" });
    };
    provider.on("status", onStatus);
    return () => {
      provider.off("status", onStatus);
    };
  }, [provider]);

  useEffect(() => {
    const awareness = provider.awareness;
    if (!awareness) return;
    const syncPeers = () => {
      const seen = new Map<string, CollabPeer>();
      awareness.getStates().forEach((state: Record<string, unknown>, clientId: number) => {
        const u = state.user as { name?: string; color?: string } | undefined;
        if (u?.name && !seen.has(u.name)) {
          seen.set(u.name, { clientId, name: u.name, color: u.color ?? "#64748b" });
        }
      });
      setPeers(Array.from(seen.values()));
    };
    awareness.setLocalStateField("user", user);
    awareness.on("change", syncPeers);
    syncPeers();
    return () => {
      awareness.off("change", syncPeers);
    };
  }, [provider, user]);

  useEffect(() => {
    return () => {
      provider.destroy();
    };
  }, [provider]);

  return {
    ydoc,
    provider,
    status: collabState.status,
    attempts: collabState.attempts,
    lastConnectedAt: collabState.lastConnectedAt,
    collabState,
    peers,
  };
}
