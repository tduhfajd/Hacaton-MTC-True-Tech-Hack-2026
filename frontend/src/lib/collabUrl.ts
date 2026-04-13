/**
 * WebSocket URL для Hocuspocus.
 * По умолчанию: тот же origin, путь `/collab/`.
 * Это позволяет ходить через reverse proxy без отдельного внешнего порта.
 * Переопределение: `VITE_COLLAB_URL=ws://127.0.0.1:1234`
 */
export function collabWebSocketUrl(): string {
  const explicit = import.meta.env.VITE_COLLAB_URL as string | undefined;
  if (explicit) {
    return explicit.replace(/\/$/, "");
  }
  const ws = typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";
  const host = typeof window !== "undefined" ? window.location.host : "localhost:3000";
  return `${ws}//${host}/collab/`;
}
