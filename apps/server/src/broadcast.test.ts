import { afterEach, describe, expect, it, vi } from "vitest";
import type { FeedMessage } from "@synergy/shared";
import { templateBroadcastAdapter } from "./broadcast.js";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
});

describe("templateBroadcastAdapter", () => {
  it("uses DeepSeek V4 Flash by default for rare world events", async () => {
    process.env.DEEPSEEK_API_KEY = "test-key";
    delete process.env.DEEPSEEK_MODEL;
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe("deepseek-v4-flash");
      return new Response(JSON.stringify({ choices: [{ message: { content: "新版播报" } }] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const event: FeedMessage = {
      id: "world-test",
      scope: "world",
      kind: "fishing",
      text: "原始播报",
      createdAt: new Date().toISOString(),
      actorId: "player",
      severity: "rare"
    };

    await expect(templateBroadcastAdapter.render(event)).resolves.toMatchObject({ text: "新版播报" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
