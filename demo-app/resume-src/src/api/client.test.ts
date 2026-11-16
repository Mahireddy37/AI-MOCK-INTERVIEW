import { afterEach, describe, expect, it, vi } from "vitest";

import { api, ApiError } from "./client";

describe("api client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("parses a successful JSON response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ai_provider: "openai", max_upload_size_mb: 10, supported_formats: [".pdf"] }), {
          status: 200,
        })
      )
    );

    const config = await api.getConfig();
    expect(config.ai_provider).toBe("openai");
  });

  it("throws an ApiError with the server detail message on failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "Session not found" }), { status: 404 }))
    );

    await expect(api.getSession("missing-id")).rejects.toMatchObject(
      new ApiError(404, "Session not found")
    );
  });

  it("handles a 204 No Content response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(api.deleteSession("abc")).resolves.toBeUndefined();
  });
});
