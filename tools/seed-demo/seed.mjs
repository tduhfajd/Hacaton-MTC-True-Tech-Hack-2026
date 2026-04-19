#!/usr/bin/env node
/**
 * Seed-tool for the WikiLive demo stand («Белгород-Девелопмент»).
 *
 * What it does (idempotent — safe to re-run any number of times):
 *   1. Discovers the three demo datasheets by name in the target MWS space
 *      (Задачи спринта / Риски проекта / Состав команды). Missing ones are
 *      created with the correct field schema. Datasheets cannot be deleted
 *      via the Fusion v1 API, so name-based discovery is the anchor.
 *   2. Wipes every existing record in each datasheet (DELETE /records),
 *      then batch-inserts the canonical rows (batches of 10 — the Fusion
 *      batch limit) with a 200 ms pacing gap between batches.
 *   3. Persists the resolved datasheet IDs to `tools/seed-demo/.ids.json`
 *      for observability.
 *   4. Wipes every backend page and re-creates the four demo pages
 *      (landing + 3 children) with real table IDs substituted into the
 *      TipTap content.
 *
 * Requires env (loaded from repo `.env`):
 *   MWS_SPACE_ID       space ID (spc…)
 *   MWS_TABLES_TOKEN   bearer token (usk…)
 *   MWS_TABLES_BASE_URL (optional, defaults to https://tables.mws.ru/fusion/v1/datasheets)
 *   BACKEND_BASE_URL   (optional, defaults to http://localhost:3000 — frontend nginx proxies /api/* to backend)
 *
 * Usage:
 *   npm run seed:demo
 *   # or equivalently:  node tools/seed-demo/seed.mjs
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ALL_TABLES } from "./schemas.mjs";
import { ROWS_BY_KEY } from "./rows.mjs";
import { PAGES, resolvePlaceholders } from "./pages.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..", "..");

// ─── env loading ────────────────────────────────────────────────────────

function loadDotEnv(path) {
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadDotEnv(resolve(REPO_ROOT, ".env"));

const SPACE_ID = process.env.MWS_SPACE_ID;
const TOKEN = process.env.MWS_TABLES_TOKEN;
const TABLES_BASE =
  (process.env.MWS_TABLES_BASE_URL || "https://tables.mws.ru/fusion/v1/datasheets").replace(/\/datasheets$/, "");
const BACKEND_BASE = (process.env.BACKEND_BASE_URL || "http://localhost:3000").replace(/\/$/, "");

if (!SPACE_ID || !TOKEN) {
  console.error("✖ MWS_SPACE_ID and MWS_TABLES_TOKEN must be set (repo .env).");
  process.exit(1);
}

const BATCH = 10;
const SLEEP_MS = 200;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── MWS Tables API ─────────────────────────────────────────────────────

async function mwsFetch(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: {
      "Authorization": `Bearer ${TOKEN}`,
      "Accept": "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* keep raw text */ }
  if (!res.ok || (json && json.success === false)) {
    const msg = json?.message || text || res.statusText;
    throw new Error(`${method} ${url} → ${res.status}: ${msg}`);
  }
  return json;
}

async function listSpaceDatasheets() {
  const j = await mwsFetch("GET", `${TABLES_BASE}/spaces/${SPACE_ID}/nodes`);
  const nodes = j?.data?.nodes ?? [];
  return nodes.filter((n) => n.type === "Datasheet").map((n) => ({ id: n.id, name: n.name }));
}

async function createDatasheet(schema) {
  const j = await mwsFetch("POST", `${TABLES_BASE}/spaces/${SPACE_ID}/datasheets`, schema);
  return j.data.id;
}

async function listAllRecordIds(datasheetId) {
  const url = `${TABLES_BASE}/datasheets/${datasheetId}/records?fieldKey=name&pageSize=1000`;
  const j = await mwsFetch("GET", url);
  return (j?.data?.records ?? []).map((r) => r.recordId);
}

async function deleteRecords(datasheetId, recordIds) {
  if (recordIds.length === 0) return;
  // DELETE /records?recordIds=id1,id2,… — API validated: 200 on success.
  // We chunk by 50 to stay well under any reasonable URL length cap.
  for (let i = 0; i < recordIds.length; i += 50) {
    const chunk = recordIds.slice(i, i + 50);
    const url = `${TABLES_BASE}/datasheets/${datasheetId}/records?recordIds=${chunk.join(",")}`;
    await mwsFetch("DELETE", url);
    if (i + 50 < recordIds.length) await sleep(SLEEP_MS);
  }
}

async function insertRecords(datasheetId, rows) {
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    await mwsFetch("POST", `${TABLES_BASE}/datasheets/${datasheetId}/records`, {
      records: chunk.map((fields) => ({ fields })),
      fieldKey: "name",
    });
    if (i + BATCH < rows.length) await sleep(SLEEP_MS);
  }
}

// ─── Backend pages API ──────────────────────────────────────────────────

async function backendFetch(method, path, body) {
  const url = `${BACKEND_BASE}${path}`;
  const res = await fetch(url, {
    method,
    headers: { "Accept": "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status}: ${text || res.statusText}`);
  return text ? JSON.parse(text) : null;
}

async function listAllPages() {
  // PageController.list returns a flat array when `page` is not provided.
  // We ask for a large size so we get everything in one call.
  const arr = await backendFetch("GET", "/api/pages?size=500");
  return Array.isArray(arr) ? arr : arr?.content ?? [];
}

async function deleteAllPages() {
  // PageService cascades DELETE to children, so deleting parents is enough.
  // We delete root-less-first just in case children are orphaned.
  const pages = await listAllPages();
  for (const p of pages) {
    try {
      await backendFetch("DELETE", `/api/pages/${p.id}`);
    } catch (e) {
      // Cascade from a parent may have already removed this child → ignore 404s.
      if (!String(e.message).includes("404")) throw e;
    }
  }
}

async function createPage({ title, docJson, parentId }) {
  const body = { title, content: JSON.stringify(docJson), ...(parentId ? { parentId } : {}) };
  return backendFetch("POST", "/api/pages", body);
}

// ─── Orchestration ──────────────────────────────────────────────────────

async function syncDatasheets() {
  console.log("▶ Discovering existing datasheets in space…");
  const existing = await listSpaceDatasheets();
  console.log(`  found ${existing.length} datasheet(s) in space`);

  const ids = {};
  for (const { key, schema } of ALL_TABLES) {
    const hit = existing.find((d) => d.name === schema.name);
    if (hit) {
      ids[key] = hit.id;
      console.log(`  ✓ reuse «${schema.name}» → ${hit.id}`);
    } else {
      const id = await createDatasheet(schema);
      ids[key] = id;
      console.log(`  + created «${schema.name}» → ${id}`);
    }
  }

  for (const { key, schema } of ALL_TABLES) {
    const id = ids[key];
    const rows = ROWS_BY_KEY[key];
    const existingIds = await listAllRecordIds(id);
    if (existingIds.length > 0) {
      console.log(`▶ «${schema.name}»: wiping ${existingIds.length} old record(s)…`);
      await deleteRecords(id, existingIds);
    }
    console.log(`▶ «${schema.name}»: inserting ${rows.length} row(s)…`);
    await insertRecords(id, rows);
    console.log(`  ✓ «${schema.name}» done`);
  }

  const idsPath = resolve(__dirname, ".ids.json");
  writeFileSync(idsPath, JSON.stringify({ spaceId: SPACE_ID, ...ids }, null, 2) + "\n", "utf8");
  console.log(`✓ wrote ${idsPath}`);
  return ids;
}

async function syncPages(ids) {
  console.log("▶ Wiping all existing backend pages…");
  await deleteAllPages();

  console.log("▶ Creating demo pages…");
  const slugToId = {};
  for (const page of PAGES) {
    const docJson = resolvePlaceholders(page.doc, ids);
    const parentId = page.parentSlug ? slugToId[page.parentSlug] : undefined;
    const created = await createPage({ title: page.title, docJson, parentId });
    slugToId[page.slug] = created.id;
    console.log(`  + «${page.title}» → ${created.id}${parentId ? ` (parent=${parentId})` : ""}`);
  }
}

async function main() {
  const started = Date.now();
  console.log(`=== WikiLive seed-tool ===`);
  console.log(`space:   ${SPACE_ID}`);
  console.log(`tables:  ${TABLES_BASE}`);
  console.log(`backend: ${BACKEND_BASE}`);

  const ids = await syncDatasheets();
  await syncPages(ids);

  const dt = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`\n✓ seed completed in ${dt}s`);
  console.log(`  tasks: ${ids.tasks}`);
  console.log(`  risks: ${ids.risks}`);
  console.log(`  team:  ${ids.team}`);
}

main().catch((err) => {
  console.error("\n✖ seed failed:", err.message);
  process.exit(1);
});
