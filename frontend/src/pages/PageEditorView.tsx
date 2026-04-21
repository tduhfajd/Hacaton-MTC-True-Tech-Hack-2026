import { useParams, useNavigate } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { getPage, type Page } from "../api";
import { getCachedPage, cachePage } from "../lib/draftStore";
import { PageEditor } from "../components/editor/PageEditor";
import { BacklinksPanel } from "../components/sidebar/BacklinksPanel";
import { VersionsPanel } from "../components/sidebar/VersionsPanel";
import { CommentsPanel } from "../components/sidebar/CommentsPanel";
import { FactCheckPanel } from "../components/sidebar/FactCheckPanel";
import { DigestPanel } from "../components/sidebar/DigestPanel";
import { TableOfContents } from "../components/editor/TableOfContents";

type SideTab = "toc" | "backlinks" | "comments" | "versions" | "facts" | "digest";

export function PageEditorView() {
  const { id } = useParams<{ id: string }>();
  const [page, setPage] = useState<Page | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SideTab>("toc");
  const [editorInstance, setEditorInstance] = useState<Editor | null>(null);
  const navigate = useNavigate();

  const idRef = useRef(id);
  idRef.current = id;

  const handlePageUpdated = useCallback((updated: Page) => {
    if (updated.id !== idRef.current) return;
    setPage(updated);
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let hasContent = false;
    setPage(null);
    setErr(null);

    // Cache-first: paint whatever we have locally, then try network.
    // If the network fails but we already have a cached version, we keep
    // showing the cached content instead of flashing an error screen —
    // this is the core offline-read path.
    void (async () => {
      try {
        const cached = await getCachedPage(id);
        if (cancelled) return;
        if (cached) {
          hasContent = true;
          const { _cachedAt: _, ...rest } = cached;
          setPage(rest);
        }
      } catch {
        /* cache read failure is non-fatal */
      }

      try {
        const fresh = await getPage(id);
        if (cancelled) return;
        hasContent = true;
        setPage(fresh);
        void cachePage(fresh);
      } catch (e) {
        if (cancelled) return;
        if (!hasContent) {
          setErr(String((e as Error).message));
        }
      }
    })();

    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    const onOpenComments = (event: Event) => {
      const detail = (event as CustomEvent<{ pageId?: string }>).detail;
      if (!detail || detail.pageId !== idRef.current) return;
      setActiveTab("comments");
    };
    globalThis.addEventListener("wikilive-open-comments", onOpenComments);
    return () => globalThis.removeEventListener("wikilive-open-comments", onOpenComments);
  }, []);

  if (!id) return null;

  if (err) {
    return (
      <div className="wl-banner wl-banner-warning" style={{ maxWidth: 600, margin: "40px auto" }}>
        Ошибка загрузки страницы: {err}
      </div>
    );
  }

  if (!page || page.id !== id) {
    return <EditorSkeleton />;
  }

  return (
    <div
      className="fade-in"
      style={{
        display: "flex",
        gap: 24,
        alignItems: "flex-start",
        width: "100%",
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <PageEditor key={page.id} page={page} onPageUpdated={handlePageUpdated} onEditorReady={setEditorInstance} onDeleted={() => navigate("/")} />
      </div>

      {/* Right sidebar with tabs */}
      <aside
        className="wl-panel"
        style={{
          width: 260,
          flexShrink: 0,
          position: "sticky",
          top: 16,
          overflow: "hidden",
        }}
      >
        {/* Tab bar */}
        <div
          data-tour="right-tabs"
          style={{
            display: "flex",
            borderBottom: "1px solid var(--color-border)",
          }}
        >
          <TabButton active={activeTab === "toc"} onClick={() => setActiveTab("toc")}>
            TOC
          </TabButton>
          <TabButton active={activeTab === "backlinks"} onClick={() => setActiveTab("backlinks")}>
            Ссылки
          </TabButton>
          <TabButton active={activeTab === "comments"} onClick={() => setActiveTab("comments")}>
            💬
          </TabButton>
          <TabButton active={activeTab === "versions"} onClick={() => setActiveTab("versions")}>
            ⏱
          </TabButton>
          <TabButton active={activeTab === "facts"} onClick={() => setActiveTab("facts")} title="Fact-check">
            ✓
          </TabButton>
          <TabButton active={activeTab === "digest"} onClick={() => setActiveTab("digest")} title="Дневной дайджест">
            ⚡
          </TabButton>
        </div>

        <div style={{ padding: 14 }}>
          {activeTab === "toc" && <TableOfContents editor={editorInstance} />}
          {activeTab === "backlinks" && <BacklinksPanel pageId={page.id} />}
          {activeTab === "comments" && <CommentsPanel pageId={page.id} />}
          {activeTab === "digest" && <DigestPanel editor={editorInstance} />}
          {activeTab === "versions" && (
            <VersionsPanel
              pageId={page.id}
              currentRevision={page.revision}
              onRestored={(restored) => {
                handlePageUpdated(restored);
                void cachePage(restored);
                if (editorInstance) {
                  try {
                    editorInstance.commands.setContent(JSON.parse(restored.content), false);
                  } catch { /* content parse error */ }
                }
              }}
            />
          )}
          {activeTab === "facts" && <FactCheckPanel editor={editorInstance} />}
        </div>
      </aside>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
  title,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      style={{
        flex: 1,
        padding: "10px 0",
        fontSize: 12,
        fontWeight: active ? 600 : 400,
        color: active ? "var(--color-accent)" : "var(--color-text-tertiary)",
        background: "transparent",
        border: "none",
        borderBottom: active ? "2px solid var(--color-accent)" : "2px solid transparent",
        cursor: "pointer",
        transition: "color var(--transition-fast), border-color var(--transition-fast)",
      }}
    >
      {children}
    </button>
  );
}

function EditorSkeleton() {
  return (
    <div style={{ maxWidth: 700, margin: "0 auto" }}>
      <div className="skeleton" style={{ width: 320, height: 36, marginBottom: 24 }} />
      <div className="skeleton" style={{ width: "100%", height: 38, marginBottom: 24 }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="skeleton" style={{ width: "45%", height: 20 }} />
        <div className="skeleton" style={{ width: "90%", height: 14 }} />
        <div className="skeleton" style={{ width: "100%", height: 14 }} />
        <div className="skeleton" style={{ width: "85%", height: 14 }} />
        <div className="skeleton" style={{ width: "60%", height: 14 }} />
      </div>
    </div>
  );
}
