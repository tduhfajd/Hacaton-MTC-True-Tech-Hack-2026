import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { getBacklinks, type PageSummary } from "../../api";

type Props = Readonly<{ pageId: string }>;

export function BacklinksPanel({ pageId }: Props) {
  const [items, setItems] = useState<PageSummary[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setErr(null);
    void getBacklinks(pageId)
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch((e) => {
        if (!cancelled) setErr(String(e.message));
      });
    return () => {
      cancelled = true;
    };
  }, [pageId]);

  return (
    <div>
      <h3
        style={{
          margin: "0 0 10px",
          fontSize: 12,
          fontWeight: 600,
          color: "var(--color-text-tertiary)",
          textTransform: "uppercase",
          letterSpacing: "0.5px",
        }}
      >
        Обратные ссылки
      </h3>

      {err && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--color-error)" }}>
          {err}
        </p>
      )}

      {!err && items === null && <BacklinksSkeleton />}

      {!err && items && items.length === 0 && (
        <p
          style={{
            margin: 0,
            fontSize: 13,
            color: "var(--color-text-tertiary)",
            lineHeight: "18px",
          }}
        >
          Пока никто не ссылается на эту страницу.
        </p>
      )}

      {!err && items && items.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {items.map((p) => (
            <li key={p.id} style={{ marginBottom: 8 }}>
              <Link
                to={`/page/${p.id}`}
                style={{
                  fontSize: 13,
                  color: "var(--color-text-link)",
                  textDecoration: "none",
                  fontWeight: 500,
                }}
              >
                {p.title}
              </Link>
              <div
                style={{
                  fontSize: 11,
                  color: "var(--color-text-tertiary)",
                  marginTop: 2,
                }}
              >
                {new Date(p.updatedAt).toLocaleDateString("ru-RU", {
                  day: "numeric",
                  month: "short",
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BacklinksSkeleton() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {[120, 90, 110].map((w, i) => (
        <div key={i}>
          <div className="skeleton" style={{ width: w, height: 13 }} />
          <div className="skeleton" style={{ width: 50, height: 10, marginTop: 4 }} />
        </div>
      ))}
    </div>
  );
}
