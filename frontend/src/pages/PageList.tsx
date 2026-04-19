import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { createPage, listPagesPaged, savePage, patchPageMeta, type PageSummary } from "../api";
import { getCachedPageList, cachePageList } from "../lib/draftStore";

const TEMPLATES: { name: string; icon: string; title: string; content: object }[] = [
  {
    name: "Meeting Notes",
    icon: "📋",
    title: "Meeting Notes",
    content: {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Дата и участники" }] },
        { type: "paragraph", content: [{ type: "text", text: "Дата: …\nУчастники: …" }] },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Повестка" }] },
        { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Пункт 1" }] }] }] },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Решения" }] },
        { type: "paragraph" },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Action items" }] },
        { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "TODO: …" }] }] }] },
      ],
    },
  },
  {
    name: "How-To",
    icon: "📖",
    title: "How-To Guide",
    content: {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Цель" }] },
        { type: "paragraph", content: [{ type: "text", text: "Что научимся делать…" }] },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Шаг 1" }] },
        { type: "paragraph" },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Шаг 2" }] },
        { type: "paragraph" },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Результат" }] },
        { type: "paragraph" },
      ],
    },
  },
  {
    name: "Project Brief",
    icon: "🎯",
    title: "Project Brief",
    content: {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Проблема" }] },
        { type: "paragraph" },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Решение" }] },
        { type: "paragraph" },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Метрики успеха" }] },
        { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "KPI 1: …" }] }] }] },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Сроки и ответственные" }] },
        { type: "paragraph" },
      ],
    },
  },
  {
    name: "Table Report",
    icon: "📊",
    title: "Отчёт по таблице",
    content: {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Обзор данных" }] },
        { type: "paragraph", content: [{ type: "text", text: "Вставьте таблицу MWS командой /table и используйте /ai from-table для генерации отчёта." }] },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Выводы" }] },
        { type: "paragraph" },
      ],
    },
  },
];

export function PageList() {
  const PAGE_SIZE = 30;
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [tableFromPalette, setTableFromPalette] = useState<{ id: string; name: string } | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const st = location.state as { paletteTableHint?: { id: string; name: string } } | null;
    if (st?.paletteTableHint) {
      setTableFromPalette(st.paletteTableHint);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    getCachedPageList().then((cached) => {
      if (cached && !pages) setPages(cached.pages);
    });

    listPagesPaged(0, PAGE_SIZE)
      .then((result) => {
        setPages(result.content);
        setHasMore(!result.last);
        setTotalCount(result.totalElements);
        setCurrentPage(0);
        void cachePageList(result.content);
      })
      .catch((e) => {
        if (!pages) setErr(String(e.message));
      });
  }, []);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const nextPage = currentPage + 1;
      const result = await listPagesPaged(nextPage, PAGE_SIZE);
      setPages((prev) => [...(prev ?? []), ...result.content]);
      setHasMore(!result.last);
      setCurrentPage(nextPage);
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoadingMore(false);
    }
  }

  async function onCreate(template?: typeof TEMPLATES[number]) {
    setCreating(true);
    setErr(null);
    try {
      const title = template?.title ?? undefined;
      const p = await createPage(title);
      if (template) {
        await savePage(p.id, template.title, JSON.stringify(template.content), p.revision);
        if (template.icon) await patchPageMeta(p.id, { icon: template.icon });
      }
      globalThis.dispatchEvent(new CustomEvent("wiki-tree-changed"));
      navigate(`/page/${p.id}`);
    } catch (e) {
      setErr(String(e));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div style={{ maxWidth: 720, margin: "0 auto" }}>
      {tableFromPalette && (
        <div
          className="wl-banner"
          style={{
            marginBottom: 16,
            fontSize: 13,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span>
            Таблица «{tableFromPalette.name}» — откройте страницу и вставьте её через slash{" "}
            <strong>/table</strong>
            <span style={{ color: "var(--color-text-tertiary)", marginLeft: 8 }}>
              (id: {tableFromPalette.id})
            </span>
          </span>
          <button type="button" className="wl-btn wl-btn-ghost" onClick={() => setTableFromPalette(null)}>
            Закрыть
          </button>
        </div>
      )}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 24,
        }}
      >
        <h1
          style={{
            margin: 0,
            fontFamily: "var(--font-heading)",
            fontSize: 24,
            fontWeight: 500,
            lineHeight: "28px",
          }}
        >
          Страницы
        </h1>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className="wl-btn wl-btn-primary"
            onClick={() => onCreate()}
            disabled={creating}
          >
            {creating ? "Создание…" : "+ Новая страница"}
          </button>
          {TEMPLATES.map((t) => (
            <button
              key={t.name}
              type="button"
              className="wl-btn wl-btn-ghost"
              onClick={() => onCreate(t)}
              disabled={creating}
              style={{ fontSize: 11, padding: "6px 8px" }}
              title={`Шаблон: ${t.name}`}
            >
              {t.icon}
            </button>
          ))}
        </div>
      </div>

      {err && (
        <div className="wl-banner wl-banner-warning" style={{ marginBottom: 16 }}>
          {err}
        </div>
      )}

      {!pages && !err && <PageListSkeleton />}

      {pages && pages.length === 0 && <EmptyState onCreate={() => onCreate()} creating={creating} />}

      {pages && pages.length > 0 && (
        <>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {pages.map((p, i) => (
              <li
                key={p.id}
                className="wl-card fade-in"
                style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}
              >
                <Link
                  to={`/page/${p.id}`}
                  style={{
                    display: "block",
                    padding: "14px 18px",
                    textDecoration: "none",
                    color: "inherit",
                  }}
                >
                  <div
                    style={{
                      fontWeight: 500,
                      fontSize: 15,
                      color: "var(--color-text-primary)",
                      marginBottom: 4,
                    }}
                  >
                    {p.icon ? `${p.icon} ` : ""}{p.title || "Без названия"}
                    {p.favorite && <span style={{ marginLeft: 6, color: "var(--color-accent)" }}>★</span>}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--color-text-tertiary)",
                      display: "flex",
                      gap: 8,
                    }}
                  >
                    <span>rev {p.revision}</span>
                    <span>·</span>
                    <span>{new Date(p.updatedAt).toLocaleString("ru-RU")}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div style={{ textAlign: "center", padding: "16px 0", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            {totalCount != null && (
              <span style={{ fontSize: 12, color: "var(--color-text-tertiary)" }}>
                Показано {pages.length} из {totalCount}
              </span>
            )}
            {hasMore && (
              <button
                type="button"
                className="wl-btn wl-btn-secondary"
                onClick={loadMore}
                disabled={loadingMore}
                style={{ fontSize: 13 }}
              >
                {loadingMore ? "Загрузка…" : "Загрузить ещё"}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function PageListSkeleton() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {[1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="wl-card"
          style={{ padding: "14px 18px" }}
        >
          <div
            className="skeleton"
            style={{ width: `${200 + i * 30}px`, height: 16, marginBottom: 8 }}
          />
          <div className="skeleton" style={{ width: 160, height: 12 }} />
        </div>
      ))}
    </div>
  );
}

function EmptyState({ onCreate, creating }: { onCreate: (t?: typeof TEMPLATES[number]) => void; creating: boolean }) {
  return (
    <div
      className="fade-in"
      style={{
        textAlign: "center",
        padding: "64px 24px",
        color: "var(--color-text-tertiary)",
      }}
    >
      <div style={{ fontSize: 48, marginBottom: 16, opacity: 0.3 }}>📄</div>
      <h2
        style={{
          fontFamily: "var(--font-heading)",
          fontWeight: 500,
          fontSize: 20,
          color: "var(--color-text-primary)",
          margin: "0 0 8px",
        }}
      >
        Добро пожаловать в WikiLive
      </h2>
      <p style={{ margin: "0 0 20px", fontSize: 14, lineHeight: "20px" }}>
        Создайте первую страницу и начните работу.
        <br />
        Нажмите <strong>/</strong> для добавления блоков, <strong>[[</strong>{" "}
        для ссылок между страницами.
      </p>
      <button
        type="button"
        className="wl-btn wl-btn-primary"
        onClick={() => onCreate()}
        disabled={creating}
      >
        Пустая страница
      </button>

      <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
        {TEMPLATES.map((t) => (
          <button
            key={t.name}
            type="button"
            className="wl-btn wl-btn-secondary"
            onClick={() => onCreate(t)}
            disabled={creating}
            style={{ fontSize: 12 }}
          >
            {t.icon} {t.name}
          </button>
        ))}
      </div>
    </div>
  );
}
