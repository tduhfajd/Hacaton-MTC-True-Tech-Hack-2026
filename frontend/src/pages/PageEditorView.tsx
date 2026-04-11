import { useParams } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import type { Editor } from "@tiptap/core";
import { getPage, type Page } from "../api";
import { PageEditor } from "../components/editor/PageEditor";
import { BacklinksPanel } from "../components/sidebar/BacklinksPanel";
import { VersionsPanel } from "../components/sidebar/VersionsPanel";
import { CommentsPanel } from "../components/sidebar/CommentsPanel";
import { TableOfContents } from "../components/editor/TableOfContents";

type SideTab = "toc" | "backlinks" | "comments" | "versions";

export function PageEditorView() {
  const { id } = useParams<{ id: string }>();
  const [page, setPage] = useState<Page | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SideTab>("toc");
  const [editorInstance, setEditorInstance] = useState<Editor | null>(null);

  const loadPage = useCallback(() => {
    if (!id) return;
    setPage(null);
    setErr(null);
    getPage(id)
      .then(setPage)
      .catch((e) => setErr(String(e.message)));
  }, [id]);

  useEffect(() => { loadPage(); }, [loadPage]);

  if (!id) return null;

  if (err) {
    return (
      <div className="wl-banner wl-banner-warning" style={{ maxWidth: 600, margin: "40px auto" }}>
        Ошибка загрузки страницы: {err}
      </div>
    );
  }

  if (!page) {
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
        <PageEditor page={page} onPageUpdated={setPage} onEditorReady={setEditorInstance} />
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
        </div>

        <div style={{ padding: 14 }}>
          {activeTab === "toc" && <TableOfContents editor={editorInstance} />}
          {activeTab === "backlinks" && <BacklinksPanel pageId={page.id} />}
          {activeTab === "comments" && <CommentsPanel pageId={page.id} />}
          {activeTab === "versions" && (
            <VersionsPanel
              pageId={page.id}
              currentRevision={page.revision}
              onRestored={loadPage}
            />
          )}
        </div>
      </aside>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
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
