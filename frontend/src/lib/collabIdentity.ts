const COLORS = ["#2563eb", "#db2777", "#16a34a", "#ca8a04", "#9333ea", "#0d9488", "#ea580c"];

const STORAGE_KEY = "wikilive-collab-user";

export type CollabUser = {
  name: string;
  color: string;
};

export function getCollabUser(): CollabUser {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as CollabUser;
      if (p?.name && p?.color) return p;
    }
  } catch {
    /* ignore */
  }
  const color = COLORS[Math.floor(Math.random() * COLORS.length)] ?? "#2563eb";
  const name = `Участник ${Math.floor(1000 + Math.random() * 9000)}`;
  const u: CollabUser = { name, color };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(u));
  } catch {
    /* ignore */
  }
  return u;
}
