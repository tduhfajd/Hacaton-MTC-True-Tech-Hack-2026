import { useEffect, useMemo, useState } from "react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
import { collabWebSocketUrl } from "../lib/collabUrl";
import type { CollabUser } from "../lib/collabIdentity";

export type CollabPeer = { clientId: number; name: string; color: string };

export function useWikiCollab(pageId: string, user: CollabUser) {
  const ydoc = useMemo(() => new Y.Doc(), [pageId]);

  const provider = useMemo(
    () =>
      new HocuspocusProvider({
        url: collabWebSocketUrl(),
        name: `wikilive-page-${pageId}`,
        document: ydoc,
      }),
    [pageId, ydoc]
  );

  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [peers, setPeers] = useState<CollabPeer[]>([]);

  useEffect(() => {
    const onStatus = (ev: { status: string }) => {
      if (ev.status === "connected") setStatus("connected");
      else if (ev.status === "disconnected") setStatus("disconnected");
      else setStatus("connecting");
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

  return { ydoc, provider, status, peers };
}
