import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { listPagesTree, type PageSummary } from "../api";
import { PageList } from "./PageList";

const WELCOME_TITLE_PREFIX = "🏠 Добро пожаловать";
const SESSION_FLAG = "wl.root.redirected";

/**
 * Landing route for `/`.
 *
 * On first visit per session the app looks for the seeded welcome page
 * (title starts with `🏠 Добро пожаловать`) and redirects there. If the
 * page is missing (fresh install, no seed) or the redirect has already
 * happened in this tab's session, falls back to the regular {@link PageList}.
 *
 * The session flag ensures a returning user who navigates to `/` via
 * Sidebar "Главная" or post-delete `navigate("/")` gets the redirect, but
 * anyone who explicitly hits `/pages` sees the list without a bounce.
 * `RootLanding` is intentionally not rendered for `/pages` — that route
 * mounts `PageList` directly.
 *
 * See Phase 5/D4 in docs/FINALS-PLAN.md and TC-062 in MANUAL-TEST-SUITE.md.
 */
export function RootLanding() {
  const [state, setState] = useState<
    { kind: "loading" } | { kind: "redirect"; id: string } | { kind: "list" }
  >({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;

    let alreadyRedirected = false;
    try {
      alreadyRedirected = sessionStorage.getItem(SESSION_FLAG) === "1";
    } catch {
      /* sessionStorage blocked — treat as fresh visit */
    }
    if (alreadyRedirected) {
      setState({ kind: "list" });
      return;
    }

    listPagesTree()
      .then((pages) => {
        if (cancelled) return;
        const welcome = findWelcome(pages);
        if (welcome) {
          try {
            sessionStorage.setItem(SESSION_FLAG, "1");
          } catch {
            /* ignore */
          }
          setState({ kind: "redirect", id: welcome.id });
        } else {
          setState({ kind: "list" });
        }
      })
      .catch(() => {
        if (!cancelled) setState({ kind: "list" });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (state.kind === "loading") {
    return (
      <div
        style={{
          padding: 32,
          color: "var(--color-text-secondary)",
          fontSize: 14,
        }}
      >
        Загружаем рабочее пространство…
      </div>
    );
  }

  if (state.kind === "redirect") {
    return <Navigate to={`/page/${state.id}`} replace />;
  }

  return <PageList />;
}

function findWelcome(pages: PageSummary[]): PageSummary | null {
  for (const p of pages) {
    if ((p.title ?? "").trim().startsWith(WELCOME_TITLE_PREFIX)) return p;
  }
  return null;
}
