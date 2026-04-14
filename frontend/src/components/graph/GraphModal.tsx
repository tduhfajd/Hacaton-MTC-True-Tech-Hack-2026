import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getGraph, type GraphData } from "../../api";

type Props = Readonly<{ open: boolean; onClose: () => void; currentPageId?: string }>;

type FGNode = { id: string; name: string; val: number; linkCount: number; x?: number; y?: number };
type FGLink = { source: string | FGNode; target: string | FGNode };

let ForceGraph2D: typeof import("react-force-graph-2d").default | null = null;

const ACCENT = "#ff0032";
const VIOLET = "#6b5ce7";
const BG = "#f8f9fb";

function nodeId(n: string | FGNode): string {
  return typeof n === "object" ? n.id : n;
}

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

export function GraphModal({ open, onClose, currentPageId }: Props) {
  const [data, setData] = useState<{ nodes: FGNode[]; links: FGLink[] } | null>(null);
  const [ready, setReady] = useState(false);
  const [hovered, setHovered] = useState<FGNode | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<any>(null);

  useEffect(() => {
    if (!open) { setDims(null); return; }
    const measure = () => {
      const el = containerRef.current;
      if (el && el.clientWidth > 0 && el.clientHeight > 0) {
        setDims({ w: el.clientWidth, h: el.clientHeight });
      } else {
        requestAnimationFrame(measure);
      }
    };
    requestAnimationFrame(measure);
  }, [open, ready]);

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
      const nodeSet = new Set(graphData.nodes.map((n) => n.id));
      const nodes: FGNode[] = graphData.nodes.map((n) => ({
        id: n.id,
        name: n.title || "Без названия",
        linkCount: n.linkCount,
        val: Math.max(1, n.linkCount + 1),
      }));
      const links: FGLink[] = graphData.edges
        .filter((e) => nodeSet.has(e.from) && nodeSet.has(e.to))
        .map((e) => ({
          source: e.from,
          target: e.to,
        }));
      setData({ nodes, links });
      setReady(true);
    });
  }, [open]);

  useEffect(() => {
    if (!fgRef.current || !data) return;
    const fg = fgRef.current;
    fg.d3Force("charge")?.strength(-80).distanceMax(200);
    fg.d3Force("link")?.distance(50);
    fg.d3Force("center")?.strength(1.0);
    try { fg.d3Force("collide", null); } catch {}
    const t1 = setTimeout(() => { try { fg.zoomToFit(400, 30); } catch {} }, 500);
    const t2 = setTimeout(() => { try { fg.zoomToFit(400, 30); } catch {} }, 1500);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [data, ready, dims]);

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
      setHovered(node ?? null);
      if (node && event) {
        const rect = containerRef.current?.getBoundingClientRect();
        setTooltipPos({
          x: event.clientX - (rect?.left ?? 0),
          y: event.clientY - (rect?.top ?? 0),
        });
      }
    },
    []
  );

  const hoveredId = hovered?.id ?? null;

  const neighborSet = useRef(new Set<string>());
  useEffect(() => {
    const set = new Set<string>();
    if (hoveredId && data) {
      for (const l of data.links) {
        const s = nodeId(l.source);
        const t = nodeId(l.target);
        if (s === hoveredId) set.add(t);
        if (t === hoveredId) set.add(s);
      }
    }
    neighborSet.current = set;
  }, [hoveredId, data]);

  const paintNode = useCallback(
    (node: FGNode, ctx: CanvasRenderingContext2D, globalScale: number) => {
      if (node.x == null || node.y == null) return;

      const isCurrent = node.id === currentPageId;
      const isHov = node.id === hoveredId;
      const isNeighbor = neighborSet.current.has(node.id);
      const anyHover = !!hoveredId;
      const dimmed = anyHover && !isHov && !isNeighbor && !isCurrent;

      const baseR = Math.sqrt(node.val) * 2.0;
      const r = (isHov ? baseR * 1.3 : baseR);

      if (isCurrent) {
        const g = ctx.createRadialGradient(node.x, node.y, r * 0.5, node.x, node.y, r * 2.8);
        g.addColorStop(0, "rgba(255,0,50,0.18)");
        g.addColorStop(1, "rgba(255,0,50,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r * 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (isHov) {
        const g = ctx.createRadialGradient(node.x, node.y, r * 0.5, node.x, node.y, r * 2.5);
        g.addColorStop(0, "rgba(107,92,231,0.18)");
        g.addColorStop(1, "rgba(107,92,231,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      let fill: string;
      if (dimmed) fill = "rgba(200,205,210,0.4)";
      else if (isCurrent) fill = ACCENT;
      else if (isHov || isNeighbor) fill = VIOLET;
      else if (node.linkCount >= 3) fill = "#3b82f6";
      else if (node.linkCount >= 1) fill = "#626c77";
      else fill = "#b0b8c1";

      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();

      if (isCurrent || isHov) {
        ctx.strokeStyle = isCurrent ? ACCENT : VIOLET;
        ctx.lineWidth = 2 / globalScale;
        ctx.stroke();
      }

      const label = truncate(node.name, 22);
      const fontSize = Math.min(Math.max(10 / globalScale, 2.5), 11);
      ctx.font = `500 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";

      const textY = node.y + r + 4 / globalScale;
      const metrics = ctx.measureText(label);
      const textW = metrics.width;
      const padX = 3 / globalScale;
      const padY = 1.5 / globalScale;

      if (!dimmed) {
        ctx.fillStyle = "rgba(248,249,251,0.85)";
        ctx.beginPath();
        const bx = node.x - textW / 2 - padX;
        const by = textY - padY;
        const bw = textW + padX * 2;
        const bh = fontSize + padY * 2;
        const br = 2 / globalScale;
        ctx.moveTo(bx + br, by);
        ctx.lineTo(bx + bw - br, by);
        ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + br);
        ctx.lineTo(bx + bw, by + bh - br);
        ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - br, by + bh);
        ctx.lineTo(bx + br, by + bh);
        ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - br);
        ctx.lineTo(bx, by + br);
        ctx.quadraticCurveTo(bx, by, bx + br, by);
        ctx.fill();
      }

      ctx.fillStyle = dimmed
        ? "rgba(180,185,190,0.35)"
        : isCurrent ? ACCENT
        : (isHov || isNeighbor) ? VIOLET
        : "#3a4049";
      ctx.fillText(label, node.x, textY);
    },
    [currentPageId, hoveredId]
  );

  const linkColorFn = useCallback(
    (link: FGLink) => {
      if (!hoveredId) return "rgba(107,92,231,0.35)";
      const s = nodeId(link.source);
      const t = nodeId(link.target);
      if (s === hoveredId || t === hoveredId) return "rgba(107,92,231,0.7)";
      return "rgba(210,215,220,0.3)";
    },
    [hoveredId]
  );

  const linkWidthFn = useCallback(
    (link: FGLink) => {
      if (!hoveredId) return 2.5;
      const s = nodeId(link.source);
      const t = nodeId(link.target);
      return (s === hoveredId || t === hoveredId) ? 2.2 : 0.4;
    },
    [hoveredId]
  );

  if (!open) return null;

  const totalLinks = data?.links.length ?? 0;
  const totalNodes = data?.nodes.length ?? 0;

  return (
    <div className="wl-modal-overlay" onClick={onClose} style={{ zIndex: 9500 }}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: BG,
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
            padding: "10px 16px",
            borderBottom: "1px solid var(--color-border)",
            background: "var(--color-bg-primary)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h2 style={{ margin: 0, fontFamily: "var(--font-heading)", fontSize: 15, fontWeight: 600 }}>
              Граф знаний
            </h2>
            {data && (
              <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>
                {totalNodes} стр &middot; {totalLinks} {totalLinks === 1 ? "связь" : totalLinks < 5 ? "связи" : "связей"}
              </span>
            )}
          </div>
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            <div style={{ display: "flex", gap: 10, fontSize: 10, color: "var(--color-text-tertiary)" }}>
              {[
                [ACCENT, "текущая"],
                ["#3b82f6", "3+ связей"],
                ["#626c77", "связанная"],
                ["#b0b8c1", "изолированная"],
              ].map(([c, l]) => (
                <span key={l} style={{ display: "flex", alignItems: "center", gap: 3 }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: c, display: "inline-block" }} />
                  {l}
                </span>
              ))}
            </div>
            <button type="button" className="wl-btn wl-btn-ghost" onClick={onClose} style={{ fontSize: 12 }}>
              Закрыть
            </button>
          </div>
        </div>

        <div ref={containerRef} style={{ flex: 1, position: "relative", background: BG }}>
          {!ready && (
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--color-text-tertiary)" }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                <div className="skeleton" style={{ width: 32, height: 32, borderRadius: "50%" }} />
                <span style={{ fontSize: 13 }}>Загрузка графа…</span>
              </div>
            </div>
          )}
          {ready && data && ForceGraph2D && dims && (
            <ForceGraph2D
              ref={fgRef}
              graphData={data}
              width={dims.w}
              height={dims.h}
              backgroundColor={BG}
              nodeLabel={() => ""}
              nodeRelSize={5}
              nodeCanvasObjectMode={() => "replace" as const}
              nodeCanvasObject={paintNode as any}
              linkColor={linkColorFn as any}
              linkWidth={linkWidthFn as any}
              linkDirectionalArrowLength={4}
              linkDirectionalArrowRelPos={0.9}
              linkDirectionalArrowColor={linkColorFn as any}
              linkCurvature={0.12}
              onNodeClick={handleNodeClick}
              onNodeHover={handleNodeHover as any}
              cooldownTicks={120}
              d3AlphaDecay={0.025}
              d3VelocityDecay={0.35}
              warmupTicks={30}
              minZoom={0.5}
              maxZoom={6}
              enableNodeDrag
              enableZoomInteraction
            />
          )}

          {hovered && (
            <div
              style={{
                position: "absolute",
                left: Math.min(tooltipPos.x + 14, (containerRef.current?.clientWidth ?? 400) - 250),
                top: Math.max(tooltipPos.y - 50, 8),
                background: "var(--color-bg-primary)",
                border: `1px solid var(--color-border)`,
                borderRadius: "var(--radius-lg)",
                boxShadow: "var(--shadow-md)",
                padding: "10px 14px",
                pointerEvents: "none",
                maxWidth: 240,
                zIndex: 10,
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 13, color: "var(--color-text-primary)", marginBottom: 4 }}>
                {hovered.name}
              </div>
              <div style={{ fontSize: 11, color: "var(--color-text-tertiary)", display: "flex", gap: 8, alignItems: "center" }}>
                <span>{hovered.linkCount} {hovered.linkCount === 1 ? "связь" : hovered.linkCount < 5 ? "связи" : "связей"}</span>
                <span style={{ width: 3, height: 3, borderRadius: "50%", background: "var(--color-text-tertiary)", display: "inline-block" }} />
                <span style={{ color: VIOLET }}>клик — перейти</span>
              </div>
            </div>
          )}

          {ready && data && data.nodes.length === 0 && (
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--color-text-tertiary)", fontSize: 14 }}>
              Нет страниц. Создайте страницы и добавьте [[wiki-ссылки]].
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
