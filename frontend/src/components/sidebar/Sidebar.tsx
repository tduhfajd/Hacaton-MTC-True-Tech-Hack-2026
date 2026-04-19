import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  createPage,
  deletePage,
  listPagesTree,
  movePage,
  type PageSummary,
} from "../../api";
import { IdentityBadge } from "../identity/IdentityBadge";

type Props = Readonly<{ open: boolean; onToggle: () => void }>;

type DropZone = "before" | "after" | "inside";

type DragState = {
  sourceId: string;
  overId: string | null;
  zone: DropZone | null;
  overRoot: boolean;
};

const COLLAPSE_STORAGE_KEY = "wl-sidebar-collapsed-v1";

function loadCollapsed(): Set<string> {
  try {
    const raw = localStorage.getItem(COLLAPSE_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveCollapsed(ids: Set<string>) {
  try {
    localStorage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    /* ignore */
  }
}

type TreeNode = PageSummary & { depth: number; hasChildren: boolean };

/**
 * Build an ordered flat list of visible nodes given the tree and collapsed set.
 * Siblings share `parentId`; we preserve the server-provided order (sort_index
 * ASC), so the array order is already correct for same-parent groups.
 */
function buildVisibleList(
  pages: PageSummary[],
  collapsed: Set<string>
): { visible: TreeNode[]; childrenByParent: Map<string | null, PageSummary[]> } {
  const childrenByParent = new Map<string | null, PageSummary[]>();
  for (const p of pages) {
    const key = (p.parentId ?? null) as string | null;
    const arr = childrenByParent.get(key) ?? [];
    arr.push(p);
    childrenByParent.set(key, arr);
  }
  const visible: TreeNode[] = [];
  const walk = (parentId: string | null, depth: number) => {
    const children = childrenByParent.get(parentId) ?? [];
    for (const c of children) {
      const kids = childrenByParent.get(c.id) ?? [];
      visible.push({ ...c, depth, hasChildren: kids.length > 0 });
      if (kids.length > 0 && !collapsed.has(c.id)) {
        walk(c.id, depth + 1);
      }
    }
  };
  walk(null, 0);
  return { visible, childrenByParent };
}

/** DFS: return ids of `rootId` subtree (excluding root itself is optional). */
function collectDescendantIds(
  rootId: string,
  childrenByParent: Map<string | null, PageSummary[]>
): Set<string> {
  const out = new Set<string>();
  const stack = [rootId];
  while (stack.length) {
    const cur = stack.pop()!;
    const kids = childrenByParent.get(cur) ?? [];
    for (const k of kids) {
      out.add(k.id);
      stack.push(k.id);
    }
  }
  return out;
}

export function Sidebar({ open }: Props) {
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => loadCollapsed());
  const [creating, setCreating] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [contextMenu, setContextMenu] = useState<{ id: string; x: number; y: number } | null>(null);

  const location = useLocation();
  const navigate = useNavigate();

  const reload = useCallback(() => {
    listPagesTree()
      .then((list) => {
        setPages(list);
        globalThis.dispatchEvent(new CustomEvent("wiki-tree-snapshot", { detail: list }));
      })
      .catch(() => setPages([]));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Incremental updates from other surfaces (editor title, meta patches, …).
  useEffect(() => {
    const onUpdated = (e: Event) => {
      const u = (e as CustomEvent).detail as PageSummary | undefined;
      if (!u) return;
      setPages((prev) =>
        prev
          ? prev.map((p) =>
              p.id === u.id
                ? {
                    ...p,
                    title: u.title,
                    icon: u.icon ?? p.icon,
                    favorite: u.favorite ?? p.favorite,
                    updatedAt: u.updatedAt,
                  }
                : p
            )
          : prev
      );
    };
    const onTreeChanged = () => reload();
    globalThis.addEventListener("wiki-page-updated", onUpdated);
    globalThis.addEventListener("wiki-tree-changed", onTreeChanged);
    return () => {
      globalThis.removeEventListener("wiki-page-updated", onUpdated);
      globalThis.removeEventListener("wiki-tree-changed", onTreeChanged);
    };
  }, [reload]);

  useEffect(() => saveCollapsed(collapsed), [collapsed]);

  const { visible, childrenByParent } = useMemo(
    () =>
      pages
        ? buildVisibleList(pages, collapsed)
        : {
            visible: [] as TreeNode[],
            childrenByParent: new Map<string | null, PageSummary[]>(),
          },
    [pages, collapsed]
  );

  const favorites = useMemo(
    () => (pages ? pages.filter((p) => p.favorite) : []),
    [pages]
  );

  const activeId = location.pathname.startsWith("/page/")
    ? location.pathname.split("/page/")[1]
    : null;

  const toggleCollapsed = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  async function handleCreate(parentId?: string | null) {
    setCreating(true);
    try {
      const p = await createPage(undefined, parentId ?? undefined);
      if (parentId) {
        setCollapsed((prev) => {
          if (!prev.has(parentId)) return prev;
          const next = new Set(prev);
          next.delete(parentId);
          return next;
        });
      }
      setPages((prev) => (prev ? [...prev, p] : [p]));
      navigate(`/page/${p.id}`);
    } catch {
      /* ignore */
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: string) {
    const descendants = collectDescendantIds(id, childrenByParent);
    const total = descendants.size + 1;
    const msg =
      total === 1
        ? "Удалить страницу? Действие необратимо."
        : `Удалить страницу вместе с ${descendants.size} вложенными? Действие необратимо.`;
    if (!confirm(msg)) return;
    try {
      await deletePage(id);
      setPages((prev) =>
        prev ? prev.filter((p) => p.id !== id && !descendants.has(p.id)) : prev
      );
      globalThis.dispatchEvent(new CustomEvent("wiki-tree-changed"));
      if (activeId === id || (activeId && descendants.has(activeId))) {
        navigate("/");
      }
    } catch (e) {
      alert(`Не удалось удалить: ${String(e)}`);
    }
  }

  /**
   * Derive a move request from drag state, then POST it and reload the tree on
   * success. We ignore self-drops and parent-on-descendant drops (server also
   * rejects the latter, but we pre-filter for snappy UX).
   */
  const commitDrop = useCallback(
    async (state: DragState) => {
      if (!pages || !state.overId || !state.zone) return;
      const src = pages.find((p) => p.id === state.sourceId);
      const tgt = pages.find((p) => p.id === state.overId);
      if (!src || !tgt || src.id === tgt.id) return;

      if (state.zone === "inside") {
        const descendants = collectDescendantIds(src.id, childrenByParent);
        if (descendants.has(tgt.id)) return;
      }

      let parentId: string | null;
      let afterSiblingId: string | null;

      if (state.zone === "inside") {
        parentId = tgt.id;
        afterSiblingId = null;
      } else {
        parentId = tgt.parentId ?? null;
        const siblings = childrenByParent.get(parentId) ?? [];
        const idx = siblings.findIndex((s) => s.id === tgt.id);
        if (state.zone === "before") {
          afterSiblingId = idx > 0 ? siblings[idx - 1].id : null;
          if (afterSiblingId === src.id) {
            afterSiblingId = idx > 1 ? siblings[idx - 2].id : null;
          }
        } else {
          afterSiblingId = tgt.id;
        }
      }

      try {
        await movePage(src.id, parentId, afterSiblingId);
        reload();
      } catch (e) {
        alert(`Не удалось переместить: ${String(e)}`);
      }
    },
    [pages, childrenByParent, reload]
  );

  const handleDragEndRoot = useCallback(
    async (state: DragState) => {
      if (!state.overRoot || !pages) return;
      const src = pages.find((p) => p.id === state.sourceId);
      if (!src) return;
      const rootSiblings = childrenByParent.get(null) ?? [];
      const last = rootSiblings[rootSiblings.length - 1];
      const afterSiblingId = last && last.id !== src.id ? last.id : null;
      try {
        await movePage(src.id, null, afterSiblingId);
        reload();
      } catch (e) {
        alert(`Не удалось переместить: ${String(e)}`);
      }
    },
    [pages, childrenByParent, reload]
  );

  return (
    <aside
      className={`wl-sidebar${open ? "" : " collapsed"}`}
      data-tour="sidebar"
    >
      <div className="wl-sidebar-header">
        <span
          style={{
            fontFamily: "var(--font-heading)",
            fontWeight: 500,
            fontSize: 15,
            color: "var(--color-accent)",
          }}
        >
          WikiLive
        </span>
        <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>
          MWS Tables wiki
        </span>
      </div>

      <div className="wl-sidebar-body" onClick={() => setContextMenu(null)}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 4,
          }}
        >
          <div
            className="wl-sidebar-section-title"
            style={{ margin: 0 }}
            title="Навести на страницу → ＋ — добавить вложенную. Правый клик — меню. Drag-and-drop — переместить/вложить."
          >
            Страницы
          </div>
          <button
            type="button"
            className="wl-btn wl-btn-ghost"
            onClick={() => handleCreate(null)}
            disabled={creating}
            style={{ fontSize: 18, padding: "2px 6px", lineHeight: 1 }}
            title="Новая страница в корне"
            aria-label="Новая страница в корне"
          >
            +
          </button>
        </div>

        <div
          style={{
            fontSize: 11,
            color: "var(--color-text-tertiary)",
            marginBottom: 8,
            lineHeight: 1.4,
          }}
        >
          Навести на страницу → <strong>＋</strong> — создать вложенную. Правый
          клик — меню. Drag &amp; drop — переместить или вложить.
        </div>

        {pages === null && <PageListSkeleton />}

        {pages && pages.length === 0 && (
          <EmptyPagesState onCreate={() => handleCreate(null)} creating={creating} />
        )}

        {favorites.length > 0 && (
          <>
            <div
              className="wl-sidebar-section-title"
              style={{ margin: "12px 0 4px", fontSize: 11 }}
            >
              ★ Избранное
            </div>
            <ul style={{ listStyle: "none", padding: 0, margin: "0 0 8px" }}>
              {favorites.map((p) => (
                <li key={`fav-${p.id}`}>
                  <Link
                    to={`/page/${p.id}`}
                    className="wl-tree-row"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "6px 8px",
                      borderRadius: "var(--radius-md)",
                      textDecoration: "none",
                      background:
                        p.id === activeId ? "var(--color-bg-secondary)" : "transparent",
                      color: "var(--color-text-primary)",
                      fontSize: 13,
                      fontWeight: p.id === activeId ? 600 : 400,
                    }}
                    title={p.title || "Без названия"}
                  >
                    <span style={{ fontSize: 12, opacity: 0.85 }}>
                      {p.icon ?? "★"}
                    </span>
                    <span
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {p.title || "Без названия"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        {pages && pages.length > 0 && (
          <>
            {favorites.length > 0 && (
              <div
                className="wl-sidebar-section-title"
                style={{ margin: "4px 0 4px", fontSize: 11 }}
              >
                Все страницы
              </div>
            )}
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {visible.map((node) => (
                <TreeRow
                  key={node.id}
                  node={node}
                  activeId={activeId}
                  collapsed={collapsed.has(node.id)}
                  onToggle={() => toggleCollapsed(node.id)}
                  onContextMenu={(x, y) => setContextMenu({ id: node.id, x, y })}
                  onAddSubpage={() => handleCreate(node.id)}
                  drag={drag}
                  setDrag={setDrag}
                  commitDrop={commitDrop}
                />
              ))}
            </ul>
            {drag && (
              <RootDropZone
                drag={drag}
                setDrag={setDrag}
                onDrop={handleDragEndRoot}
              />
            )}
          </>
        )}
      </div>

      {contextMenu && (
        <ContextMenu
          id={contextMenu.id}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onOpen={() => navigate(`/page/${contextMenu.id}`)}
          onAddSubpage={() => handleCreate(contextMenu.id)}
          onMoveToRoot={async () => {
            try {
              await movePage(contextMenu.id, null, null);
              reload();
            } catch (e) {
              alert(`Не удалось переместить: ${String(e)}`);
            }
          }}
          onDelete={() => handleDelete(contextMenu.id)}
        />
      )}

      <div className="wl-sidebar-footer">
        <IdentityBadge />
      </div>
    </aside>
  );
}

type TreeRowProps = Readonly<{
  node: TreeNode;
  activeId: string | null;
  collapsed: boolean;
  onToggle: () => void;
  onContextMenu: (x: number, y: number) => void;
  onAddSubpage: () => void;
  drag: DragState | null;
  setDrag: (s: DragState | null) => void;
  commitDrop: (s: DragState) => void;
}>;

function TreeRow({
  node,
  activeId,
  collapsed,
  onToggle,
  onContextMenu,
  onAddSubpage,
  drag,
  setDrag,
  commitDrop,
}: TreeRowProps) {
  const ref = useRef<HTMLLIElement>(null);

  const classifyZone = (e: React.DragEvent<HTMLLIElement>): DropZone => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / rect.height;
    if (ratio < 0.25) return "before";
    if (ratio > 0.75) return "after";
    return "inside";
  };

  const isSource = drag?.sourceId === node.id;
  const isOver = drag?.overId === node.id;
  const zone = isOver ? drag?.zone ?? null : null;

  const rowBg =
    zone === "inside"
      ? "var(--color-bg-tertiary, var(--color-bg-secondary))"
      : node.id === activeId
      ? "var(--color-bg-secondary)"
      : "transparent";

  return (
    <li
      ref={ref}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", node.id);
        setDrag({ sourceId: node.id, overId: null, zone: null, overRoot: false });
      }}
      onDragOver={(e) => {
        if (!drag || drag.sourceId === node.id) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const z = classifyZone(e);
        if (drag.overId !== node.id || drag.zone !== z) {
          setDrag({ ...drag, overId: node.id, zone: z, overRoot: false });
        }
      }}
      onDragLeave={(e) => {
        if (!drag) return;
        // Only clear if we're actually leaving this row, not entering a child.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          if (drag.overId === node.id) {
            setDrag({ ...drag, overId: null, zone: null });
          }
        }
      }}
      onDrop={(e) => {
        if (!drag) return;
        e.preventDefault();
        const final: DragState = { ...drag, overId: node.id, zone: classifyZone(e) };
        commitDrop(final);
        setDrag(null);
      }}
      onDragEnd={() => setDrag(null)}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e.clientX, e.clientY);
      }}
      style={{
        position: "relative",
        opacity: isSource ? 0.4 : 1,
        borderRadius: "var(--radius-md)",
        background: rowBg,
      }}
    >
      {isOver && zone === "before" && <DropLine position="top" depth={node.depth} />}
      {isOver && zone === "after" && <DropLine position="bottom" depth={node.depth} />}

      <div
        className="wl-tree-row"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 2,
          padding: "4px 6px",
          paddingLeft: 6 + node.depth * 14,
        }}
      >
        {node.hasChildren ? (
          <button
            type="button"
            onClick={onToggle}
            className="wl-btn wl-btn-ghost"
            style={{
              width: 16,
              height: 16,
              padding: 0,
              fontSize: 10,
              lineHeight: 1,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--color-text-tertiary)",
            }}
            title={collapsed ? "Развернуть" : "Свернуть"}
          >
            {collapsed ? "▶" : "▼"}
          </button>
        ) : (
          <span style={{ display: "inline-block", width: 16 }} />
        )}
        <Link
          to={`/page/${node.id}`}
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            gap: 4,
            minWidth: 0,
            padding: "2px 4px",
            textDecoration: "none",
            color: "var(--color-text-primary)",
            fontSize: 13,
            fontWeight: node.id === activeId ? 600 : 400,
          }}
          title={node.title || "Без названия"}
        >
          <span style={{ fontSize: 12, opacity: 0.85, flexShrink: 0 }}>
            {node.icon ?? "📄"}
          </span>
          <span
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              flex: 1,
              minWidth: 0,
            }}
          >
            {node.title || "Без названия"}
          </span>
          {node.favorite && (
            <span style={{ fontSize: 10, color: "var(--color-accent)" }}>★</span>
          )}
        </Link>
        <button
          type="button"
          className="wl-btn wl-btn-ghost wl-tree-add"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onAddSubpage();
          }}
          style={{
            fontSize: 14,
            padding: "0 6px",
            lineHeight: 1,
            opacity: 0.35,
            transition: "opacity var(--transition-fast), background var(--transition-fast)",
            color: "var(--color-text-tertiary)",
          }}
          title="Создать вложенную страницу"
          aria-label="Создать вложенную страницу"
        >
          ＋
        </button>
      </div>
    </li>
  );
}

function DropLine({ position, depth }: { position: "top" | "bottom"; depth: number }) {
  return (
    <div
      style={{
        position: "absolute",
        left: 6 + depth * 14,
        right: 6,
        height: 2,
        background: "var(--color-accent)",
        borderRadius: 2,
        top: position === "top" ? -1 : "auto",
        bottom: position === "bottom" ? -1 : "auto",
        pointerEvents: "none",
      }}
    />
  );
}

function RootDropZone({
  drag,
  setDrag,
  onDrop,
}: {
  drag: DragState;
  setDrag: (s: DragState | null) => void;
  onDrop: (s: DragState) => void;
}) {
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!drag.overRoot) setDrag({ ...drag, overRoot: true, overId: null, zone: null });
      }}
      onDragLeave={() => {
        if (drag.overRoot) setDrag({ ...drag, overRoot: false });
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDrop({ ...drag, overRoot: true });
        setDrag(null);
      }}
      style={{
        marginTop: 8,
        padding: "10px 12px",
        border: `1px dashed ${
          drag.overRoot ? "var(--color-accent)" : "var(--color-border)"
        }`,
        borderRadius: "var(--radius-md)",
        color: drag.overRoot
          ? "var(--color-accent)"
          : "var(--color-text-tertiary)",
        fontSize: 11,
        textAlign: "center",
        background: drag.overRoot ? "var(--color-bg-secondary)" : "transparent",
      }}
    >
      Отпустите здесь, чтобы переместить в корень
    </div>
  );
}

function ContextMenu({
  x,
  y,
  onClose,
  onOpen,
  onAddSubpage,
  onMoveToRoot,
  onDelete,
}: {
  id: string;
  x: number;
  y: number;
  onClose: () => void;
  onOpen: () => void;
  onAddSubpage: () => void;
  onMoveToRoot: () => void;
  onDelete: () => void;
}) {
  useEffect(() => {
    const close = () => onClose();
    globalThis.addEventListener("scroll", close, true);
    globalThis.addEventListener("resize", close);
    return () => {
      globalThis.removeEventListener("scroll", close, true);
      globalThis.removeEventListener("resize", close);
    };
  }, [onClose]);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        top: y,
        left: x,
        zIndex: 1000,
        background: "var(--color-bg-primary)",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-md)",
        boxShadow: "var(--shadow-md)",
        padding: 4,
        minWidth: 180,
        fontSize: 13,
      }}
    >
      <MenuItem label="Открыть" onClick={() => { onOpen(); onClose(); }} />
      <MenuItem label="+ Вложенная страница" onClick={() => { onAddSubpage(); onClose(); }} />
      <MenuItem label="Переместить в корень" onClick={() => { onMoveToRoot(); onClose(); }} />
      <div style={{ height: 1, background: "var(--color-border)", margin: "4px 0" }} />
      <MenuItem
        label="Удалить…"
        danger
        onClick={() => { onDelete(); onClose(); }}
      />
    </div>
  );
}

function MenuItem({
  label,
  danger,
  onClick,
}: {
  label: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "block",
        width: "100%",
        textAlign: "left",
        background: "transparent",
        border: "none",
        padding: "6px 10px",
        borderRadius: "var(--radius-sm, 4px)",
        cursor: "pointer",
        color: danger ? "var(--color-error)" : "var(--color-text-primary)",
        fontSize: 13,
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background =
          "var(--color-bg-secondary)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = "transparent";
      }}
    >
      {label}
    </button>
  );
}

function PageListSkeleton() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {[160, 120, 140, 100, 130].map((w, i) => (
        <div key={i} style={{ padding: "6px 8px" }}>
          <div className="skeleton" style={{ width: w, height: 14 }} />
        </div>
      ))}
    </div>
  );
}

function EmptyPagesState({
  onCreate,
  creating,
}: {
  onCreate: () => void;
  creating: boolean;
}) {
  return (
    <div
      className="fade-in"
      style={{
        textAlign: "center",
        padding: "32px 12px",
        color: "var(--color-text-tertiary)",
        fontSize: 13,
      }}
    >
      <div style={{ fontSize: 28, marginBottom: 8, opacity: 0.4 }}>📝</div>
      <p style={{ margin: "0 0 12px" }}>Пока нет страниц</p>
      <button
        type="button"
        className="wl-btn wl-btn-primary"
        onClick={onCreate}
        disabled={creating}
        style={{ fontSize: 13 }}
      >
        Создать первую
      </button>
    </div>
  );
}
