<div align="center">

<h1>WikiLive</h1>

<p><strong>Collaborative knowledge workspace with live MWS Tables, AI assistance and offline-first editing</strong></p>

<p>
  <a href="https://true-tech.ru/"><img alt="MTS True Tech Hack 2026" src="https://img.shields.io/badge/MTS%20True%20Tech%20Hack-2026-ff0032?style=for-the-badge"></a>
  <a href="https://openjdk.org/projects/jdk/21/"><img alt="Java 21" src="https://img.shields.io/badge/Java-21-007396?style=for-the-badge&amp;logo=openjdk&amp;logoColor=white"></a>
  <a href="https://spring.io/projects/spring-boot"><img alt="Spring Boot 3.3" src="https://img.shields.io/badge/Spring%20Boot-3.3-6DB33F?style=for-the-badge&amp;logo=springboot&amp;logoColor=white"></a>
  <a href="https://react.dev/"><img alt="React 18" src="https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&amp;logo=react&amp;logoColor=111111"></a>
  <a href="https://www.typescriptlang.org/"><img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&amp;logo=typescript&amp;logoColor=white"></a>
  <a href="https://docs.docker.com/compose/"><img alt="Docker Compose" src="https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&amp;logo=docker&amp;logoColor=white"></a>
</p>

<p>
  <strong>WikiLive</strong> turns company knowledge into a living workspace: wiki pages, embedded MWS Tables, real-time collaboration, AI text tools, backlinks, comments, version history and resilient local drafts in one editor.
</p>

<p>
  <a href="https://mwstables.vadimevgrafov.ru">Live demo</a> ·
  <a href="./docs/FEATURES.md">Features</a> ·
  <a href="./docs/API.md">API</a> ·
  <a href="./docs/architecture.md">Architecture</a> ·
  <a href="./docs/DEPLOYMENT.md">Deployment</a>
</p>

</div>

---

## Highlights

| Area | What WikiLive does |
|---|---|
| Knowledge base | Wiki pages, `[[page links]]`, backlinks, page tree, favorites, breadcrumbs and graph view |
| Live tables | Embedded MWS Tables with sorting, filtering, inline editing, views and table metadata |
| Real-time editing | TipTap + Y.js + Hocuspocus with shared cursors and CRDT state persisted in PostgreSQL |
| Offline-first UX | IndexedDB cache, local drafts, sync queue and conflict recovery after reconnect |
| AI assistance | MWS GPT powered summarize, rewrite, translate, explain, continue, humanize and table-report actions |
| Review tools | Comments, version history, visual word diff, public read-only share links and export to Markdown/PDF |
| Demo resilience | Health checks, graceful AI/table degradation, seed script and manual smoke checklists |

## Product Snapshot

WikiLive was built for **MTS True Tech Hack 2026** as a wiki editor for **MWS Tables**. The project focuses on a common enterprise pain: information lives in documents, tables, chats and scattered tools, while teams need one reliable place to read, edit, connect and analyze it.

The core idea is simple:

- pages behave like a modern knowledge base;
- tables stay live and editable inside the text;
- several users can work on the same page at once;
- AI helps transform content without becoming a separate chatbot;
- drafts and CRDT state survive refreshes, disconnects and container restarts.

## Demo

| Resource | Link |
|---|---|
| Public deployment | [mwstables.vadimevgrafov.ru](https://mwstables.vadimevgrafov.ru) |
| Smoke checklist | [docs/SMOKE-CHECKLIST.md](./docs/SMOKE-CHECKLIST.md) |
| Demo script | [docs/DEMO-SCRIPT.md](./docs/DEMO-SCRIPT.md) |
| Manual test suite | [docs/MANUAL-TEST-SUITE.md](./docs/MANUAL-TEST-SUITE.md) |
| Final presentation | [docs/FINAL-PRESENTATION.pptx](./docs/FINAL-PRESENTATION.pptx) |

## Quick Start

WikiLive is fully containerized. You only need Git and Docker.

```bash
git clone https://github.com/tduhfajd/Hacaton-MTC-True-Tech-Hack-2026.git
cd Hacaton-MTC-True-Tech-Hack-2026

cp .env.example .env

# Optional for live integrations:
# MWS_TABLES_TOKEN=usk...
# MWS_SPACE_ID=spc...
# MWS_GPT_API_KEY=...

docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000).

### Local Services

| Service | Port | Stack | Purpose |
|---|---:|---|---|
| `frontend` | 3000 | React 18, TypeScript, Vite, TipTap, Nginx | SPA, editor and same-origin proxy |
| `backend` | 8080 | Spring Boot 3.3, Java 21, JPA | REST API, persistence, BFF for MWS Tables/GPT |
| `collab` | 1234 | Node.js, Hocuspocus, Y.js | WebSocket collaboration and CRDT sync |
| `db` | 5432 | PostgreSQL 16 | Pages, versions, links, comments and CRDT snapshots |

Stop the stack:

```bash
docker compose down
```

Remove local data as well:

```bash
docker compose down -v
```

## Architecture

```mermaid
flowchart LR
  Browser["React SPA<br/>TipTap editor"] -->|REST /api| Backend["Spring Boot API<br/>BFF proxy"]
  Browser <-->|WebSocket /collab| Collab["Hocuspocus<br/>Y.js CRDT"]
  Collab -->|load/store CRDT state| Backend
  Backend --> Postgres[("PostgreSQL<br/>pages, links, versions,<br/>comments, collab_states")]
  Backend -->|Bearer token stays server-side| Tables["MWS Tables API"]
  Backend -->|SSE streaming| GPT["MWS GPT API"]
```

Key decisions:

- **BFF pattern for MWS APIs:** browser never receives MWS tokens.
- **PostgreSQL as single source of truth:** documents, backlinks, comments, versions and Y.js snapshots live in one database.
- **CRDT collaboration:** concurrent edits merge through Y.js without manual conflict resolution.
- **Offline-first client:** IndexedDB preserves drafts and queues updates when the network drops.
- **AI as an editor tool:** AI operations return ready-to-insert text instead of chat-style answers.

More detail: [docs/architecture.md](./docs/architecture.md)

## Feature Matrix

### Core wiki

- Page tree with favorites, recent pages, breadcrumbs and drag-and-drop hierarchy.
- Wiki links through `[[...]]`, backlink indexing and graph visualization.
- Slash menu with 20+ commands: headings, lists, callouts, code, page links, tables and AI actions.
- Keyboard-first workflow: save, command palette, link insertion, formatting and help overlay.

### MWS Tables

- Insert live MWS Tables into pages through a two-step table and view picker.
- Sort, filter and inline-edit table records from inside the wiki page.
- Render data as grid, cards, kanban, columns, timeline-like line view or ring view.
- Use BFF endpoints for list, records, fields, views, row updates and batch operations.

### Collaboration and resilience

- Real-time multi-user editing with colored cursors and awareness state.
- CRDT snapshots persisted in PostgreSQL through the backend.
- Local cache and draft recovery powered by IndexedDB.
- Optimistic locking, safe retries and explicit conflict restore path.

### AI tools

- Continue, summarize, rewrite, translate, explain, humanize and generate table reports.
- SSE streaming with insert/cancel/refine controls.
- AI status endpoint disables AI UI gracefully when no `MWS_GPT_API_KEY` is configured.
- Fact-check, ask-table, digest and task extraction flows for table-aware workflows.

Full implementation notes: [docs/FEATURES.md](./docs/FEATURES.md)

## API Overview

```text
GET    /api/pages
POST   /api/pages
GET    /api/pages/{id}
PUT    /api/pages/{id}
DELETE /api/pages/{id}

GET    /api/pages/{id}/versions
POST   /api/pages/{id}/versions/{rev}/restore
GET    /api/pages/{id}/backlinks
GET    /api/graph

GET    /api/tables
GET    /api/tables/{id}/records
GET    /api/tables/{id}/fields
GET    /api/tables/{id}/views
PUT    /api/tables/{id}/rows/{rowId}

GET    /api/ai/status
POST   /api/ai/stream
POST   /api/ai/summarize
POST   /api/ai/rewrite

GET    /api/collab/{docName}
PUT    /api/collab/{docName}
DELETE /api/collab/{docName}
```

Complete reference: [docs/API.md](./docs/API.md)

## Repository Structure

```text
.
├── backend/                 Spring Boot API, MWS BFF, persistence, tests
├── frontend/                React SPA, TipTap editor, offline sync, UI
├── collab/                  Hocuspocus WebSocket server
├── docs/                    Architecture, API, QA, deployment and demo docs
├── tools/seed-demo/         Idempotent demo data seeding scripts
├── docker-compose.yml       Local all-in-one stack
├── docker-compose.server.yml Server deployment behind reverse proxy
└── .env.example             Environment template
```

## Configuration

Create `.env` from the template:

```bash
cp .env.example .env
```

Important variables:

| Variable | Required | Purpose |
|---|---|---|
| `MOCK_TABLES` | No | Use demo table data instead of live MWS Tables |
| `MWS_TABLES_TOKEN` | For live tables | Server-side token for MWS Tables API |
| `MWS_SPACE_ID` | For live discovery | MWS space used to discover tables |
| `MWS_TABLE_CATALOG` | Optional | Manual table catalog fallback |
| `MWS_GPT_API_KEY` | For AI | Enables MWS GPT features |
| `MWS_GPT_BASE_URL` | No | Defaults to `https://api.gpt.mws.ru` |

## Testing

Frontend tests:

```bash
cd frontend
npm ci
npm test
```

Backend tests through Docker:

```bash
docker run --rm -v "$(pwd)/backend":/app -w /app maven:3.9-eclipse-temurin-21 mvn test
```

Manual checks:

- [Smoke checklist](./docs/SMOKE-CHECKLIST.md)
- [Manual test suite](./docs/MANUAL-TEST-SUITE.md)
- [QA notes](./docs/QA.md)

## Team

| Role | Name | Handle | Focus |
|---|---|---|---|
| Captain | Вадим Евграфов | `@noble_ray_191` | Architecture, Docker, MWS GPT, coordination |
| Member | Макс Бобров | `@cyber_comet_789` | Frontend, TipTap editor, slash menu, graph, comments |
| Member | Андрей Шемякин | `@mighty_falcon_463` | Backend, MWS Tables integration, BFF, versioning |
| Member | Дмитрий Балабанов | `@barkopen` | Collaboration, Y.js, UI components, templates |

Contact: [vadim@evgrafov.biz](mailto:vadim@evgrafov.biz) · [Telegram @vadim_evgrafov](https://t.me/vadim_evgrafov)

## Documentation

| Document | Description |
|---|---|
| [docs/FEATURES.md](./docs/FEATURES.md) | Full feature registry and implementation details |
| [docs/architecture.md](./docs/architecture.md) | System architecture, data flows and ADRs |
| [docs/API.md](./docs/API.md) | REST API reference |
| [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) | Local and server deployment guide |
| [docs/USE-CASE-INVENTORY.md](./docs/USE-CASE-INVENTORY.md) | User scenarios and acceptance-oriented flows |
| [docs/MANUAL-TEST-SUITE.md](./docs/MANUAL-TEST-SUITE.md) | Full manual QA checklist |
| [docs/CONTRIBUTING.md](./docs/CONTRIBUTING.md) | Development workflow notes |

---

<div align="center">

<p>Built by the Belgorod campus team of School 21 for MTS True Tech Hack 2026.</p>

</div>
