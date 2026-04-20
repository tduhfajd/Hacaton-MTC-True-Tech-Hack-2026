import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  IDENTITY_COLORS,
  IDENTITY_EMOJIS,
  __resetIdentityCacheForTests,
  clearCollabUser,
  getCollabUser,
  isDefaultIdentity,
  setCollabUser,
  subscribeIdentity,
} from "./collabIdentity";

describe("collabIdentity", () => {
  beforeEach(() => {
    localStorage.clear();
    __resetIdentityCacheForTests();
  });

  afterEach(() => {
    localStorage.clear();
    __resetIdentityCacheForTests();
  });

  it("generates a default identity with a valid colour and emoji when storage is empty", () => {
    const user = getCollabUser();
    expect(user.name).toMatch(/^Участник \d{4}$/);
    expect(IDENTITY_COLORS).toContain(user.color);
    expect(user.emoji).toBeTruthy();
    expect(IDENTITY_EMOJIS).toContain(user.emoji!);
    expect(isDefaultIdentity(user)).toBe(true);
  });

  it("persists the generated identity to localStorage so later reads are stable", () => {
    const first = getCollabUser();
    __resetIdentityCacheForTests();
    const second = getCollabUser();
    expect(second).toEqual(first);
  });

  it("restores an explicitly customised identity and marks it non-default", () => {
    const custom = { name: "Vadim", color: IDENTITY_COLORS[2]!, emoji: IDENTITY_EMOJIS[0]! };
    localStorage.setItem("wikilive-collab-user", JSON.stringify(custom));
    __resetIdentityCacheForTests();
    const user = getCollabUser();
    expect(user).toEqual(custom);
    expect(isDefaultIdentity(user)).toBe(false);
  });

  it("falls back to defaults when storage holds a non-palette colour", () => {
    localStorage.setItem(
      "wikilive-collab-user",
      JSON.stringify({ name: "Alice", color: "#ffffff", emoji: IDENTITY_EMOJIS[1]! })
    );
    __resetIdentityCacheForTests();
    const user = getCollabUser();
    expect(user.name).toBe("Alice");
    expect(IDENTITY_COLORS).toContain(user.color);
    expect(user.color).not.toBe("#ffffff");
  });

  it("setCollabUser persists the patch and notifies subscribers", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeIdentity(listener);
    const updated = setCollabUser({ name: "  Alex  ", color: IDENTITY_COLORS[3]! });
    expect(updated.name).toBe("Alex");
    expect(updated.color).toBe(IDENTITY_COLORS[3]);
    expect(listener).toHaveBeenCalledWith(updated);
    __resetIdentityCacheForTests();
    expect(getCollabUser().name).toBe("Alex");
    unsubscribe();
  });

  it("setCollabUser rejects empty name and regenerates a default instead", () => {
    const updated = setCollabUser({ name: "   " });
    expect(updated.name).toMatch(/^Участник \d{4}$/);
  });

  it("setCollabUser ignores a colour outside the palette and keeps the current one", () => {
    const before = getCollabUser();
    const updated = setCollabUser({ color: "#not-a-palette-colour" });
    expect(updated.color).toBe(before.color);
  });

  it("subscribeIdentity unsubscribe prevents further notifications", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeIdentity(listener);
    unsubscribe();
    setCollabUser({ name: "Noop" });
    expect(listener).not.toHaveBeenCalled();
  });

  it("clearCollabUser regenerates a default identity and notifies subscribers", () => {
    setCollabUser({ name: "Vadim", color: IDENTITY_COLORS[2]! });
    expect(isDefaultIdentity(getCollabUser())).toBe(false);

    const listener = vi.fn();
    const unsubscribe = subscribeIdentity(listener);
    const fresh = clearCollabUser();

    expect(isDefaultIdentity(fresh)).toBe(true);
    expect(fresh.name).toMatch(/^Участник \d{4}$/);
    expect(listener).toHaveBeenCalledWith(fresh);

    // Stored copy is the fresh default, not the previous custom one.
    __resetIdentityCacheForTests();
    const reloaded = getCollabUser();
    expect(reloaded.name).toBe(fresh.name);
    expect(reloaded.name).not.toBe("Vadim");

    unsubscribe();
  });
});
