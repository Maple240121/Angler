import { describe, expect, it } from "vitest";
import { appReducer, initialAppState, makeFeedMessage } from "./appState";
import type { ActionResponse, WorldSnapshot } from "@synergy/shared";

describe("appReducer", () => {
  it("keeps websocket close/error state centralized", () => {
    const offline = appReducer(initialAppState, { type: "SYNC", sync: "offline", message: "离线" });
    const syncing = appReducer(offline, { type: "SYNC", sync: "syncing", message: "重连中", pendingActions: 2 });
    expect(syncing.sync).toBe("syncing");
    expect(syncing.pendingActions).toBe(2);
    expect(syncing.toast.message).toBe("重连中");
  });

  it("applies action result without requiring a bootstrap snapshot", () => {
    const world = { market: [] } as unknown as WorldSnapshot;
    const state = { ...initialAppState, world };
    const result: ActionResponse<unknown> = {
      ok: true,
      message: "出售成功",
      serverRevision: 2,
      atlasHash: "atlas:test",
      resultHash: "result:test",
      data: { market: [{ itemId: "river_sardine", quality: "common", basePrice: 14, price: 12, supplyDemandEMA: 1, deltaPercent: -14, trend: "down", recentPrices: [12], signedMarketPrice: "price:test" }] }
    };
    const next = appReducer(state, {
      type: "ACTION_RESULT",
      result,
      message: makeFeedMessage({ scope: "personal", kind: "market", text: "出售成功", severity: "success" })
    });
    expect(next.world?.market).toHaveLength(1);
    expect(next.personalFeed[0].text).toBe("出售成功");
  });
});
