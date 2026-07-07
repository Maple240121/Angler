import { describe, expect, it, vi } from "vitest";
import type { WorldSnapshot } from "@synergy/shared";

const mocks = vi.hoisted(() => {
  let pendingActions: Array<{ id: string; path: string; payload: Record<string, unknown>; createdAt: string }> = [];
  return {
    postAction: vi.fn(),
    removePendingAction: vi.fn(async (id: string) => {
      pendingActions = pendingActions.filter((action) => action.id !== id);
    }),
    listPendingActions: vi.fn(async () => pendingActions),
    setPendingActions(actions: Array<{ id: string; path: string; payload: Record<string, unknown>; createdAt: string }>) {
      pendingActions = actions;
    }
  };
});

vi.mock("./api", () => ({
  bootstrap: vi.fn(),
  createSyncClient: vi.fn(),
  getPlayerId: vi.fn(() => "player-test"),
  getPublicFarm: vi.fn(),
  makeActionPayload: vi.fn((extra: Record<string, unknown>) => ({ clientActionId: "test", version: "0.1.0", atlasHash: "atlas:test", ...extra })),
  postAction: mocks.postAction
}));

vi.mock("./storage", () => ({
  addPendingAction: vi.fn(),
  listPendingActions: mocks.listPendingActions,
  loadGuideProgress: vi.fn(async () => []),
  loadSnapshot: vi.fn(async () => undefined),
  removePendingAction: mocks.removePendingAction,
  saveGuideProgress: vi.fn(),
  saveSnapshot: vi.fn()
}));

describe("flushPending", () => {
  it("replays at most five pending actions per pass", async () => {
    const { flushPending } = await import("./App");
    const dispatch = vi.fn();
    mocks.postAction.mockResolvedValue({
      ok: true,
      message: "ok",
      serverRevision: 1,
      atlasHash: "atlas:test",
      resultHash: "result:test"
    });
    mocks.setPendingActions(
      Array.from({ length: 7 }, (_, index) => ({
        id: `pending-${index}`,
        path: "/market/sell",
        payload: { clientActionId: `pending-${index}` },
        createdAt: new Date(0).toISOString()
      }))
    );

    await flushPending({ atlasHash: "atlas:test" } as WorldSnapshot, dispatch);

    expect(mocks.postAction).toHaveBeenCalledTimes(5);
    expect(mocks.removePendingAction).toHaveBeenCalledTimes(5);
    expect(dispatch).toHaveBeenLastCalledWith({ type: "SYNC", sync: "online", pendingActions: 2 });
  });
});

describe("makeActionFeedback", () => {
  it("formats sale and fishing feedback from action results", async () => {
    const { makeActionFeedback } = await import("./App");

    expect(
      makeActionFeedback("/market/sell", {
        ok: true,
        message: "ok",
        serverRevision: 1,
        atlasHash: "atlas:test",
        resultHash: "result:test",
        data: { gain: 88 }
      })
    ).toEqual({ kind: "coins", text: "+88 金" });

    expect(
      makeActionFeedback("/actions/fishing/claim", {
        ok: true,
        message: "ok",
        serverRevision: 1,
        atlasHash: "atlas:test",
        resultHash: "result:test",
        data: { loot: [{ itemId: "river_sardine", quantity: 1 }] }
      })
    ).toEqual({ kind: "loot", text: "溪银鱼 x1" });
  });
});
