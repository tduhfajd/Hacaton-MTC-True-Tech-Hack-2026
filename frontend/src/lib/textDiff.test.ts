import { describe, it, expect } from "vitest";
import { diffWords, type DiffPart } from "./textDiff";

describe("diffWords", () => {
  it("returns 'same' for identical strings", () => {
    const result = diffWords("hello world", "hello world");
    expect(result).toEqual([{ text: "hello world", type: "same" }]);
  });

  it("detects added words", () => {
    const result = diffWords("hello", "hello world");
    const types = result.map((r) => r.type);
    expect(types).toContain("add");
    const addedText = result
      .filter((r) => r.type === "add")
      .map((r) => r.text.trim())
      .join(" ");
    expect(addedText).toContain("world");
  });

  it("detects removed words", () => {
    const result = diffWords("hello world", "hello");
    const types = result.map((r) => r.type);
    expect(types).toContain("remove");
    const removedText = result
      .filter((r) => r.type === "remove")
      .map((r) => r.text.trim())
      .join(" ");
    expect(removedText).toContain("world");
  });

  it("handles empty strings", () => {
    const empty = diffWords("", "");
    expect(empty.length).toBeLessThanOrEqual(1);
    if (empty.length === 1) expect(empty[0].text).toBe("");

    const addAll = diffWords("", "new text");
    const addedText = addAll
      .filter((p) => p.type === "add")
      .map((p) => p.text.trim())
      .join(" ");
    expect(addedText).toContain("new");

    const removeAll = diffWords("old text", "");
    const removedText = removeAll
      .filter((p) => p.type === "remove")
      .map((p) => p.text.trim())
      .join(" ");
    expect(removedText).toContain("old");
  });

  it("handles replacement", () => {
    const result = diffWords("the cat sat", "the dog sat");
    const types = new Set(result.map((r) => r.type));
    expect(types).toContain("same");
    expect(types.has("add") || types.has("remove")).toBe(true);
  });

  it("preserves whitespace in parts", () => {
    const result = diffWords("a b c", "a b c");
    const joined = result.map((r) => r.text).join("");
    expect(joined).toBe("a b c");
  });
});
