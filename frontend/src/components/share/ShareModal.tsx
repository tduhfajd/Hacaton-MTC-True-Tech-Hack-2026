import { useCallback, useEffect, useState } from "react";
import {
  createShareLink,
  listShareLinks,
  revokeShareLink,
  type ShareLink,
} from "../../api";
import { useIdentity } from "../../hooks/useIdentity";

type Props = Readonly<{
  pageId: string;
  pageTitle: string;
  onClose: () => void;
}>;

type ExpiryPreset = "never" | "1h" | "24h" | "7d" | "30d";

const EXPIRY_LABELS: Record<ExpiryPreset, string> = {
  never: "Не ограничено",
  "1h": "1 час",
  "24h": "24 часа",
  "7d": "7 дней",
  "30d": "30 дней",
};

function expiryToInstant(preset: ExpiryPreset): string | null {
  const now = Date.now();
  switch (preset) {
    case "never": return null;
    case "1h": return new Date(now + 60 * 60 * 1000).toISOString();
    case "24h": return new Date(now + 24 * 60 * 60 * 1000).toISOString();
    case "7d": return new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
    case "30d": return new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
  }
}

/**
 * Public share manager. Lets the page owner mint read-only links, copy them
 * to clipboard, and revoke them. Tokens come back from the server already
 * URL-safe, so we just concatenate with the SPA origin.
 */
export function ShareModal({ pageId, pageTitle, onClose }: Props) {
  const identity = useIdentity();
  const [links, setLinks] = useState<ShareLink[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState<ExpiryPreset>("never");
  const [justCopied, setJustCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const list = await listShareLinks(pageId);
      setLinks(list);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
      setLinks([]);
    }
  }, [pageId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    globalThis.addEventListener("keydown", onKey);
    return () => globalThis.removeEventListener("keydown", onKey);
  }, [onClose]);

  const onCreate = useCallback(async () => {
    setCreating(true);
    setError(null);
    try {
      const link = await createShareLink(pageId, {
        name: name.trim() || undefined,
        createdBy: identity.name,
        expiresAt: expiryToInstant(expiry),
      });
      setLinks((prev) => (prev ? [link, ...prev] : [link]));
      setName("");
      void copyAndFlash(buildShareUrl(link.token), link.token);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setCreating(false);
    }
  }, [pageId, name, expiry, identity.name]);

  const onRevoke = useCallback(
    async (token: string) => {
      if (!confirm("Отозвать ссылку? Те, у кого она есть, больше не смогут открыть страницу.")) {
        return;
      }
      try {
        await revokeShareLink(pageId, token);
        await load();
      } catch (e) {
        setError(String(e instanceof Error ? e.message : e));
      }
    },
    [pageId, load],
  );

  const copyAndFlash = async (url: string, token: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setJustCopied(token);
      setTimeout(() => setJustCopied((t) => (t === token ? null : t)), 2000);
    } catch {
      // clipboard may be unavailable (http without https, iframe, etc.); fallback
      window.prompt("Скопируйте ссылку:", url);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wl-share-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: 16,
      }}
    >
      <div
        style={{
          background: "var(--color-bg-primary)",
          border: "1px solid var(--color-border)",
          borderRadius: "var(--radius-lg)",
          boxShadow: "var(--shadow-lg)",
          width: "min(560px, 100%)",
          maxHeight: "85vh",
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 16,
          overflow: "hidden",
        }}
      >
        <header style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h2 id="wl-share-title" style={{ margin: 0, fontSize: 18 }}>
            🔗 Поделиться
          </h2>
          <span
            style={{
              color: "var(--color-text-tertiary)",
              fontSize: 13,
              flex: 1,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
            title={pageTitle}
          >
            {pageTitle || "Без названия"}
          </span>
          <button type="button" className="wl-btn wl-btn-ghost" onClick={onClose} title="Закрыть">
            ✕
          </button>
        </header>

        <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-secondary)" }}>
          Любой, у кого есть ссылка, сможет открыть страницу в режиме «только чтение». Авторизация не требуется.
        </p>

        <section
          style={{
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-md)",
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Название (например, «Для жюри»)"
              maxLength={80}
              style={{
                flex: 1,
                padding: "8px 10px",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-sm)",
                background: "var(--color-bg-primary)",
                color: "var(--color-text-primary)",
                fontSize: 13,
              }}
            />
            <select
              value={expiry}
              onChange={(e) => setExpiry(e.target.value as ExpiryPreset)}
              style={{
                padding: "8px 8px",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-sm)",
                background: "var(--color-bg-primary)",
                color: "var(--color-text-primary)",
                fontSize: 13,
              }}
              title="Срок действия"
            >
              {(Object.keys(EXPIRY_LABELS) as ExpiryPreset[]).map((k) => (
                <option key={k} value={k}>{EXPIRY_LABELS[k]}</option>
              ))}
            </select>
            <button
              type="button"
              className="wl-btn wl-btn-primary"
              onClick={onCreate}
              disabled={creating}
              style={{ fontSize: 13 }}
            >
              {creating ? "…" : "Создать ссылку"}
            </button>
          </div>
          {error && (
            <div className="wl-banner wl-banner-warning" style={{ fontSize: 12 }}>
              {error}
            </div>
          )}
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 6, overflow: "auto" }}>
          <h3 style={{ margin: "4px 0", fontSize: 13, color: "var(--color-text-tertiary)" }}>
            Существующие ссылки
          </h3>
          {links === null && (
            <div style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>Загрузка…</div>
          )}
          {links !== null && links.length === 0 && (
            <div style={{ fontSize: 13, color: "var(--color-text-tertiary)", padding: "6px 0" }}>
              Пока нет ни одной ссылки.
            </div>
          )}
          {links?.map((link) => {
            const url = buildShareUrl(link.token);
            const copied = justCopied === link.token;
            const inactiveReason = !link.active
              ? link.revokedAt
                ? "отозвана"
                : link.expiresAt && new Date(link.expiresAt).getTime() < Date.now()
                  ? "истекла"
                  : "неактивна"
              : null;
            return (
              <div
                key={link.id}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  border: "1px solid var(--color-border)",
                  borderRadius: "var(--radius-sm)",
                  padding: "8px 10px",
                  opacity: link.active ? 1 : 0.6,
                }}
              >
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ fontSize: 13, fontWeight: 500, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {link.name || "Ссылка без названия"}
                    {inactiveReason && (
                      <span style={{ marginLeft: 8, color: "var(--color-error)", fontWeight: 400, fontSize: 11 }}>
                        ({inactiveReason})
                      </span>
                    )}
                  </span>
                  {link.active && (
                    <button
                      type="button"
                      className="wl-btn wl-btn-secondary"
                      onClick={() => void copyAndFlash(url, link.token)}
                      style={{ fontSize: 11 }}
                    >
                      {copied ? "✓ Скопировано" : "📋 Копировать"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="wl-btn wl-btn-ghost"
                    onClick={() => void onRevoke(link.token)}
                    style={{ fontSize: 11, color: "var(--color-error)" }}
                    disabled={!link.active}
                    title="Отозвать ссылку"
                  >
                    🗑
                  </button>
                </div>
                <code
                  style={{
                    fontSize: 11,
                    color: "var(--color-text-tertiary)",
                    wordBreak: "break-all",
                    fontFamily: "var(--font-mono, monospace)",
                  }}
                >
                  {url}
                </code>
                <div style={{ fontSize: 11, color: "var(--color-text-tertiary)", display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span>Создана: {formatDate(link.createdAt)}</span>
                  {link.createdBy && <span>• {link.createdBy}</span>}
                  {link.expiresAt && <span>• истекает {formatDate(link.expiresAt)}</span>}
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}

function buildShareUrl(token: string): string {
  return `${globalThis.location.origin}/share/${encodeURIComponent(token)}`;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("ru-RU", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}
