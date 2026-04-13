import { Hocuspocus } from "@hocuspocus/server";
import * as Y from "yjs";

const port = Number(process.env.PORT || 1234);
const backendUrl = process.env.BACKEND_URL || "http://backend:8080";

async function loadState(documentName) {
  try {
    const res = await fetch(`${backendUrl}/api/collab/${encodeURIComponent(documentName)}`);
    if (res.status === 204 || res.status === 404) return null;
    if (!res.ok) {
      console.error(`[collab] load ${documentName}: HTTP ${res.status}`);
      return null;
    }
    const buf = await res.arrayBuffer();
    return buf.byteLength > 0 ? new Uint8Array(buf) : null;
  } catch (err) {
    console.error(`[collab] load ${documentName} failed:`, err.message);
    return null;
  }
}

async function saveState(documentName, update) {
  try {
    const res = await fetch(`${backendUrl}/api/collab/${encodeURIComponent(documentName)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: update,
    });
    if (!res.ok) {
      console.error(`[collab] save ${documentName}: HTTP ${res.status}`);
    }
  } catch (err) {
    console.error(`[collab] save ${documentName} failed:`, err.message);
  }
}

const server = new Hocuspocus({
  port,
  name: "wikilive-collab",
  quiet: true,
  async onLoadDocument({ documentName }) {
    const ydoc = new Y.Doc();
    const state = await loadState(documentName);
    if (state) {
      Y.applyUpdate(ydoc, state);
    }
    return ydoc;
  },
  async onStoreDocument({ documentName, document }) {
    const update = Y.encodeStateAsUpdate(document);
    await saveState(documentName, Buffer.from(update));
  },
  async onRequest({ request, response }) {
    if (request.url === "/health") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "ok" }));
      return Promise.reject();
    }
  },
});

await server.listen();

console.log(`[collab] Hocuspocus listening on ${port}, backend=${backendUrl}`);
