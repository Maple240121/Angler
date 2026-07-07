import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { DEFAULT_ATLAS_HASH, GAME_VERSION } from "@synergy/shared";
import { buildApp } from "./app.js";

const require = createRequire(import.meta.url);
const packageJson = require("../package.json") as { scripts: Record<string, string> };

const app = buildApp();

beforeAll(async () => {
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe("server economy endpoints", () => {
  it("reports the active storage mode in health checks", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/health"
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().ok).toBe(true);
    expect(response.json().storage).toBe("memory");
  });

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
    expect(body.player.fishingTasks).toEqual([]);
    expect(body.player.progression.unlockedRodSlots).toBe(1);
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
    expect(first.json().data.task.slotId).toBe("slot_1");
    expect(first.json().data.task.mode).toBe("quick");
    expect(replay.json().resultHash).toBe(first.json().resultHash);
  });

  it("stores selected fishing mode and allows consumable purchases", async () => {
    const fishing = await app.inject({
      method: "POST",
      url: "/actions/fishing/start",
      headers: { "x-player-id": "mode_player" },
      payload: {
        clientActionId: "client-action-deep-fish",
        version: GAME_VERSION,
        atlasHash: DEFAULT_ATLAS_HASH,
        mode: "deep"
      }
    });
    const purchase = await app.inject({
      method: "POST",
      url: "/items/purchase",
      headers: { "x-player-id": "mode_player" },
      payload: {
        clientActionId: "client-action-buy-spicy-bait",
        version: GAME_VERSION,
        atlasHash: DEFAULT_ATLAS_HASH,
        itemId: "spicy_bait",
        quantity: 1
      }
    });

    expect(fishing.statusCode).toBe(200);
    expect(fishing.json().ok).toBe(true);
    expect(fishing.json().data.task.mode).toBe("deep");
    expect(purchase.statusCode).toBe(200);
    expect(purchase.json().ok).toBe(true);
    expect(purchase.json().data.player.inventory.some((stack: { itemId: string }) => stack.itemId === "spicy_bait")).toBe(true);
  });

  it("rejects locked fishing slots until they are unlocked", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/actions/fishing/start",
      headers: { "x-player-id": "slot_player" },
      payload: {
        clientActionId: "client-action-slot-2",
        version: GAME_VERSION,
        atlasHash: DEFAULT_ATLAS_HASH,
        slotId: "slot_2"
      }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().ok).toBe(false);
    expect(response.json().message).toBe("竿位未解锁");
  });

  it("returns sellable market rows with price history after a sale", async () => {
    const playerId = "market_history_player";
    await app.inject({
      method: "GET",
      url: "/bootstrap",
      headers: { "x-player-id": playerId }
    });
    const steal = await app.inject({
      method: "POST",
      url: "/plots/steal",
      headers: { "x-player-id": playerId },
      payload: {
        clientActionId: "client-action-steal-for-market",
        version: GAME_VERSION,
        atlasHash: DEFAULT_ATLAS_HASH,
        targetPlayerId: "friend_pepper",
        plotId: "plot_1"
      }
    });
    const stolen = steal.json().data.stolen;
    const response = await app.inject({
      method: "POST",
      url: "/market/sell",
      headers: { "x-player-id": playerId },
      payload: {
        clientActionId: "client-action-market-history",
        version: GAME_VERSION,
        atlasHash: DEFAULT_ATLAS_HASH,
        itemId: stolen.itemId,
        quality: stolen.quality,
        qualityScore: stolen.qualityScore,
        affixId: stolen.affixId,
        quantity: 1
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().ok).toBe(true);
    expect(response.json().data.market).toHaveLength(60);
    expect(response.json().data.market.every((entry: { quality: string }) => entry.quality === "common")).toBe(true);
    const price = response.json().data.market.find((entry: { itemId: string; quality: string }) => entry.itemId === stolen.itemId && entry.quality === "common");
    expect(price.recentPrices.length).toBeGreaterThanOrEqual(1);
    expect(price.recentPrices.length).toBeLessThanOrEqual(3);
  });

  it("keeps server startup scripts guarded by shared dist build", () => {
    expect(packageJson.scripts.predev).toContain("npm run build -w @synergy/shared");
    expect(packageJson.scripts.prestart).toContain("npm run build -w @synergy/shared");
  });

  it("emits bootstrap over websocket sync", async () => {
    let ws: Awaited<ReturnType<typeof app.injectWS>> | undefined;
    const messagePromise = new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("timed out waiting for websocket bootstrap")), 1000);
      app
        .injectWS("/sync?playerId=ws_player", undefined, {
          onInit(client) {
            ws = client;
            client.once("message", (data: { toString(): string }) => {
              clearTimeout(timeout);
              resolve(data.toString());
            });
          }
        })
        .then((client) => {
          ws ??= client;
        })
        .catch((error: unknown) => {
          clearTimeout(timeout);
          reject(error);
        });
    });
    const message = await messagePromise;
    ws?.close();

    const body = JSON.parse(message) as { type: string; payload?: { player?: { public?: { id: string } } } };
    expect(body.type).toBe("bootstrap");
    expect(body.payload?.player?.public?.id).toBe("ws_player");
  });
});
