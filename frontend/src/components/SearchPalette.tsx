import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  createPage,
  listPages,
  listTables,
  searchPages,
  type PageSummary,
  type TableSummary,
} from "../api";

type ResultItem = { id: string; label: string; type: "page" | "table" | "command"; icon: string; bodyMatch?: boolean };

type SearchPaletteProps = {
  /** Открыть модалку графа (команда из палитры) */
  onOpenGraph: () => void;
};

export function SearchPalette({ onOpenGraph }: SearchPaletteProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ResultItem[]>([]);
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const allPagesRef = useRef<PageSummary[]>([]);
  const allTablesRef = useRef<TableSummary[]>([]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    function handleOpenEvent() {
      setOpen(true);
    }
    globalThis.addEventListener("keydown", handleKey);
    globalThis.addEventListener("wikilive-open-search", handleOpenEvent);
    return () => {
      globalThis.removeEventListener("keydown", handleKey);
      globalThis.removeEventListener("wikilive-open-search", handleOpenEvent);
    };
  }, []);

  const mergeToItems = useCallback((pages: PageSummary[], tables: TableSummary[], qLower: string): ResultItem[] => {
    const items: ResultItem[] = [];
    for (const p of pages) {
      const titleMatch = !qLower || p.title.toLowerCase().includes(qLower);
      items.push({ id: p.id, label: p.title, type: "page", icon: p.icon ?? "📄", bodyMatch: !titleMatch && !!qLower });
    }
    for (const t of tables) {
      if (!qLower || t.name.toLowerCase().includes(qLower)) {
        items.push({ id: `table:${t.id}`, label: t.name, type: "table", icon: "📊" });
      }
    }
    if (items.length < 12) {
      const commands: ResultItem[] = [
        { id: "cmd:graph", label: "Открыть граф связей", type: "command", icon: "🔗" },
        { id: "cmd:new", label: "Создать новую страницу", type: "command", icon: "➕" },
      ];
      for (const c of commands) {
        if (!qLower || c.label.toLowerCase().includes(qLower)) items.push(c);
      }
    }
    return items.slice(0, 15);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setIdx(0);
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    Promise.all([
      listPages().catch(() => [] as PageSummary[]),
      listTables().catch(() => [] as TableSummary[]),
    ]).then(([p, t]) => {
      allPagesRef.current = p;
      allTablesRef.current = t;
      setResults(mergeToItems(p, t, ""));
      setIdx(0);
    });
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [open, mergeToItems]);

  function handleQueryChange(q: string) {
    setQuery(q);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = q.trim();
    const qLower = trimmed.toLowerCase();

    if (!trimmed) {
      setResults(mergeToItems(allPagesRef.current, allTablesRef.current, ""));
      setIdx(0);
      return;
    }

    const localPages = allPagesRef.current.filter((p) => p.title.toLowerCase().includes(qLower));
    setResults(mergeToItems(localPages, allTablesRef.current, qLower));
    setIdx(0);

    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      searchPages(trimmed)
        .then((searched) => {
          const seen = new Set(searched.map((p) => p.id));
          const merged = [...searched];
          for (const lp of localPages) {
            if (!seen.has(lp.id)) merged.push(lp);
          }
          setResults(mergeToItems(merged, allTablesRef.current, qLower));
          setIdx(0);
        })
        .catch(() => {});
    }, 250);
  }

  const go = useCallback(
    (item: ResultItem) => {
      setOpen(false);
      if (item.type === "page") {
        navigate(`/page/${item.id}`);
        return;
      }
      if (item.type === "table") {
        const id = item.id.startsWith("table:") ? item.id.slice(6) : item.id;
        navigate("/pages", { state: { paletteTableHint: { id, name: item.label } } });
        return;
      }
      if (item.type === "command") {
        if (item.id === "cmd:graph") onOpenGraph();
        if (item.id === "cmd:new") {
          void createPage().then((p) => navigate(`/page/${p.id}`)).catch(() => {});
        }
      }
    },
    [navigate, onOpenGraph]
  );

  async function handleCreate() {
    try {
      const p = await createPage(query.trim() || undefined);
      setOpen(false);
      navigate(`/page/${p.id}`);
    } catch { /* ignore */ }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setIdx((i) => Math.min(i + 1, results.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      if (idx < results.length) {
        go(results[idx]);
      } else {
        void handleCreate();
      }
    }
  }

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  if (!open) return null;

  const modKey = typeof navigator !== "undefined" && /Mac|iPhone|iPod|iPad/i.test(navigator.platform) ? "⌘" : "Ctrl+";

  return (
    <div
      className="wl-modal-overlay"
      onClick={() => setOpen(false)}
      style={{ zIndex: 9800, alignItems: "flex-start", paddingTop: "15vh" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--color-bg-primary)",
          borderRadius: "var(--radius-xl)",
          boxShadow: "var(--shadow-md)",
          width: 480,
          maxHeight: "60vh",
          overflow: "hidden",
          animation: "modal-slide-up 150ms ease both",
        }}
      >
        <div style={{ padding: "12px 14px", borderBottom: "1px solid var(--color-border)" }}>
          <input
            ref={inputRef}
            type="text"
            className="wl-input"
            placeholder="Поиск страниц (текст внутри), таблиц по имени… (Esc — закрыть)"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={handleKeyDown}
            style={{ width: "100%", fontSize: 14 }}
          />
        </div>

        <div style={{ maxHeight: 320, overflow: "auto", padding: "4px 6px" }}>
          {results.map((item, i) => (
            <button
              key={`${item.type}-${item.id}`}
              type="button"
              onClick={() => go(item)}
              style={{
                width: "100%",
                textAlign: "left",
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "8px 10px",
                border: "none",
                borderRadius: "var(--radius-md)",
                background: i === idx ? "var(--color-bg-secondary)" : "transparent",
                cursor: "pointer",
                fontSize: 13,
                color: "var(--color-text-primary)",
              }}
            >
              <span>{item.icon}</span>
              <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 1 }}>
                <span>{item.label}</span>
                {item.bodyMatch && (
                  <span style={{ fontSize: 10, color: "var(--color-accent)", fontStyle: "italic" }}>
                    совпадение в тексте страницы
                  </span>
                )}
              </span>
              <span style={{ fontSize: 10, color: "var(--color-text-tertiary)" }}>
                {item.type === "page" ? "Страница" : item.type === "table" ? "Таблица" : "Команда"}
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => void handleCreate()}
            style={{
              width: "100%",
              textAlign: "left",
              display: "block",
              padding: "8px 10px",
              border: "none",
              borderRadius: "var(--radius-md)",
              background: idx === results.length ? "var(--color-bg-secondary)" : "transparent",
              cursor: "pointer",
              fontSize: 13,
              color: "var(--color-accent)",
              fontWeight: 500,
            }}
          >
            + Создать «{query.trim() || "Новая страница"}»
          </button>
        </div>

        <div
          style={{
            padding: "8px 14px",
            borderTop: "1px solid var(--color-border)",
            fontSize: 11,
            color: "var(--color-text-tertiary)",
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <span><kbd style={{ fontFamily: "inherit" }}>{modKey}Shift+P</kbd> открыть снова</span>
          <span><kbd style={{ fontFamily: "inherit" }}>↑↓</kbd> навигация</span>
          <span><kbd style={{ fontFamily: "inherit" }}>Enter</kbd> открыть</span>
          <span><kbd style={{ fontFamily: "inherit" }}>Esc</kbd> закрыть</span>
        </div>
      </div>
    </div>
  );
}
