/**
 * WebSocket URL для Hocuspocus.
 * По умолчанию: тот же host, порт 1234 (см. docker-compose).
 * Переопределение: `VITE_COLLAB_URL=ws://127.0.0.1:1234`
 */
export function collabWebSocketUrl(): string {
  const explicit = import.meta.env.VITE_COLLAB_URL as string | undefined;
  if (explicit) {
    return explicit.replace(/\/$/, "");
  }
  const ws = typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";
  const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
  const port = (import.meta.env.VITE_COLLAB_PORT as string | undefined) || "1234";
  return `${ws}//${host}:${port}`;
}
