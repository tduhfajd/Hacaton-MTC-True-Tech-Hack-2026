import { useState } from "react";
import { useIdentity } from "../../hooks/useIdentity";
import { IdentityModal } from "./IdentityModal";

/**
 * Compact row shown in the sidebar footer: avatar (emoji or first letter
 * on the user's colour) + name + edit icon. Opens the IdentityModal on
 * click or keyboard activation.
 */
export function IdentityBadge() {
  const user = useIdentity();
  const [open, setOpen] = useState(false);
  const avatar = user.emoji ?? (user.name ? user.name[0]!.toUpperCase() : "?");

  return (
    <>
      <button
        type="button"
        className="wl-identity-badge"
        onClick={() => setOpen(true)}
        title="Изменить никнейм и цвет"
        aria-label={`Вы: ${user.name}. Нажмите, чтобы изменить профиль.`}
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
          ✎
        </span>
      </button>

      {open && <IdentityModal initial={user} onClose={() => setOpen(false)} />}
    </>
  );
}
