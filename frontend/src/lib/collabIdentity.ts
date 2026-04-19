/**
 * WikiLive identity module.
 *
 * Single source of truth for "who is editing right now".
 * Used by:
 *   - Y.js awareness (remote cursors / peers in header)
 *   - REST API: `author` field on savePage / createComment / createVersion
 *   - UI IdentityBadge in the sidebar footer
 *
 * Persistence: localStorage key `wikilive-collab-user`.
 * Change propagation: a synthetic `wikilive-identity-changed` DOM event
 * + the native `storage` event so multiple tabs stay in sync.
 *
 * The legacy shape `{ name, color }` was extended with an optional
 * `emoji` avatar. Older stored records are upgraded transparently.
 */

export const IDENTITY_COLORS: readonly string[] = [
  "#2563eb", // blue
  "#db2777", // pink
  "#16a34a", // green
  "#ca8a04", // amber
  "#9333ea", // purple
  "#0d9488", // teal
  "#ea580c", // orange
  "#dc2626", // red
  "#4f46e5", // indigo
  "#0ea5e9", // sky
];

export const IDENTITY_EMOJIS: readonly string[] = [
  "🦊", "🐼", "🐙", "🦉", "🐢", "🦁", "🐨", "🦄",
  "🚀", "⚡", "🌟", "🎨", "🎯", "📚", "🧠", "☕",
];

const STORAGE_KEY = "wikilive-collab-user";
const CHANGE_EVENT = "wikilive-identity-changed";
const DEFAULT_NAME_PREFIX = "Участник ";

export type CollabUser = {
  name: string;
  color: string;
  emoji?: string;
};

function pickRandom<T>(items: readonly T[]): T {
  const idx = Math.floor(Math.random() * items.length);
  return items[idx] ?? items[0]!;
}

function generateDefault(): CollabUser {
  return {
    name: `${DEFAULT_NAME_PREFIX}${Math.floor(1000 + Math.random() * 9000)}`,
    color: pickRandom(IDENTITY_COLORS),
    emoji: pickRandom(IDENTITY_EMOJIS),
  };
}

function readStored(): CollabUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CollabUser>;
    if (!parsed?.name || !parsed?.color) return null;
    return {
      name: String(parsed.name).slice(0, 32).trim() || `${DEFAULT_NAME_PREFIX}?`,
      color: IDENTITY_COLORS.includes(parsed.color) ? parsed.color : pickRandom(IDENTITY_COLORS),
      emoji: parsed.emoji && IDENTITY_EMOJIS.includes(parsed.emoji) ? parsed.emoji : pickRandom(IDENTITY_EMOJIS),
    };
  } catch {
    return null;
  }
}

function writeStored(user: CollabUser): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  } catch {
    /* quota / private mode — ignore, identity lives in memory for this session */
  }
}

let cached: CollabUser | null = null;

export function getCollabUser(): CollabUser {
  if (cached) return cached;
  const stored = readStored();
  if (stored) {
    cached = stored;
    return stored;
  }
  const fresh = generateDefault();
  writeStored(fresh);
  cached = fresh;
  return fresh;
}

/**
 * Whether the current identity is still a system-generated default
 * ("Участник 4242" + random color/emoji), i.e. user has not personalised yet.
 * Useful for showing a one-time onboarding prompt.
 */
export function isDefaultIdentity(user: CollabUser = getCollabUser()): boolean {
  return user.name.startsWith(DEFAULT_NAME_PREFIX);
}

/**
 * Persist a new identity (or a patch on top of the current one) and notify
 * all subscribers in this tab and any other WikiLive tabs open in the browser.
 * Empty / whitespace-only name falls back to a fresh default to avoid
 * invisible authors in the UI.
 */
export function setCollabUser(patch: Partial<CollabUser>): CollabUser {
  const current = getCollabUser();
  const name = (patch.name ?? current.name).trim().slice(0, 32);
  const color = IDENTITY_COLORS.includes(patch.color ?? "") ? patch.color! : current.color;
  const emoji = IDENTITY_EMOJIS.includes(patch.emoji ?? "") ? patch.emoji : current.emoji;
  const next: CollabUser = {
    name: name || generateDefault().name,
    color,
    ...(emoji ? { emoji } : {}),
  };
  cached = next;
  writeStored(next);
  try {
    globalThis.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
  } catch {
    /* non-browser env (tests without jsdom) */
  }
  return next;
}

type IdentityListener = (user: CollabUser) => void;

/**
 * Subscribe to identity changes. The listener is invoked synchronously
 * whenever `setCollabUser` runs in this tab, or when another tab mutates
 * the underlying localStorage key (via the native `storage` event).
 */
export function subscribeIdentity(listener: IdentityListener): () => void {
  const onCustom = (ev: Event) => {
    const detail = (ev as CustomEvent<CollabUser>).detail;
    if (detail) listener(detail);
  };
  const onStorage = (ev: StorageEvent) => {
    if (ev.key !== STORAGE_KEY) return;
    cached = null;
    listener(getCollabUser());
  };
  globalThis.addEventListener(CHANGE_EVENT, onCustom);
  globalThis.addEventListener("storage", onStorage);
  return () => {
    globalThis.removeEventListener(CHANGE_EVENT, onCustom);
    globalThis.removeEventListener("storage", onStorage);
  };
}

/** Testing helper — resets the in-memory cache (not exported for production use). */
export function __resetIdentityCacheForTests(): void {
  cached = null;
}
