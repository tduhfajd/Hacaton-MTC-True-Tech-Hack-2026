import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createPage, listPages, listTables, type PageSummary, type TableSummary } from "../api";

type ResultItem = { id: string; label: string; type: "page" | "table" | "command"; icon: string };

export function SearchPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ResultItem[]>([]);
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const pagesRef = useRef<PageSummary[]>([]);
  const tablesRef = useRef<TableSummary[]>([]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "p") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setIdx(0);
    Promise.all([
      listPages().catch(() => [] as PageSummary[]),
      listTables().catch(() => [] as TableSummary[]),
    ]).then(([p, t]) => {
      pagesRef.current = p;
      tablesRef.current = t;
      buildResults("");
    });
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  function buildResults(q: string) {
    const lower = q.toLowerCase();
    const items: ResultItem[] = [];

    for (const p of pagesRef.current) {
      if (!lower || p.title.toLowerCase().includes(lower)) {
        items.push({ id: p.id, label: p.title, type: "page", icon: (p.icon ?? "📄") });
      }
    }
    for (const t of tablesRef.current) {
      if (!lower || t.name.toLowerCase().includes(lower)) {
        items.push({ id: `table:${t.id}`, label: t.name, type: "table", icon: "📊" });
      }
    }

    if (items.length < 12) {
      const commands: ResultItem[] = [
        { id: "cmd:graph", label: "Открыть граф связей", type: "command", icon: "🔗" },
        { id: "cmd:new", label: "Создать новую страницу", type: "command", icon: "➕" },
      ];
      for (const c of commands) {
        if (!lower || c.label.toLowerCase().includes(lower)) items.push(c);
      }
    }

    setResults(items.slice(0, 15));
    setIdx(0);
  }

  function handleQueryChange(q: string) {
    setQuery(q);
    buildResults(q);
  }

  const go = useCallback(
    (item: ResultItem) => {
      setOpen(false);
      if (item.type === "page") navigate(`/page/${item.id}`);
    },
    [navigate]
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
        handleCreate();
      }
    }
  }

  if (!open) return null;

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
            placeholder="Поиск страниц, таблиц, команд… (Esc — закрыть)"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={handleKeyDown}
            style={{ width: "100%", fontSize: 14 }}
          />
        </div>

        <div style={{ maxHeight: 320, overflow: "auto", padding: "4px 6px" }}>
          {results.map((item, i) => (
            <button
              key={item.id}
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
              <span style={{ flex: 1 }}>{item.label}</span>
              <span style={{ fontSize: 10, color: "var(--color-text-tertiary)" }}>
                {item.type === "page" ? "Страница" : item.type === "table" ? "Таблица" : "Команда"}
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={handleCreate}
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
            gap: 12,
          }}
        >
          <span><kbd style={{ fontFamily: "inherit" }}>↑↓</kbd> навигация</span>
          <span><kbd style={{ fontFamily: "inherit" }}>Enter</kbd> открыть</span>
          <span><kbd style={{ fontFamily: "inherit" }}>Esc</kbd> закрыть</span>
        </div>
      </div>
    </div>
  );
}
