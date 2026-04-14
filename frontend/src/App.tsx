import { useState, useCallback } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { PageList } from "./pages/PageList";
import { PageEditorView } from "./pages/PageEditorView";
import { Sidebar } from "./components/sidebar/Sidebar";
import { GraphModal } from "./components/graph/GraphModal";
import { SearchPalette } from "./components/SearchPalette";
import { useOfflineSync } from "./hooks/useOfflineSync";

export default function App() {
  useOfflineSync();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [graphOpen, setGraphOpen] = useState(false);
  const toggleSidebar = useCallback(() => setSidebarOpen((v) => !v), []);
  const location = useLocation();
  const isEditor = location.pathname.startsWith("/page/");
  const currentPageId = isEditor ? location.pathname.split("/page/")[1] : undefined;

  return (
    <div className="wl-app">
      <Sidebar open={sidebarOpen} onToggle={toggleSidebar} />

      <div className="wl-main">
        <div className="wl-topbar">
          <button
            type="button"
            className="wl-btn wl-btn-ghost"
            onClick={toggleSidebar}
            title={sidebarOpen ? "Скрыть боковую панель" : "Показать боковую панель"}
            style={{ fontSize: 16, padding: "4px 6px" }}
          >
            {sidebarOpen ? "◀" : "☰"}
          </button>

          {isEditor ? (
            <Breadcrumbs />
          ) : (
            <span
              style={{
                fontFamily: "var(--font-heading)",
                fontWeight: 500,
                fontSize: 16,
              }}
            >
              Все страницы
            </span>
          )}

          <span style={{ flex: 1 }} />

          <button
            type="button"
            className="wl-btn wl-btn-ghost"
            onClick={() => globalThis.dispatchEvent(new CustomEvent("wikilive-open-search"))}
            title="Поиск страниц и таблиц (⌘P / Ctrl+P)"
          >
            🔍 Поиск
          </button>
          <button
            type="button"
            className="wl-btn wl-btn-ghost"
            onClick={() => setGraphOpen(true)}
            title="Граф связей между страницами"
          >
            🔗 Граф
          </button>
        </div>

        <div className="wl-content">
          <Routes>
            <Route path="/" element={<PageList />} />
            <Route path="/page/:id" element={<PageEditorView />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </div>

      <GraphModal
        open={graphOpen}
        onClose={() => setGraphOpen(false)}
        currentPageId={currentPageId}
      />

      <SearchPalette onOpenGraph={() => setGraphOpen(true)} />
    </div>
  );
}

function Breadcrumbs() {
  return (
    <nav
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontSize: 13,
        color: "var(--color-text-tertiary)",
      }}
    >
      <Link
        to="/"
        style={{
          color: "var(--color-text-tertiary)",
          textDecoration: "none",
        }}
      >
        Страницы
      </Link>
      <span style={{ userSelect: "none" }}>/</span>
      <span style={{ color: "var(--color-text-secondary)" }}>
        Редактирование
      </span>
    </nav>
  );
}
