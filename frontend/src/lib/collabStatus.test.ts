import { describe, expect, it } from "vitest";
import {
  OFFLINE_ATTEMPT_THRESHOLD,
  collabStatusColor,
  collabStatusLabel,
  initialCollabState,
  reduceCollabStatus,
  type CollabState,
} from "./collabStatus";

const FROZEN_NOW = 1_700_000_000_000;
const frozenNow = () => FROZEN_NOW;

describe("reduceCollabStatus", () => {
  it("starts in connecting / 0 attempts", () => {
    expect(initialCollabState.status).toBe("connecting");
    expect(initialCollabState.attempts).toBe(0);
    expect(initialCollabState.everConnected).toBe(false);
    expect(initialCollabState.lastConnectedAt).toBeNull();
  });

  it("transitions to connected on first handshake and stamps lastConnectedAt", () => {
    const next = reduceCollabStatus(
      initialCollabState,
      { type: "provider", status: "connected" },
      frozenNow,
    );
    expect(next.status).toBe("connected");
    expect(next.attempts).toBe(0);
    expect(next.everConnected).toBe(true);
    expect(next.lastConnectedAt).toBe(FROZEN_NOW);
  });

  it("stays in connecting on disconnected when never connected", () => {
    const next = reduceCollabStatus(
      initialCollabState,
      { type: "provider", status: "disconnected" },
      frozenNow,
    );
    expect(next.status).toBe("connecting");
    expect(next.attempts).toBe(1);
    expect(next.everConnected).toBe(false);
  });

  it("transitions connected → reconnecting on first disconnect", () => {
    const connected = reduceCollabStatus(
      initialCollabState,
      { type: "provider", status: "connected" },
      frozenNow,
    );
    const dropped = reduceCollabStatus(
      connected,
      { type: "provider", status: "disconnected" },
      frozenNow,
    );
    expect(dropped.status).toBe("reconnecting");
    expect(dropped.attempts).toBe(1);
    expect(dropped.everConnected).toBe(true);
    expect(dropped.lastConnectedAt).toBe(FROZEN_NOW);
  });

  it("flips to offline after OFFLINE_ATTEMPT_THRESHOLD consecutive disconnects", () => {
    let state: CollabState = reduceCollabStatus(
      initialCollabState,
      { type: "provider", status: "connected" },
      frozenNow,
    );
    for (let i = 0; i < OFFLINE_ATTEMPT_THRESHOLD - 1; i++) {
      state = reduceCollabStatus(
        state,
        { type: "provider", status: "disconnected" },
        frozenNow,
      );
      expect(state.status).toBe("reconnecting");
      expect(state.attempts).toBe(i + 1);
    }
    state = reduceCollabStatus(
      state,
      { type: "provider", status: "disconnected" },
      frozenNow,
    );
    expect(state.status).toBe("offline");
    expect(state.attempts).toBe(OFFLINE_ATTEMPT_THRESHOLD);
  });

  it("stays offline across subsequent disconnects, attempts keep counting", () => {
    let state: CollabState = reduceCollabStatus(
      initialCollabState,
      { type: "provider", status: "connected" },
      frozenNow,
    );
    for (let i = 0; i < OFFLINE_ATTEMPT_THRESHOLD + 3; i++) {
      state = reduceCollabStatus(
        state,
        { type: "provider", status: "disconnected" },
        frozenNow,
      );
    }
    expect(state.status).toBe("offline");
    expect(state.attempts).toBe(OFFLINE_ATTEMPT_THRESHOLD + 3);
  });

  it("recovers from offline back to connected and clears attempts", () => {
    let state: CollabState = reduceCollabStatus(
      initialCollabState,
      { type: "provider", status: "connected" },
      frozenNow,
    );
    for (let i = 0; i < 5; i++) {
      state = reduceCollabStatus(
        state,
        { type: "provider", status: "disconnected" },
        frozenNow,
      );
    }
    expect(state.status).toBe("offline");

    const recovered = reduceCollabStatus(
      state,
      { type: "provider", status: "connected" },
      frozenNow,
    );
    expect(recovered.status).toBe("connected");
    expect(recovered.attempts).toBe(0);
    expect(recovered.everConnected).toBe(true);
  });

  it("connecting event after connected downgrades to reconnecting", () => {
    const connected = reduceCollabStatus(
      initialCollabState,
      { type: "provider", status: "connected" },
      frozenNow,
    );
    const next = reduceCollabStatus(
      connected,
      { type: "provider", status: "connecting" },
      frozenNow,
    );
    expect(next.status).toBe("reconnecting");
    expect(next.attempts).toBe(0);
  });

  it("connecting event before first connect is a no-op", () => {
    const next = reduceCollabStatus(
      initialCollabState,
      { type: "provider", status: "connecting" },
      frozenNow,
    );
    expect(next).toEqual(initialCollabState);
  });

  it("reset returns to initial", () => {
    const connected = reduceCollabStatus(
      initialCollabState,
      { type: "provider", status: "connected" },
      frozenNow,
    );
    const reset = reduceCollabStatus(connected, { type: "reset" }, frozenNow);
    expect(reset).toEqual(initialCollabState);
  });
});

describe("collabStatusLabel", () => {
  it("uses attempt count when reconnecting more than once", () => {
    expect(
      collabStatusLabel({ ...initialCollabState, status: "reconnecting", attempts: 3 }),
    ).toBe("Переподключение… (попытка 3)");
    expect(
      collabStatusLabel({ ...initialCollabState, status: "reconnecting", attempts: 1 }),
    ).toBe("Переподключение…");
  });

  it("signals local-only editing when offline", () => {
    const label = collabStatusLabel({ ...initialCollabState, status: "offline", attempts: 5 });
    expect(label).toContain("Оффлайн");
    expect(label).toContain("локально");
  });
});

describe("collabStatusColor", () => {
  it("maps states to design-kit tokens", () => {
    expect(collabStatusColor("connected")).toBe("var(--color-success)");
    expect(collabStatusColor("connecting")).toBe("var(--color-warning)");
    expect(collabStatusColor("reconnecting")).toBe("var(--color-warning)");
    expect(collabStatusColor("offline")).toBe("var(--color-error)");
  });
});
