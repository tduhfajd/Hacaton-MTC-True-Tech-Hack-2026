import { useState, useCallback, useEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { PageList } from "./pages/PageList";
import { PageEditorView } from "./pages/PageEditorView";
import { SharedPageView } from "./pages/SharedPageView";
import { RootLanding } from "./pages/RootLanding";
import { Sidebar } from "./components/sidebar/Sidebar";
import { GraphModal } from "./components/graph/GraphModal";
import { SearchPalette } from "./components/SearchPalette";
import { IdentityModal } from "./components/identity/IdentityModal";
import {
  OnboardingTour,
  hasSeenOnboardingTour,
  markTourSeen,
  resetOnboardingTour,
} from "./components/onboarding/OnboardingTour";
import { useOfflineSync } from "./hooks/useOfflineSync";
import { useIdentity } from "./hooks/useIdentity";
import { isDefaultIdentity } from "./lib/collabIdentity";
import { listPagesTree, type PageSummary } from "./api";

const ONBOARDING_SEEN_KEY = "wl-identity-onboarding-seen";

export default function App() {
  useOfflineSync();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [graphOpen, setGraphOpen] = useState(false);
  const toggleSidebar = useCallback(() => setSidebarOpen((v) => !v), []);
  const location = useLocation();
  const isEditor = location.pathname.startsWith("/page/");
  const isSharedView = location.pathname.startsWith("/share/");
  const currentPageId = isEditor ? location.pathname.split("/page/")[1] : undefined;

  const identity = useIdentity();
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  useEffect(() => {
    if (isSharedView) return;
    let seen = false;
    try {
      seen = localStorage.getItem(ONBOARDING_SEEN_KEY) === "1";
    } catch {
      /* ignore storage errors */
    }
    if (!seen && isDefaultIdentity(identity)) {
      setOnboardingOpen(true);
    }
  }, [identity, isSharedView]);

  const closeOnboarding = useCallback(() => {
    try {
      localStorage.setItem(ONBOARDING_SEEN_KEY, "1");
    } catch {
      /* ignore */
    }
    setOnboardingOpen(false);
  }, []);

  // Feature tour: runs after the identity modal is closed (or immediately, if
  // the user already had a non-default identity). The tour closes the loop
  // between "I'm on the site" and "what can I actually do here".
  const [tourOpen, setTourOpen] = useState(false);
  useEffect(() => {
    if (isSharedView) return;
    if (onboardingOpen) return;
    if (hasSeenOnboardingTour()) return;
    // Defer one frame so the identity modal can fully unmount first.
    const t = globalThis.setTimeout(() => setTourOpen(true), 0);
    return () => globalThis.clearTimeout(t);
  }, [onboardingOpen, isSharedView]);

  useEffect(() => {
    const onReset = () => setTourOpen(true);
    globalThis.addEventListener("wl-tour-reset", onReset);
    return () => globalThis.removeEventListener("wl-tour-reset", onReset);
  }, []);

  const closeTour = useCallback(() => {
    markTourSeen();
    setTourOpen(false);
  }, []);

  if (isSharedView) {
    return (
      <Routes>
        <Route path="/share/:token" element={<SharedPageView />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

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

          {isEditor && currentPageId ? (
            <Breadcrumbs pageId={currentPageId} />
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
          <button
            type="button"
            className="wl-btn wl-btn-ghost"
            onClick={() => resetOnboardingTour()}
            title="Показать краткий тур по интерфейсу"
          >
            ❔ Обучение
          </button>
        </div>

        <div className="wl-content">
          <Routes>
            <Route path="/" element={<RootLanding />} />
            <Route path="/pages" element={<PageList />} />
            <Route path="/page/:id" element={<PageEditorView />} />
            <Route path="/share/:token" element={<SharedPageView />} />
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

      {onboardingOpen && (
        <IdentityModal initial={identity} onClose={closeOnboarding} required />
      )}

      {tourOpen && !onboardingOpen && <OnboardingTour onClose={closeTour} />}
    </div>
  );
}

/**
 * Live breadcrumbs for the current page, rendered as `Страницы / … / Title`.
 *
 * Data sourcing: the Sidebar owns the tree fetch and emits a
 * `wiki-tree-snapshot` CustomEvent whenever it refreshes. We listen for that
 * and fall back to a one-shot `listPagesTree()` fetch on mount (e.g. if the
 * sidebar has not dispatched yet, or on direct deep-link load).
 */
function Breadcrumbs({ pageId }: { pageId: string }) {
  const [pagesIndex, setPagesIndex] = useState<Map<string, PageSummary> | null>(null);

  useEffect(() => {
    const onSnapshot = (e: Event) => {
      const list = (e as CustomEvent).detail as PageSummary[] | undefined;
      if (!list) return;
      setPagesIndex(new Map(list.map((p) => [p.id, p])));
    };
    globalThis.addEventListener("wiki-tree-snapshot", onSnapshot);
    return () => globalThis.removeEventListener("wiki-tree-snapshot", onSnapshot);
  }, []);

  useEffect(() => {
    if (pagesIndex) return;
    let cancelled = false;
    listPagesTree()
      .then((list) => {
        if (!cancelled) setPagesIndex(new Map(list.map((p) => [p.id, p])));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pagesIndex]);

  const chain: PageSummary[] = [];
  if (pagesIndex) {
    const seen = new Set<string>();
    let cur: PageSummary | undefined = pagesIndex.get(pageId);
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      chain.unshift(cur);
      cur = cur.parentId ? pagesIndex.get(cur.parentId) : undefined;
    }
  }

  return (
    <nav className="wl-breadcrumbs" aria-label="Хлебные крошки">
      <Link to="/pages">Страницы</Link>
      {chain.length > 0 && <span className="wl-breadcrumb-sep">/</span>}
      {chain.map((p, idx) => {
        const isLast = idx === chain.length - 1;
        const label = `${p.icon ? p.icon + " " : ""}${p.title || "Без названия"}`;
        return (
          <span key={p.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            {isLast ? (
              <span className="wl-breadcrumb-current" title={p.title || "Без названия"}>
                {label}
              </span>
            ) : (
              <Link to={`/page/${p.id}`} title={p.title || "Без названия"}>
                {label}
              </Link>
            )}
            {!isLast && <span className="wl-breadcrumb-sep">/</span>}
          </span>
        );
      })}
      {pagesIndex && chain.length === 0 && (
        <span className="wl-breadcrumb-current">Страница</span>
      )}
    </nav>
  );
}
