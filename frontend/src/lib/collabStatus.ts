/**
 * Collab status state machine.
 *
 * Tracks Hocuspocus WebSocket status with a richer UX vocabulary than the raw
 * provider events:
 *
 *   connecting   — initial handshake, never connected before
 *   connected    — live, co-editing works
 *   reconnecting — was connected at least once, currently retrying
 *   offline      — reconnecting for "too long" (UI hint); still retrying
 *
 * The reducer is a pure function so it can be unit-tested without booting
 * React or a WebSocket provider.
 *
 * See ADR-011 (Phase 1) for the rationale.
 */

export type CollabStatus = "connecting" | "connected" | "reconnecting" | "offline";

export type CollabEvent =
  | { type: "provider"; status: "connecting" | "connected" | "disconnected" }
  | { type: "reset" };

export type CollabState = Readonly<{
  status: CollabStatus;
  /** Number of retries since the last successful connect. */
  attempts: number;
  /** Whether we have ever reached the "connected" state in this session. */
  everConnected: boolean;
  /** Timestamp (ms) of the most recent "connected" transition. */
  lastConnectedAt: number | null;
}>;

/**
 * Attempts threshold after which the status flips from "reconnecting" to "offline".
 * Picked empirically: Hocuspocus emits a `disconnected` for the initial drop and
 * another one after the first failed retry (~1–5s later). Two failed attempts is
 * a reliable "server really is down" signal without being jumpy on brief blips.
 */
export const OFFLINE_ATTEMPT_THRESHOLD = 2;

export const initialCollabState: CollabState = {
  status: "connecting",
  attempts: 0,
  everConnected: false,
  lastConnectedAt: null,
};

export function reduceCollabStatus(
  state: CollabState,
  event: CollabEvent,
  now: () => number = Date.now,
): CollabState {
  if (event.type === "reset") {
    return initialCollabState;
  }

  const providerStatus = event.status;

  if (providerStatus === "connected") {
    return {
      status: "connected",
      attempts: 0,
      everConnected: true,
      lastConnectedAt: now(),
    };
  }

  if (providerStatus === "connecting") {
    if (state.status === "connected") {
      return {
        ...state,
        status: state.everConnected ? "reconnecting" : "connecting",
      };
    }
    return state;
  }

  // disconnected
  const nextAttempts = state.attempts + 1;
  const baseStatus: CollabStatus = state.everConnected ? "reconnecting" : "connecting";
  const status: CollabStatus =
    state.everConnected && nextAttempts >= OFFLINE_ATTEMPT_THRESHOLD ? "offline" : baseStatus;

  return {
    ...state,
    status,
    attempts: nextAttempts,
  };
}

/** Human-readable label for the status line. */
export function collabStatusLabel(state: CollabState): string {
  switch (state.status) {
    case "connected":
      return "Collab онлайн";
    case "connecting":
      return "Подключение…";
    case "reconnecting":
      return state.attempts > 1
        ? `Переподключение… (попытка ${state.attempts})`
        : "Переподключение…";
    case "offline":
      return `Оффлайн — правки сохраняются локально${
        state.attempts > 0 ? ` (попытки ${state.attempts})` : ""
      }`;
  }
}

/** Colour token (Design Kit) for the indicator dot. */
export function collabStatusColor(status: CollabStatus): string {
  switch (status) {
    case "connected":
      return "var(--color-success)";
    case "connecting":
    case "reconnecting":
      return "var(--color-warning)";
    case "offline":
      return "var(--color-error)";
  }
}
