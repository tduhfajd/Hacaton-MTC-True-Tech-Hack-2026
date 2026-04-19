import { useEffect, useRef, useState } from "react";
import {
  type CollabUser,
  IDENTITY_COLORS,
  IDENTITY_EMOJIS,
  setCollabUser,
} from "../../lib/collabIdentity";
import { resetOnboardingTour } from "../onboarding/OnboardingTour";

type Props = Readonly<{
  initial: CollabUser;
  onClose: () => void;
  /** If `true`, pressing "Отмена" is disabled — used for the first-run onboarding. */
  required?: boolean;
}>;

/**
 * Modal that lets the current user pick a display name, colour and emoji
 * avatar. Values are persisted to the shared identity module, which
 * fan-outs the change to the Y.js awareness layer, REST `author` field
 * and any other open WikiLive tab.
 */
export function IdentityModal({ initial, onClose, required = false }: Props) {
  const [name, setName] = useState(initial.name);
  const [color, setColor] = useState(initial.color);
  const [emoji, setEmoji] = useState<string | undefined>(initial.emoji);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !required) onClose();
    };
    globalThis.addEventListener("keydown", onKey);
    return () => globalThis.removeEventListener("keydown", onKey);
  }, [onClose, required]);

  const trimmed = name.trim();
  const canSave = trimmed.length >= 1 && trimmed.length <= 32;

  const submit = () => {
    if (!canSave) return;
    setCollabUser({ name: trimmed, color, emoji });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wl-identity-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !required) onClose();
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
          width: "min(420px, 100%)",
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            aria-hidden
            style={{
              width: 48,
              height: 48,
              borderRadius: "50%",
              background: color,
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 22,
              flexShrink: 0,
            }}
          >
            {emoji ?? (trimmed ? trimmed[0]!.toUpperCase() : "?")}
          </div>
          <div>
            <h2 id="wl-identity-title" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
              Как вас зовут?
            </h2>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--color-text-tertiary)" }}>
              Имя и цвет увидят соавторы в курсорах, комментариях и истории версий.
            </p>
          </div>
        </div>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-secondary)" }}>
            Никнейм
          </span>
          <input
            ref={inputRef}
            type="text"
            maxLength={32}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && canSave) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Например, Вадим"
            className="wl-input"
            style={{
              padding: "8px 10px",
              fontSize: 14,
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--color-border)",
              background: "var(--color-bg-secondary)",
              color: "var(--color-text-primary)",
            }}
          />
          <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>
            1–32 символа. Сохраняется только в этом браузере.
          </span>
        </label>

        <div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "var(--color-text-secondary)",
              marginBottom: 6,
            }}
          >
            Цвет курсора
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {IDENTITY_COLORS.map((c) => {
              const selected = c === color;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-pressed={selected}
                  aria-label={`Выбрать цвет ${c}`}
                  title={c}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: "50%",
                    background: c,
                    border: selected
                      ? "2px solid var(--color-text-primary)"
                      : "2px solid transparent",
                    boxShadow: selected ? "0 0 0 2px var(--color-bg-primary)" : "none",
                    cursor: "pointer",
                    padding: 0,
                  }}
                />
              );
            })}
          </div>
        </div>

        <div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "var(--color-text-secondary)",
              marginBottom: 6,
            }}
          >
            Аватар
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {IDENTITY_EMOJIS.map((e) => {
              const selected = e === emoji;
              return (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEmoji(e)}
                  aria-pressed={selected}
                  aria-label={`Выбрать эмодзи ${e}`}
                  style={{
                    width: 32,
                    height: 32,
                    fontSize: 18,
                    lineHeight: 1,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: "var(--radius-md)",
                    border: selected
                      ? "1px solid var(--color-accent)"
                      : "1px solid transparent",
                    background: selected ? "var(--color-bg-secondary)" : "transparent",
                    cursor: "pointer",
                  }}
                >
                  {e}
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            marginTop: 4,
          }}
        >
          {!required ? (
            <button
              type="button"
              onClick={() => {
                resetOnboardingTour();
                onClose();
              }}
              title="Показать обзорный тур по интерфейсу"
              style={{
                background: "transparent",
                border: "none",
                padding: 0,
                color: "var(--color-accent)",
                fontSize: 12,
                cursor: "pointer",
                textDecoration: "underline",
              }}
            >
              Показать тур ещё раз
            </button>
          ) : (
            <span />
          )}
          <div style={{ display: "flex", gap: 8 }}>
            {!required && (
              <button type="button" className="wl-btn wl-btn-ghost" onClick={onClose}>
                Отмена
              </button>
            )}
            <button
              type="button"
              className="wl-btn wl-btn-primary"
              disabled={!canSave}
              onClick={submit}
            >
              Сохранить
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
