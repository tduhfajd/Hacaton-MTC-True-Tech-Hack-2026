from __future__ import annotations

from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib.patches import Ellipse, FancyArrowPatch, FancyBboxPatch


ROOT = Path(__file__).resolve().parent
OUT = ROOT / "UML-COMPONENT-DIAGRAM-CLEAN.png"


def rounded_box(ax, x, y, w, h, text, *, fc="#ffffff", ec="#475569", lw=1.3, fs=13, weight="normal"):
    patch = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle="round,pad=0.012,rounding_size=0.02",
        facecolor=fc,
        edgecolor=ec,
        linewidth=lw,
    )
    ax.add_patch(patch)
    ax.text(
        x + w / 2,
        y + h / 2,
        text,
        ha="center",
        va="center",
        fontsize=fs,
        fontweight=weight,
        family="DejaVu Sans",
        color="#0f172a",
    )
    return {"x": x, "y": y, "w": w, "h": h}


def group(ax, x, y, w, h, title, *, ec="#64748b", lw=1.8):
    patch = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle="round,pad=0.016,rounding_size=0.03",
        facecolor="none",
        edgecolor=ec,
        linewidth=lw,
    )
    ax.add_patch(patch)
    ax.text(
        x + w / 2,
        y + h - 0.02,
        title,
        ha="center",
        va="top",
        fontsize=18,
        fontweight="bold",
        family="DejaVu Sans",
        color="#0f172a",
    )


def db(ax, x, y, w, h, text, *, fc="#f8fafc", ec="#64748b", fs=12):
    body = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle="round,pad=0.008,rounding_size=0.02",
        facecolor=fc,
        edgecolor=ec,
        linewidth=1.2,
    )
    ax.add_patch(body)
    ax.add_patch(Ellipse((x + w / 2, y + h), w, h * 0.26, facecolor=fc, edgecolor=ec, linewidth=1.2))
    ax.add_patch(Ellipse((x + w / 2, y), w, h * 0.26, facecolor=fc, edgecolor=ec, linewidth=1.2))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=fs, family="DejaVu Sans", color="#0f172a")
    return {"x": x, "y": y, "w": w, "h": h}


def side(box, which):
    if which == "left":
        return (box["x"], box["y"] + box["h"] / 2)
    if which == "right":
        return (box["x"] + box["w"], box["y"] + box["h"] / 2)
    if which == "top":
        return (box["x"] + box["w"] / 2, box["y"] + box["h"])
    if which == "bottom":
        return (box["x"] + box["w"] / 2, box["y"])
    raise ValueError(which)


def arrow(ax, a, b, *, label=None, dashed=False, rad=0.0, color="#475569", lw=1.5):
    patch = FancyArrowPatch(
        a,
        b,
        arrowstyle="->",
        mutation_scale=16,
        linewidth=lw,
        linestyle=(0, (5, 4)) if dashed else "-",
        color=color,
        connectionstyle=f"arc3,rad={rad}",
    )
    ax.add_patch(patch)
    if label:
        mx = (a[0] + b[0]) / 2
        my = (a[1] + b[1]) / 2
        ax.text(
            mx,
            my + 0.014,
            label,
            ha="center",
            va="bottom",
            fontsize=9.2,
            family="DejaVu Sans",
            color="#334155",
            bbox=dict(boxstyle="round,pad=0.18", fc="white", ec="none", alpha=0.92),
        )


fig, ax = plt.subplots(figsize=(16, 9), dpi=220)
ax.set_xlim(0, 1)
ax.set_ylim(0, 1)
ax.axis("off")

ax.text(
    0.5,
    0.965,
    "WikiLive: UML Component Diagram редактора и интеграций с MWS Tables",
    ha="center",
    va="top",
    fontsize=17,
    fontweight="bold",
    family="DejaVu Sans",
    color="#0f172a",
)

user = rounded_box(ax, 0.03, 0.41, 0.08, 0.08, "Пользователь", fs=12)

group(ax, 0.13, 0.17, 0.27, 0.63, "Фронтенд / React SPA")
page_editor = rounded_box(ax, 0.16, 0.58, 0.21, 0.09, "PageEditorView + PageEditor", fs=14, weight="bold")
editor_core = rounded_box(ax, 0.17, 0.45, 0.19, 0.09, "TipTap + ProseMirror Core", fc="#eef2ff", fs=14)
embedded = rounded_box(ax, 0.15, 0.31, 0.11, 0.08, "EmbeddedTableView", fs=12.5)
ai_panel = rounded_box(ax, 0.28, 0.31, 0.09, 0.08, "AiPanel", fs=12.5)
offline = rounded_box(ax, 0.15, 0.20, 0.11, 0.08, "useOfflineSync\n+ draftStore", fs=12.5)
collab_client = rounded_box(ax, 0.28, 0.20, 0.09, 0.08, "Y.js +\nHocuspocusProvider", fs=11.5)
api_client = rounded_box(ax, 0.20, 0.08, 0.13, 0.08, "api.ts REST client", fc="#f8fafc", fs=12.5)

proxy = rounded_box(
    ax,
    0.43,
    0.38,
    0.14,
    0.17,
    "Frontend Nginx\nsame-origin proxy\n\n/api -> backend\n/collab -> collab",
    fc="#dbeafe",
    ec="#2563eb",
    fs=13,
    weight="bold",
)

group(ax, 0.61, 0.14, 0.23, 0.68, "Бэкенд / Spring Boot BFF")
controllers = rounded_box(
    ax,
    0.64,
    0.55,
    0.08,
    0.20,
    "SearchController\n\nPageController\n\nTablesController\n\nAiController\n\nCommentController",
    fs=12.5,
)
services = rounded_box(
    ax,
    0.75,
    0.49,
    0.07,
    0.26,
    "PageService\n\nTablesProxyService\n\nAiService\n\nLinkIndexService",
    fc="#dcfce7",
    ec="#16a34a",
    fs=12.5,
    weight="bold",
)
repos = rounded_box(
    ax,
    0.66,
    0.24,
    0.15,
    0.14,
    "Repositories:\nWikiPage / PageVersion /\nPageLink / Comment",
    fc="#f8fafc",
    fs=12.5,
)

postgres = db(ax, 0.45, 0.08, 0.09, 0.11, "PostgreSQL\n\npages\nversions\nlinks\ncomments", fs=12)
collab = rounded_box(ax, 0.62, 0.05, 0.12, 0.08, "Hocuspocus Server\nWebSocket + CRDT", fc="#fef3c7", ec="#ca8a04", fs=12.5, weight="bold")
collab_store = db(ax, 0.76, 0.05, 0.06, 0.08, "Disk\nstore", fc="#fefce8", ec="#ca8a04", fs=11)

tables_api = rounded_box(ax, 0.87, 0.36, 0.10, 0.09, "MWS Tables API\nFusion", fc="#f8fafc", fs=13, weight="bold")
gpt_api = rounded_box(ax, 0.87, 0.21, 0.10, 0.09, "MWS GPT API", fc="#f8fafc", fs=13, weight="bold")

arrow(ax, side(user, "right"), side(page_editor, "left"), label="редактирует wiki-страницу")
arrow(ax, side(page_editor, "bottom"), side(editor_core, "top"))
arrow(ax, side(editor_core, "bottom"), side(embedded, "top"), rad=0.05)
arrow(ax, side(editor_core, "bottom"), side(ai_panel, "top"), rad=-0.05)
arrow(ax, side(page_editor, "bottom"), side(offline, "top"), rad=0.12)
arrow(ax, side(page_editor, "bottom"), side(collab_client, "top"), rad=-0.12)
arrow(ax, side(offline, "bottom"), side(api_client, "top"))
arrow(ax, side(embedded, "bottom"), side(api_client, "top"), rad=0.10)
arrow(ax, side(ai_panel, "bottom"), side(api_client, "top"), rad=-0.10)
arrow(ax, side(api_client, "right"), side(proxy, "left"), label="REST /api/*")
arrow(ax, side(collab_client, "right"), side(proxy, "bottom"), dashed=True)

arrow(ax, side(proxy, "right"), side(controllers, "left"))
arrow(ax, side(controllers, "right"), side(services, "left"))
arrow(ax, side(services, "bottom"), side(repos, "top"))
arrow(ax, side(repos, "left"), side(postgres, "right"), label="durable state")
arrow(ax, side(proxy, "bottom"), side(collab, "top"), dashed=True, label="same-origin WS")
arrow(ax, side(collab, "right"), side(collab_store, "left"))
arrow(ax, side(services, "right"), side(tables_api, "left"), label="HTTPS REST", rad=0.05)
arrow(ax, side(services, "right"), side(gpt_api, "left"), label="HTTPS / SSE", rad=-0.05)

arrow(ax, side(embedded, "right"), side(controllers, "left"), dashed=True, label="tables: list / records / row update", rad=0.25)
arrow(ax, side(ai_panel, "right"), side(controllers, "left"), dashed=True, label="AI: stream / from-table", rad=0.12)

plt.tight_layout()
fig.savefig(OUT, bbox_inches="tight", facecolor="white")
print(OUT)
