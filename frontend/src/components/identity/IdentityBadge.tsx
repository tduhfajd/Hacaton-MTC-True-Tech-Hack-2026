import { useEffect, useRef, useState } from "react";
import { useIdentity } from "../../hooks/useIdentity";
import { clearCollabUser } from "../../lib/collabIdentity";
import { IdentityModal } from "./IdentityModal";

/**
 * Onboarding-seen flag owned by App.tsx. Duplicated here because "Выйти"
 * must clear it so the required IdentityModal reopens for the fresh default
 * identity (App's useEffect watches `[identity]` and will re-fire once
 * `clearCollabUser()` emits its change event).
 */
const ONBOARDING_SEEN_KEY = "wl-identity-onboarding-seen";

/**
 * Sidebar-footer identity chip with a dropdown menu.
 *
 * Click anywhere on the chip opens a two-item menu:
 *   - "Изменить профиль" — opens the IdentityModal for nickname/color/emoji edits
 *   - "Выйти"            — resets the local identity and the onboarding flag,
 *                          which causes App.tsx to re-open the login modal.
 *
 * There is no server-side session; this is purely a local-storage reset.
 */
export function IdentityBadge() {
  const user = useIdentity();
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const avatar = user.emoji ?? (user.name ? user.name[0]!.toUpperCase() : "?");

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    globalThis.addEventListener("pointerdown", onPointerDown);
    globalThis.addEventListener("keydown", onKey);
    return () => {
      globalThis.removeEventListener("pointerdown", onPointerDown);
      globalThis.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const handleEditProfile = () => {
    setMenuOpen(false);
    setModalOpen(true);
  };

  const handleLogout = () => {
    setMenuOpen(false);
    try {
      localStorage.removeItem(ONBOARDING_SEEN_KEY);
    } catch {
      /* private mode — ignore, login modal may not auto-open but identity still resets */
    }
    clearCollabUser();
  };

  return (
    <>
      <div ref={wrapperRef} className="wl-identity-wrapper">
        <button
          type="button"
          className="wl-identity-badge"
          onClick={() => setMenuOpen((v) => !v)}
          title="Профиль"
          aria-label={`Вы: ${user.name}. Нажмите, чтобы открыть меню профиля.`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
        >
          <span
            className="wl-identity-avatar"
            aria-hidden
            style={{ background: user.color }}
          >
            {avatar}
          </span>
          <span className="wl-identity-name">{user.name}</span>
          <span className="wl-identity-edit" aria-hidden>
            ▾
          </span>
        </button>

        {menuOpen && (
          <div className="wl-identity-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              className="wl-identity-menu-item"
              onClick={handleEditProfile}
            >
              <span aria-hidden>✎</span>
              <span>Изменить профиль</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="wl-identity-menu-item wl-identity-menu-item-danger"
              onClick={handleLogout}
            >
              <span aria-hidden>⎋</span>
              <span>Выйти</span>
            </button>
          </div>
        )}
      </div>

      {modalOpen && <IdentityModal initial={user} onClose={() => setModalOpen(false)} />}
    </>
  );
}
