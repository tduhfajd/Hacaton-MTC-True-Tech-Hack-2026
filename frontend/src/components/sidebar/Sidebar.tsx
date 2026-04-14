import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { createPage, listPagesPaged, type PageSummary } from "../../api";

type Props = Readonly<{ open: boolean; onToggle: () => void }>;

export function Sidebar({ open }: Props) {
  const SIDEBAR_PAGE_SIZE = 20;
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    listPagesPaged(0, SIDEBAR_PAGE_SIZE)
      .then((result) => { setPages(result.content); setTotalCount(result.totalElements); })
      .catch(() => setPages([]));
  }, [location.pathname]);

  useEffect(() => {
    const handler = (e: Event) => {
      const updated = (e as CustomEvent).detail as PageSummary | undefined;
      if (!updated) return;
      setPages((prev) =>
        prev
          ? prev.map((p) => (p.id === updated.id ? { ...p, title: updated.title, updatedAt: updated.updatedAt, favorite: updated.favorite, icon: updated.icon } : p))
          : prev
      );
    };
    globalThis.addEventListener("wiki-page-updated", handler);
    return () => globalThis.removeEventListener("wiki-page-updated", handler);
  }, []);

  async function handleCreate() {
    setCreating(true);
    try {
      const p = await createPage();
      setPages((prev) => (prev ? [p, ...prev] : [p]));
      navigate(`/page/${p.id}`);
    } catch {
      /* ignore */
    } finally {
      setCreating(false);
    }
  }

  const activeId = location.pathname.startsWith("/page/")
    ? location.pathname.split("/page/")[1]
    : null;

  const favorites = pages?.filter((p) => p.favorite) ?? [];
  const recent = pages ?? [];

  return (
    <aside className={`wl-sidebar${open ? "" : " collapsed"}`}>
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

      <div className="wl-sidebar-body">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 4,
          }}
        >
          <div className="wl-sidebar-section-title" style={{ margin: 0 }}>
            Страницы
          </div>
          <button
            type="button"
            className="wl-btn wl-btn-ghost"
            onClick={handleCreate}
            disabled={creating}
            style={{ fontSize: 18, padding: "2px 6px", lineHeight: 1 }}
            title="Новая страница"
          >
            +
          </button>
        </div>

        {pages === null && <PageListSkeleton />}

        {pages && pages.length === 0 && (
          <EmptyPagesState onCreate={handleCreate} creating={creating} />
        )}

        {favorites.length > 0 && (
          <>
            <div className="wl-sidebar-section-title" style={{ margin: "12px 0 4px", fontSize: 11 }}>
              ★ Избранное
            </div>
            <ul style={{ listStyle: "none", padding: 0, margin: "0 0 8px" }}>
              {favorites.map((p) => (
                <SidebarPageItem key={p.id} page={p} activeId={activeId} />
              ))}
            </ul>
          </>
        )}

        {recent.length > 0 && (
          <>
            {favorites.length > 0 && (
              <div className="wl-sidebar-section-title" style={{ margin: "4px 0 4px", fontSize: 11 }}>
                Недавние
              </div>
            )}
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {recent.map((p) => (
                <SidebarPageItem key={p.id} page={p} activeId={activeId} />
              ))}
            </ul>
            {totalCount != null && totalCount > recent.length && (
              <Link
                to="/"
                style={{
                  display: "block",
                  padding: "8px 10px",
                  fontSize: 12,
                  color: "var(--color-text-tertiary)",
                  textDecoration: "none",
                  textAlign: "center",
                }}
              >
                Все страницы ({totalCount})
              </Link>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

function SidebarPageItem({ page: p, activeId }: { page: PageSummary; activeId: string | null }) {
  return (
    <li>
      <Link
        to={`/page/${p.id}`}
        style={{
          display: "flex",
          flexDirection: "column",
          padding: "8px 10px",
          borderRadius: "var(--radius-md)",
          textDecoration: "none",
          transition: "background var(--transition-fast)",
          background: p.id === activeId ? "var(--color-bg-secondary)" : "transparent",
          color: "var(--color-text-primary)",
        }}
      >
        <span
          style={{
            fontSize: 13,
            fontWeight: p.id === activeId ? 600 : 400,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {p.icon ? `${p.icon} ` : ""}{p.title || "Без названия"}
          {p.favorite && <span style={{ marginLeft: 4, fontSize: 10, color: "var(--color-accent)" }}>★</span>}
        </span>
        <span
          style={{
            fontSize: 11,
            color: "var(--color-text-tertiary)",
            marginTop: 2,
          }}
        >
          {new Date(p.updatedAt).toLocaleString("ru-RU", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </Link>
    </li>
  );
}

function PageListSkeleton() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {[160, 120, 140, 100, 130].map((w, i) => (
        <div key={i} style={{ padding: "8px 10px" }}>
          <div className="skeleton" style={{ width: w, height: 14 }} />
          <div
            className="skeleton"
            style={{ width: 60, height: 10, marginTop: 6 }}
          />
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
