import { describe, it, expect, vi, beforeEach } from "vitest";

const mockFetch = vi.fn();
globalThis.fetch = mockFetch;

describe("API module", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  describe("listPages", () => {
    it("returns page summaries from /api/pages", async () => {
      const pages = [
        { id: "1", title: "Page 1", updatedAt: "2026-01-01T00:00:00Z" },
      ];
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(pages),
      });

      const { listPages } = await import("./api");
      const result = await listPages();
      expect(result).toEqual(pages);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/pages"),
      );
    });
  });

  describe("savePage", () => {
    it("throws on conflict (409)", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 409,
        text: () => Promise.resolve("conflict"),
        json: () => Promise.resolve({ error: "conflict" }),
      });

      const { savePage } = await import("./api");
      await expect(
        savePage("id-1", "Title", "{}", 1, "author"),
      ).rejects.toThrow();
    });
  });

  describe("aiStatus", () => {
    it("returns { enabled: false } on non-OK response", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 503,
      });

      const { aiStatus } = await import("./api");
      const result = await aiStatus();
      expect(result).toEqual({ enabled: false });
    });

    it("returns parsed JSON on success", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ enabled: true }),
      });

      const { aiStatus } = await import("./api");
      const result = await aiStatus();
      expect(result).toEqual({ enabled: true });
    });
  });

  describe("searchPages", () => {
    it("encodes query parameter", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([]),
      });

      const { searchPages } = await import("./api");
      await searchPages("тест поиска");
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining(encodeURIComponent("тест поиска")),
      );
    });
  });

  describe("deletePage", () => {
    it("sends DELETE request", async () => {
      mockFetch.mockResolvedValueOnce({ ok: true });

      const { deletePage } = await import("./api");
      await deletePage("page-uuid");
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/pages/page-uuid"),
        expect.objectContaining({ method: "DELETE" }),
      );
    });

    it("throws on error response", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        text: () => Promise.resolve("Not Found"),
      });

      const { deletePage } = await import("./api");
      await expect(deletePage("bad-id")).rejects.toThrow("Not Found");
    });
  });
});
