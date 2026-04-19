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

  describe("share links", () => {
    it("listShareLinks GETs /api/pages/:id/shares", async () => {
      const rows = [
        {
          id: "l1",
          pageId: "p1",
          token: "tok1",
          name: null,
          createdBy: null,
          createdAt: "2026-01-01T00:00:00Z",
          expiresAt: null,
          revokedAt: null,
          active: true,
        },
      ];
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(rows),
      });
      const { listShareLinks } = await import("./api");
      const res = await listShareLinks("p1");
      expect(res).toEqual(rows);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/pages/p1/shares"),
      );
    });

    it("listShareLinks throws on error", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        text: () => Promise.resolve("boom"),
      });
      const { listShareLinks } = await import("./api");
      await expect(listShareLinks("p1")).rejects.toThrow("boom");
    });

    it("createShareLink POSTs JSON body", async () => {
      const created = {
        id: "l1",
        pageId: "p1",
        token: "new-tok",
        name: "Jury",
        createdBy: "Alice",
        createdAt: "2026-01-01T00:00:00Z",
        expiresAt: null,
        revokedAt: null,
        active: true,
      };
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(created),
      });
      const { createShareLink } = await import("./api");
      const res = await createShareLink("p1", {
        name: "Jury",
        createdBy: "Alice",
        expiresAt: null,
      });
      expect(res).toEqual(created);
      const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(url).toContain("/api/pages/p1/shares");
      expect(init.method).toBe("POST");
      const headers = init.headers as Record<string, string>;
      expect(headers["Content-Type"]).toBe("application/json");
      expect(JSON.parse(init.body as string)).toEqual({
        name: "Jury",
        createdBy: "Alice",
        expiresAt: null,
      });
    });

    it("revokeShareLink sends DELETE to /shares/:token", async () => {
      mockFetch.mockResolvedValueOnce({ ok: true });
      const { revokeShareLink } = await import("./api");
      await revokeShareLink("p1", "tok-xyz");
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/pages/p1/shares/tok-xyz"),
        expect.objectContaining({ method: "DELETE" }),
      );
    });

    it("revokeShareLink throws on non-OK", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        text: () => Promise.resolve("nope"),
      });
      const { revokeShareLink } = await import("./api");
      await expect(revokeShareLink("p1", "tok")).rejects.toThrow("nope");
    });

    it("resolveShareToken returns {ok:true, page} on 200", async () => {
      const page = {
        pageId: "p1",
        title: "Hello",
        icon: null,
        coverType: null,
        coverValue: null,
        content: "{}",
        revision: 1,
        updatedAt: "2026-01-01T00:00:00Z",
        sharedBy: "Alice",
        shareName: null,
        sharedAt: "2026-01-01T00:00:00Z",
        expiresAt: null,
      };
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(page),
      });
      const { resolveShareToken } = await import("./api");
      const res = await resolveShareToken("tok");
      expect(res).toEqual({ ok: true, page });
    });

    it("resolveShareToken returns {ok:false, status:404} for unknown token", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: () => Promise.resolve("not found"),
      });
      const { resolveShareToken } = await import("./api");
      const res = await resolveShareToken("missing");
      expect(res).toEqual({ ok: false, status: 404, message: "not found" });
    });

    it("resolveShareToken returns {ok:false, status:410} for revoked/expired", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 410,
        text: () => Promise.resolve("gone"),
      });
      const { resolveShareToken } = await import("./api");
      const res = await resolveShareToken("revoked");
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.status).toBe(410);
      }
    });

    it("resolveShareToken throws on unexpected 500", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: () => Promise.resolve("server error"),
      });
      const { resolveShareToken } = await import("./api");
      await expect(resolveShareToken("tok")).rejects.toThrow("server error");
    });

    it("resolveShareToken url-encodes the token", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            pageId: "p1",
            title: "t",
            icon: null,
            coverType: null,
            coverValue: null,
            content: "{}",
            revision: 1,
            updatedAt: "2026-01-01T00:00:00Z",
            sharedBy: null,
            shareName: null,
            sharedAt: "2026-01-01T00:00:00Z",
            expiresAt: null,
          }),
      });
      const { resolveShareToken } = await import("./api");
      await resolveShareToken("a/b+c");
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/share/a%2Fb%2Bc"),
      );
    });
  });
});
