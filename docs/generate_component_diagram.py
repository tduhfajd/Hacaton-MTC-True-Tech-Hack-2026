from __future__ import annotations

import textwrap
from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib.patches import Ellipse, FancyArrowPatch, FancyBboxPatch


ROOT = Path(__file__).resolve().parent
OUT = ROOT / "UML-COMPONENT-DIAGRAM.png"


def wrap(text: str, width: int) -> str:
    return "\n".join(textwrap.wrap(text, width=width, break_long_words=False))


def add_box(ax, x, y, w, h, text, *, fc="#ffffff", ec="#374151", lw=1.0, fontsize=10, weight="normal"):
    box = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle="round,pad=0.012,rounding_size=0.02",
        linewidth=lw,
        edgecolor=ec,
        facecolor=fc,
    )
    ax.add_patch(box)
    ax.text(
        x + w / 2,
        y + h / 2,
        text,
        ha="center",
        va="center",
        fontsize=fontsize,
        fontweight=weight,
        family="DejaVu Sans",
        color="#111827",
    )
    return {"x": x, "y": y, "w": w, "h": h}


def add_group(ax, x, y, w, h, title):
    group = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle="round,pad=0.015,rounding_size=0.03",
        linewidth=1.2,
        linestyle="-",
        edgecolor="#6b7280",
        facecolor="none",
    )
    ax.add_patch(group)
    ax.text(
        x + w / 2,
        y + h - 0.02,
        title,
        ha="center",
        va="top",
        fontsize=12,
        fontweight="bold",
        family="DejaVu Sans",
        color="#111827",
    )


def add_note(ax, x, y, w, h, text):
    note = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle="round,pad=0.01,rounding_size=0.02",
        linewidth=0.9,
        edgecolor="#a16207",
        facecolor="#fef3c7",
    )
    ax.add_patch(note)
    ax.text(
        x + 0.012,
        y + h - 0.012,
        wrap(text, 34),
        ha="left",
        va="top",
        fontsize=9,
        family="DejaVu Sans",
        color="#111827",
    )


def add_db(ax, x, y, w, h, text, *, fc="#f3f4f6", ec="#6b7280", fontsize=10):
    rect = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle="round,pad=0.008,rounding_size=0.02",
        linewidth=1.0,
        edgecolor=ec,
        facecolor=fc,
    )
    ax.add_patch(rect)
    top = Ellipse((x + w / 2, y + h), w, h * 0.28, facecolor=fc, edgecolor=ec, linewidth=1.0)
    bottom = Ellipse((x + w / 2, y), w, h * 0.28, facecolor=fc, edgecolor=ec, linewidth=1.0)
    ax.add_patch(top)
    ax.add_patch(bottom)
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=fontsize, family="DejaVu Sans")
    return {"x": x, "y": y, "w": w, "h": h}


def edge_point(box, side: str):
    if side == "left":
        return (box["x"], box["y"] + box["h"] / 2)
    if side == "right":
        return (box["x"] + box["w"], box["y"] + box["h"] / 2)
    if side == "top":
        return (box["x"] + box["w"] / 2, box["y"] + box["h"])
    if side == "bottom":
        return (box["x"] + box["w"] / 2, box["y"])
    raise ValueError(side)


def arrow(ax, src, dst, *, style="solid", label=None, rad=0.0, color="#4b5563", lw=1.1):
    ls = "-" if style == "solid" else (0, (4, 4))
    patch = FancyArrowPatch(
        src,
        dst,
        arrowstyle="->",
        mutation_scale=12,
        linewidth=lw,
        linestyle=ls,
        color=color,
        connectionstyle=f"arc3,rad={rad}",
    )
    ax.add_patch(patch)
    if label:
        mx = (src[0] + dst[0]) / 2
        my = (src[1] + dst[1]) / 2
        ax.text(
            mx,
            my + 0.012,
            wrap(label, 28),
            fontsize=8.7,
            ha="center",
            va="bottom",
            family="DejaVu Sans",
            color="#374151",
            bbox=dict(boxstyle="round,pad=0.15", fc="white", ec="none", alpha=0.9),
        )


fig, ax = plt.subplots(figsize=(24, 11), dpi=180)
ax.set_xlim(0, 1)
ax.set_ylim(0, 1)
ax.axis("off")

ax.text(
    0.5,
    0.985,
    "WikiLive: актуальная диаграмма компонентов редактора и интеграций с MWS Tables",
    ha="center",
    va="top",
    fontsize=16,
    fontweight="bold",
    family="DejaVu Sans",
)

user = add_box(ax, 0.02, 0.34, 0.09, 0.07, "Пользователь", fc="#ffffff", fontsize=11)

add_group(ax, 0.14, 0.15, 0.34, 0.58, "Фронтенд / React SPA")
page_view = add_box(ax, 0.16, 0.36, 0.11, 0.09, "Экран редактора\nPageEditorView", fc="#ffffff", fontsize=10.5)
editor_core = add_box(ax, 0.31, 0.51, 0.12, 0.07, "Ядро редактора\nTipTap + ProseMirror", fc="#ffffff", fontsize=10.5)
embedded = add_box(ax, 0.45, 0.57, 0.10, 0.065, "EmbeddedTableView", fc="#ffffff", fontsize=10)
ai_panel = add_box(ax, 0.33, 0.61, 0.06, 0.055, "AI-панель", fc="#ffffff", fontsize=10)
wikilink = add_box(ax, 0.45, 0.49, 0.10, 0.055, "WikiLink extension", fc="#ffffff", fontsize=10)
slash = add_box(ax, 0.46, 0.41, 0.07, 0.055, "Slash-меню", fc="#ffffff", fontsize=10)
panels = add_box(ax, 0.29, 0.31, 0.15, 0.055, "Боковые панели\ncomments / versions / backlinks", fc="#ffffff", fontsize=10)
offline = add_box(ax, 0.31, 0.40, 0.12, 0.06, "useOfflineSync\n+ draftStore", fc="#ffffff", fontsize=10)
collab_client = add_box(ax, 0.29, 0.21, 0.14, 0.06, "Y.js + HocuspocusProvider", fc="#ffffff", fontsize=10)
api_client = add_box(ax, 0.44, 0.25, 0.10, 0.06, "api.ts REST client", fc="#ffffff", fontsize=10)

proxy = add_box(ax, 0.58, 0.43, 0.12, 0.12, "Frontend Nginx\nsame-origin proxy\n/api -> backend\n/collab -> collab", fc="#e0f2fe", fontsize=10.5, weight="bold")

add_group(ax, 0.73, 0.14, 0.23, 0.72, "Бэкенд / Spring Boot BFF")
search_controller = add_box(ax, 0.75, 0.75, 0.08, 0.055, "SearchController", fontsize=9.5)
page_controller = add_box(ax, 0.75, 0.66, 0.08, 0.055, "PageController", fontsize=9.5)
tables_controller = add_box(ax, 0.75, 0.57, 0.08, 0.055, "TablesController", fontsize=9.5)
ai_controller = add_box(ax, 0.75, 0.47, 0.08, 0.055, "AiController", fontsize=9.5)
comment_controller = add_box(ax, 0.75, 0.37, 0.09, 0.055, "CommentController", fontsize=9.5)

page_service = add_box(ax, 0.86, 0.66, 0.08, 0.055, "PageService", fc="#ecfccb", fontsize=9.5)
tables_proxy = add_box(ax, 0.86, 0.57, 0.08, 0.055, "TablesProxyService", fc="#ecfccb", fontsize=9.5)
ai_service = add_box(ax, 0.86, 0.47, 0.08, 0.055, "AiService", fc="#ecfccb", fontsize=9.5)
link_index = add_box(ax, 0.86, 0.39, 0.08, 0.055, "LinkIndexService", fc="#ecfccb", fontsize=9.5)
comment_repo = add_box(ax, 0.86, 0.31, 0.08, 0.055, "CommentRepository", fontsize=9.5)

pages_repo = add_box(ax, 0.965, 0.58, 0.03, 0.07, "WikiPage\nRepo", fontsize=8.2)
versions_repo = add_box(ax, 0.965, 0.67, 0.03, 0.07, "PageVersion\nRepo", fontsize=8.2)
links_repo = add_box(ax, 0.965, 0.39, 0.03, 0.07, "PageLink\nRepo", fontsize=8.2)

postgres = add_db(ax, 0.53, 0.33, 0.05, 0.10, "PostgreSQL", fc="#f3f4f6", fontsize=10.5)
collab_server = add_box(ax, 0.53, 0.13, 0.11, 0.06, "Hocuspocus Server\nWebSocket + CRDT", fc="#fef9c3", fontsize=10.2)
collab_store = add_db(ax, 0.66, 0.11, 0.05, 0.09, "Disk-backed\nY.js store", fc="#fef9c3", fontsize=9.3)

tables_api = add_box(ax, 0.89, 0.17, 0.09, 0.07, "MWS Tables API\nFusion", fc="#f3f4f6", fontsize=10.5)
gpt_api = add_box(ax, 0.89, 0.08, 0.09, 0.07, "MWS GPT API", fc="#f3f4f6", fontsize=10.5)

add_note(
    ax,
    0.23,
    0.67,
    0.14,
    0.09,
    "Offline-first:\nчерновики и очередь синхронизации лежат в IndexedDB, а после восстановления сети flush идут через backend.",
)
add_note(
    ax,
    0.42,
    0.72,
    0.12,
    0.07,
    "Таблица MWS хранится в документе как живой block-node, а не как локальная копия JSON.",
)
add_note(
    ax,
    0.71,
    0.09,
    0.15,
    0.10,
    "Collab live-state идёт мимо Spring Boot через WebSocket, но восстанавливается после restart за счёт disk-backed persistence.",
)
add_note(
    ax,
    0.76,
    0.21,
    0.12,
    0.09,
    "BFF прячет Bearer-token и отдает фронту только безопасные wiki-oriented endpoints.",
)

arrow(ax, edge_point(user, "right"), edge_point(page_view, "left"), label="редактирует страницу")
arrow(ax, edge_point(page_view, "right"), edge_point(editor_core, "left"))
arrow(ax, edge_point(page_view, "right"), edge_point(ai_panel, "left"), rad=0.06)
arrow(ax, edge_point(page_view, "right"), edge_point(offline, "left"))
arrow(ax, edge_point(page_view, "right"), edge_point(panels, "left"), rad=-0.05)
arrow(ax, edge_point(page_view, "bottom"), edge_point(collab_client, "left"), style="dashed", label="комната страницы")
arrow(ax, edge_point(editor_core, "right"), edge_point(embedded, "left"))
arrow(ax, edge_point(editor_core, "right"), edge_point(wikilink, "left"))
arrow(ax, edge_point(editor_core, "right"), edge_point(slash, "left"), rad=-0.05)
arrow(ax, edge_point(editor_core, "bottom"), edge_point(api_client, "top"), rad=-0.02)
arrow(ax, edge_point(offline, "right"), edge_point(api_client, "left"), label="черновик / sync queue")
arrow(ax, edge_point(api_client, "right"), edge_point(proxy, "left"), label="REST /api/*")
arrow(ax, edge_point(collab_client, "right"), edge_point(proxy, "bottom"), style="dashed", label="wss://host/collab")

for ctrl, src_side, dst_side, rad in [
    (search_controller, "right", "left", 0.08),
    (page_controller, "right", "left", 0.02),
    (tables_controller, "right", "left", -0.02),
    (ai_controller, "right", "left", -0.06),
    (comment_controller, "right", "left", -0.10),
]:
    arrow(ax, edge_point(proxy, src_side), edge_point(ctrl, dst_side), rad=rad)

arrow(ax, edge_point(page_controller, "right"), edge_point(page_service, "left"))
arrow(ax, edge_point(search_controller, "right"), edge_point(page_service, "left"), rad=0.08)
arrow(ax, edge_point(tables_controller, "right"), edge_point(tables_proxy, "left"))
arrow(ax, edge_point(ai_controller, "right"), edge_point(ai_service, "left"))
arrow(ax, edge_point(comment_controller, "right"), edge_point(comment_repo, "left"))
arrow(ax, edge_point(comment_controller, "right"), edge_point(page_service, "left"), rad=0.25, label="page ownership checks")
arrow(ax, edge_point(page_service, "bottom"), edge_point(link_index, "top"), rad=-0.18, label="reindex on create / update / restore")

arrow(ax, edge_point(page_service, "right"), edge_point(pages_repo, "left"))
arrow(ax, edge_point(page_service, "right"), edge_point(versions_repo, "left"), rad=0.10)
arrow(ax, edge_point(link_index, "right"), edge_point(links_repo, "left"))

arrow(ax, edge_point(pages_repo, "left"), edge_point(postgres, "right"), rad=0.15)
arrow(ax, edge_point(versions_repo, "left"), edge_point(postgres, "right"), rad=0.28)
arrow(ax, edge_point(links_repo, "left"), edge_point(postgres, "right"), rad=-0.08)
arrow(ax, edge_point(comment_repo, "left"), edge_point(postgres, "right"), rad=-0.18)

arrow(ax, edge_point(tables_proxy, "bottom"), edge_point(tables_api, "top"), label="HTTPS REST")
arrow(ax, edge_point(ai_service, "bottom"), edge_point(gpt_api, "top"), label="HTTPS / SSE")
arrow(ax, edge_point(proxy, "bottom"), edge_point(collab_server, "top"), style="dashed")
arrow(ax, edge_point(collab_server, "right"), edge_point(collab_store, "left"))

arrow(ax, edge_point(embedded, "right"), edge_point(tables_controller, "left"), style="dashed", label="GET /api/tables\nGET /records\nPUT /rows/{recordId}", rad=0.12)
arrow(ax, edge_point(ai_panel, "right"), edge_point(ai_controller, "left"), style="dashed", label="POST /api/ai/stream\nPOST /api/ai/from-table", rad=0.15)
arrow(ax, edge_point(panels, "right"), edge_point(comment_controller, "left"), style="dashed", label="comments", rad=0.08)
arrow(ax, edge_point(panels, "right"), edge_point(page_controller, "left"), style="dashed", label="versions / backlinks", rad=0.18)

plt.tight_layout()
fig.savefig(OUT, bbox_inches="tight", facecolor="white")
print(OUT)
