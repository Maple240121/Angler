import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_ATLAS_HASH, GAME_VERSION } from "@synergy/shared";
import { buildApp } from "./app.js";

const app = buildApp();

beforeAll(async () => {
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe("server economy endpoints", () => {
  it("bootstraps a player with authoritative hashes", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/bootstrap",
      headers: { "x-player-id": "test_player" }
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.world.atlasHash).toBe(DEFAULT_ATLAS_HASH);
    expect(body.player.saveHash).toMatch(/^save:/);
  });

  it("rejects mismatched atlas hash on a mutation", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/actions/fishing/start",
      headers: { "x-player-id": "test_player" },
      payload: {
        clientActionId: "client-action-bad-atlas",
        version: GAME_VERSION,
        atlasHash: "atlas:wrong"
      }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().ok).toBe(false);
  });

  it("starts the first fishing task at 30 seconds and replays idempotently", async () => {
    const first = await app.inject({
      method: "POST",
      url: "/actions/fishing/start",
      headers: { "x-player-id": "first_fishing_player" },
      payload: {
        clientActionId: "client-action-first-fish",
        version: GAME_VERSION,
        atlasHash: DEFAULT_ATLAS_HASH
      }
    });
    const replay = await app.inject({
      method: "POST",
      url: "/actions/fishing/start",
      headers: { "x-player-id": "first_fishing_player" },
      payload: {
        clientActionId: "client-action-first-fish",
        version: GAME_VERSION,
        atlasHash: DEFAULT_ATLAS_HASH
      }
    });

    expect(first.statusCode).toBe(200);
    expect(first.json().ok).toBe(true);
    expect(first.json().data.task.durationSeconds).toBe(30);
    expect(replay.json().resultHash).toBe(first.json().resultHash);
  });
});
