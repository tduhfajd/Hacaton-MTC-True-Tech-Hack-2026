import { describe, it, expect, vi, beforeEach } from "vitest";

describe("collabWebSocketUrl", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it("uses explicit VITE_COLLAB_URL when set", async () => {
    vi.stubEnv("VITE_COLLAB_URL", "ws://custom:9999/");
    const { collabWebSocketUrl } = await import("./collabUrl");
    expect(collabWebSocketUrl()).toBe("ws://custom:9999");
  });

  it("strips trailing slash from explicit URL", async () => {
    vi.stubEnv("VITE_COLLAB_URL", "wss://example.com/collab/");
    const { collabWebSocketUrl } = await import("./collabUrl");
    expect(collabWebSocketUrl()).toBe("wss://example.com/collab");
  });

  it("builds ws:// URL from window location for http", async () => {
    vi.stubEnv("VITE_COLLAB_URL", "");
    const origLocation = globalThis.location;
    Object.defineProperty(globalThis, "location", {
      value: { protocol: "http:", host: "localhost:3000" },
      writable: true,
      configurable: true,
    });
    const { collabWebSocketUrl } = await import("./collabUrl");
    const url = collabWebSocketUrl();
    expect(url).toBe("ws://localhost:3000/collab/");
    Object.defineProperty(globalThis, "location", {
      value: origLocation,
      writable: true,
      configurable: true,
    });
  });

  it("builds wss:// URL for https", async () => {
    vi.stubEnv("VITE_COLLAB_URL", "");
    const origLocation = globalThis.location;
    Object.defineProperty(globalThis, "location", {
      value: { protocol: "https:", host: "wiki.example.com" },
      writable: true,
      configurable: true,
    });
    const { collabWebSocketUrl } = await import("./collabUrl");
    const url = collabWebSocketUrl();
    expect(url).toBe("wss://wiki.example.com/collab/");
    Object.defineProperty(globalThis, "location", {
      value: origLocation,
      writable: true,
      configurable: true,
    });
  });
});
