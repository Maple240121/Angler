import { describe, expect, it } from "vitest";
import type { ActionResponse } from "@synergy/shared";
import { MemoryGameRepository } from "./repository.js";

describe("MemoryGameRepository", () => {
  it("persists idempotent action responses", async () => {
    const repository = new MemoryGameRepository();
    const response: ActionResponse<unknown> = {
      ok: true,
      message: "ok",
      serverRevision: 1,
      atlasHash: "atlas:test",
      resultHash: "result:test"
    };

    await repository.saveActionResult("player_a", "client_action_a", response);

    expect(await repository.loadActionResult("player_a", "client_action_a")).toEqual(response);
    expect(await repository.loadActionResult("player_a", "missing")).toBeUndefined();
  });
});
