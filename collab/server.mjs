import { Hocuspocus } from "@hocuspocus/server";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import * as Y from "yjs";

const port = Number(process.env.PORT || 1234);
const storeDir = process.env.COLLAB_STORE_DIR || "/data/collab";

await mkdir(storeDir, { recursive: true });

function documentPath(documentName) {
  return join(storeDir, `${encodeURIComponent(documentName)}.bin`);
}

const server = new Hocuspocus({
  port,
  name: "wikilive-collab",
  quiet: true,
  async onLoadDocument({ documentName }) {
    const ydoc = new Y.Doc();
    try {
      const update = await readFile(documentPath(documentName));
      Y.applyUpdate(ydoc, new Uint8Array(update));
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code !== "ENOENT") {
        console.error(`[collab] failed to load ${documentName}:`, error);
      }
    }
    return ydoc;
  },
  async onStoreDocument({ documentName, document }) {
    const target = documentPath(documentName);
    const tmp = `${target}.tmp`;
    const update = Buffer.from(Y.encodeStateAsUpdate(document));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(tmp, update);
    await rename(tmp, target);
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

console.log(`[collab] Hocuspocus listening on ${port}, store=${storeDir}`);
