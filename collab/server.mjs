import { Hocuspocus } from "@hocuspocus/server";
import * as Y from "yjs";

const port = Number(process.env.PORT || 1234);
const backendUrl = process.env.BACKEND_URL || "http://backend:8080";
const verbose = process.env.COLLAB_VERBOSE !== "false";

function log(event, fields = {}) {
  const line = {
    t: new Date().toISOString(),
    evt: event,
    ...fields,
  };
  console.log(JSON.stringify(line));
}

async function loadState(documentName) {
  try {
    const res = await fetch(`${backendUrl}/api/collab/${encodeURIComponent(documentName)}`);
    if (res.status === 204 || res.status === 404) return null;
    if (!res.ok) {
      log("load_error", { doc: documentName, status: res.status });
      return null;
    }
    const buf = await res.arrayBuffer();
    return buf.byteLength > 0 ? new Uint8Array(buf) : null;
  } catch (err) {
    log("load_error", { doc: documentName, err: err.message });
    return null;
  }
}

// Store-health counters surfaced via /health so the UI can warn users when CRDT
// snapshots stop persisting (backend unreachable, migration broken, disk full, …).
const storeHealth = {
  totalOk: 0,
  totalFailed: 0,
  consecutiveFailures: 0,
  lastOkAt: null,
  lastFailureAt: null,
  lastFailureReason: null,
};

function recordStoreOk() {
  storeHealth.totalOk += 1;
  storeHealth.consecutiveFailures = 0;
  storeHealth.lastOkAt = new Date().toISOString();
}

function recordStoreFailure(reason) {
  storeHealth.totalFailed += 1;
  storeHealth.consecutiveFailures += 1;
  storeHealth.lastFailureAt = new Date().toISOString();
  storeHealth.lastFailureReason = reason;
}

async function saveState(documentName, update) {
  try {
    const res = await fetch(`${backendUrl}/api/collab/${encodeURIComponent(documentName)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: update,
    });
    if (!res.ok) {
      log("save_error", { doc: documentName, status: res.status });
      recordStoreFailure(`http_${res.status}`);
      return false;
    }
    recordStoreOk();
    return true;
  } catch (err) {
    log("save_error", { doc: documentName, err: err.message });
    recordStoreFailure(err.message || "network");
    return false;
  }
}

// Simple in-memory connection counter — useful during crash / reconnect demos.
let activeConnections = 0;

const server = new Hocuspocus({
  port,
  name: "wikilive-collab",
  quiet: true,
  async onLoadDocument({ documentName }) {
    const ydoc = new Y.Doc();
    const state = await loadState(documentName);
    const bytes = state ? state.byteLength : 0;
    if (state) {
      Y.applyUpdate(ydoc, state);
    }
    if (verbose) log("load_document", { doc: documentName, bytes });
    return ydoc;
  },
  async onStoreDocument({ documentName, document }) {
    const update = Y.encodeStateAsUpdate(document);
    const ok = await saveState(documentName, Buffer.from(update));
    if (verbose) log("store_document", { doc: documentName, bytes: update.byteLength, ok });
  },
  async onConnect({ documentName, requestHeaders }) {
    activeConnections += 1;
    if (verbose) {
      log("connect", {
        doc: documentName,
        active: activeConnections,
        ua: requestHeaders?.["user-agent"]?.slice(0, 80),
      });
    }
  },
  async onDisconnect({ documentName }) {
    activeConnections = Math.max(0, activeConnections - 1);
    if (verbose) log("disconnect", { doc: documentName, active: activeConnections });
  },
  async onRequest({ request, response }) {
    if (request.url === "/health") {
      // Degrade status to "degraded" after a few consecutive persist failures so
      // the UI can surface a banner without guessing. 3 strikes keeps transient
      // hiccups (backend restart, GC pause) from flapping the indicator.
      const degraded = storeHealth.consecutiveFailures >= 3;
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          status: degraded ? "degraded" : "ok",
          active: activeConnections,
          backend: backendUrl,
          store: {
            ok: storeHealth.totalOk,
            failed: storeHealth.totalFailed,
            consecutiveFailures: storeHealth.consecutiveFailures,
            lastOkAt: storeHealth.lastOkAt,
            lastFailureAt: storeHealth.lastFailureAt,
            lastFailureReason: storeHealth.lastFailureReason,
          },
        }),
      );
      return Promise.reject();
    }
  },
});

await server.listen();

log("listening", { port, backend: backendUrl });

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => {
    log("shutdown", { signal: sig, active: activeConnections });
    try {
      await server.destroy();
    } finally {
      process.exit(0);
    }
  });
}
