import type { ActionResponse, BootstrapResponse, FeedMessage, PlayerSnapshot, WorldSnapshot } from "@synergy/shared";

export type SyncState = "loading" | "online" | "offline" | "syncing";

export interface ToastState {
  kind: "ok" | "warn";
  message: string;
}

export interface AppState {
  player?: PlayerSnapshot;
  world?: WorldSnapshot;
  sync: SyncState;
  toast: ToastState;
  pendingActions: number;
  personalFeed: FeedMessage[];
  worldFeed: FeedMessage[];
}

export type AppAction =
  | { type: "SNAPSHOT"; snapshot: BootstrapResponse; message?: string }
  | { type: "TICK"; player?: PlayerSnapshot; world: WorldSnapshot }
  | { type: "SYNC"; sync: SyncState; message?: string; pendingActions?: number }
  | { type: "TOAST"; toast: ToastState }
  | { type: "ACTION_RESULT"; result: ActionResponse<unknown>; message?: FeedMessage }
  | { type: "PERSONAL_FEED"; message: FeedMessage }
  | { type: "WORLD_FEED"; message: FeedMessage };

export const initialAppState: AppState = {
  sync: "loading",
  toast: { kind: "ok", message: "正在连接世界时钟" },
  pendingActions: 0,
  personalFeed: [],
  worldFeed: []
};

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "SNAPSHOT":
      return {
        ...state,
        player: action.snapshot.player,
        world: action.snapshot.world,
        sync: "online",
        toast: action.message ? { kind: "ok", message: action.message } : state.toast
      };
    case "TICK":
      return {
        ...state,
        player: action.player ?? state.player,
        world: action.world,
        sync: "online"
      };
    case "SYNC":
      return {
        ...state,
        sync: action.sync,
        pendingActions: action.pendingActions ?? state.pendingActions,
        toast: action.message ? { kind: action.sync === "offline" ? "warn" : "ok", message: action.message } : state.toast
      };
    case "TOAST":
      return { ...state, toast: action.toast };
    case "ACTION_RESULT": {
      const data = action.result.data && typeof action.result.data === "object" ? (action.result.data as { player?: PlayerSnapshot; world?: WorldSnapshot; market?: WorldSnapshot["market"] }) : undefined;
      const world = data?.world ?? (data?.market && state.world ? { ...state.world, market: data.market } : state.world);
      const next = {
        ...state,
        player: data?.player ?? state.player,
        world,
        sync: "online" as const,
        toast: { kind: action.result.ok ? "ok" : "warn", message: action.result.message } satisfies ToastState
      };
      return action.message ? appendFeed(next, "personalFeed", action.message) : next;
    }
    case "PERSONAL_FEED":
      return appendFeed(state, "personalFeed", action.message);
    case "WORLD_FEED":
      return appendFeed(state, "worldFeed", action.message);
    default:
      return state;
  }
}

export function makeFeedMessage(input: Omit<FeedMessage, "id" | "createdAt"> & { id?: string; createdAt?: string }): FeedMessage {
  return {
    ...input,
    id: input.id ?? `feed-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    createdAt: input.createdAt ?? new Date().toISOString()
  };
}

function appendFeed(state: AppState, key: "personalFeed" | "worldFeed", message: FeedMessage): AppState {
  return {
    ...state,
    [key]: [message, ...state[key]].slice(0, 40)
  };
}
