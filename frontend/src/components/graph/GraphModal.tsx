import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getGraph, type GraphData } from "../../api";

type Props = { open: boolean; onClose: () => void; currentPageId?: string };

type FGNode = { id: string; name: string; val: number };
type FGLink = { source: string; target: string };

let ForceGraph2D: typeof import("react-force-graph-2d").default | null = null;

export function GraphModal({ open, onClose, currentPageId }: Props) {
  const [data, setData] = useState<{ nodes: FGNode[]; links: FGLink[] } | null>(null);
  const [ready, setReady] = useState(false);
  const [hovered, setHovered] = useState<{ node: FGNode; x: number; y: number } | null>(null);
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setData(null);
    setReady(false);
    setHovered(null);

    Promise.all([
      getGraph(),
      import("react-force-graph-2d").then((m) => {
        ForceGraph2D = m.default;
      }),
    ]).then(([graphData]: [GraphData, void]) => {
      const nodes: FGNode[] = graphData.nodes.map((n) => ({
        id: n.id,
        name: n.title,
        val: Math.max(1, n.linkCount) * 2,
      }));
      const links: FGLink[] = graphData.edges.map((e) => ({
        source: e.from,
        target: e.to,
      }));
      setData({ nodes, links });
      setReady(true);
    });
  }, [open]);

  const handleNodeClick = useCallback(
    (node: { id?: string | number }) => {
      if (node.id) {
        onClose();
        navigate(`/page/${node.id}`);
      }
    },
    [navigate, onClose]
  );

  const handleNodeHover = useCallback(
    (node: FGNode | null, event?: MouseEvent) => {
      if (node && event) {
        const rect = containerRef.current?.getBoundingClientRect();
        setHovered({
          node,
          x: event.clientX - (rect?.left ?? 0),
          y: event.clientY - (rect?.top ?? 0),
        });
      } else {
        setHovered(null);
      }
    },
    []
  );

  if (!open) return null;

  const linkCount = (nodeId: string) =>
    data?.links.filter((l) => l.source === nodeId || l.target === nodeId || (l.source as any)?.id === nodeId || (l.target as any)?.id === nodeId).length ?? 0;

  return (
    <div className="wl-modal-overlay" onClick={onClose} style={{ zIndex: 9500 }}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--color-bg-primary)",
          borderRadius: "var(--radius-xl)",
          boxShadow: "var(--shadow-md)",
          width: "calc(100vw - 80px)",
          height: "calc(100vh - 120px)",
          maxWidth: 1200,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          animation: "modal-slide-up 200ms ease both",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 16px",
            borderBottom: "1px solid var(--color-border)",
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: "var(--font-heading)",
              fontSize: 16,
              fontWeight: 500,
            }}
          >
            Граф связей
          </h2>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "var(--color-text-tertiary)" }}>
              {data ? `${data.nodes.length} стр · ${data.links.length} связей` : ""}
            </span>
            <button type="button" className="wl-btn wl-btn-ghost" onClick={onClose}>
              Закрыть
            </button>
          </div>
        </div>

        <div ref={containerRef} style={{ flex: 1, position: "relative" }}>
          {!ready && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--color-text-tertiary)",
              }}
            >
              Загрузка графа…
            </div>
          )}
          {ready && data && ForceGraph2D && containerRef.current && (
            <ForceGraph2D
              graphData={data}
              width={containerRef.current.clientWidth || 800}
              height={containerRef.current.clientHeight || 500}
              nodeLabel={() => ""}
              nodeColor={(node: FGNode) =>
                node.id === currentPageId ? "#ff0032" : "#626c77"
              }
              nodeRelSize={5}
              linkColor={() => "#d7d9dd"}
              linkDirectionalArrowLength={4}
              linkDirectionalArrowRelPos={1}
              onNodeClick={handleNodeClick}
              onNodeHover={handleNodeHover as any}
              nodeCanvasObjectMode={() => "after" as const}
              nodeCanvasObject={(node: FGNode & { x?: number; y?: number }, ctx: CanvasRenderingContext2D, globalScale: number) => {
                if (!node.x || !node.y) return;
                const label = node.name || "";
                const fontSize = Math.max(10 / globalScale, 3);
                ctx.font = `500 ${fontSize}px sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "top";
                ctx.fillStyle = node.id === currentPageId ? "#ff0032" : "#1d2023";
                ctx.fillText(label, node.x, node.y + 7 / globalScale);
              }}
              cooldownTicks={80}
              enableNodeDrag
              enableZoomInteraction
            />
          )}

          {/* Hover preview tooltip */}
          {hovered && (
            <div
              style={{
                position: "absolute",
                left: hovered.x + 12,
                top: hovered.y - 8,
                background: "var(--color-bg-primary)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-lg)",
                boxShadow: "var(--shadow-md)",
                padding: "8px 12px",
                pointerEvents: "none",
                maxWidth: 220,
                zIndex: 10,
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 13, color: "var(--color-text-primary)", marginBottom: 2 }}>
                {hovered.node.name || "Без названия"}
              </div>
              <div style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>
                {linkCount(hovered.node.id)} связей · Клик — перейти
              </div>
            </div>
          )}

          {ready && data && data.nodes.length === 0 && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--color-text-tertiary)",
                fontSize: 14,
              }}
            >
              Нет страниц для визуализации.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
