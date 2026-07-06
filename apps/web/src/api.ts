import { DEFAULT_ATLAS_HASH, GAME_VERSION } from "@synergy/shared";
import type { ActionResponse, BootstrapResponse, PlayerPublic, WorldSnapshot } from "@synergy/shared";

export const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8787";
const PLAYER_KEY = "synergy.playerId";

export interface ActionPayload {
  clientActionId: string;
  version: string;
  atlasHash: string;
  [key: string]: unknown;
}

export interface PublicFarmResponse {
  public: PlayerPublic;
  plots: Array<{
    id: string;
    status: string;
    cropId?: string;
    quality?: string;
    readyAt?: string;
    stealableQty: number;
  }>;
}

export function getPlayerId() {
  const existing = localStorage.getItem(PLAYER_KEY);
  if (existing) return existing;
  const value = `web_${crypto.randomUUID()}`;
  localStorage.setItem(PLAYER_KEY, value);
  return value;
}

export function makeActionPayload(extra: Record<string, unknown>, world?: WorldSnapshot): ActionPayload {
  return {
    clientActionId: `web-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    version: GAME_VERSION,
    atlasHash: world?.atlasHash ?? DEFAULT_ATLAS_HASH,
    ...extra
  };
}

export async function bootstrap(nickname?: string): Promise<BootstrapResponse> {
  const params = new URLSearchParams();
  if (nickname) params.set("nickname", nickname);
  return fetchJson(`/bootstrap${params.size ? `?${params}` : ""}`);
}

export async function postAction<T>(path: string, payload: ActionPayload): Promise<ActionResponse<T>> {
  return fetchJson(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function updateProfile(profile: { nickname: string; color: string; tags: string[] }) {
  return fetchJson("/profile", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(profile)
  });
}

export async function getPublicFarm(playerId: string): Promise<PublicFarmResponse> {
  return fetchJson(`/players/${encodeURIComponent(playerId)}/farm`);
}

export function openSyncSocket(playerId: string, onMessage: (event: MessageEvent<string>) => void) {
  const url = new URL(API_BASE);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/sync";
  url.searchParams.set("playerId", playerId);
  const socket = new WebSocket(url);
  socket.addEventListener("message", onMessage);
  return socket;
}

export interface SyncClientHandlers {
  onOpen?(): void;
  onClose?(): void;
  onError?(error: Event): void;
  onMessage(event: MessageEvent<string>): void;
  onReconnectScheduled?(delayMs: number): void;
}

export interface SyncClient {
  close(): void;
  reconnectNow(): void;
}

export function createSyncClient(playerId: string, handlers: SyncClientHandlers): SyncClient {
  let socket: WebSocket | undefined;
  let closedByUser = false;
  let reconnectTimer: number | undefined;
  let attempt = 0;

  const connect = () => {
    window.clearTimeout(reconnectTimer);
    const url = new URL(API_BASE);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.pathname = "/sync";
    url.searchParams.set("playerId", playerId);

    socket = new WebSocket(url);
    socket.addEventListener("open", () => {
      attempt = 0;
      handlers.onOpen?.();
    });
    socket.addEventListener("message", handlers.onMessage);
    socket.addEventListener("error", (event) => {
      handlers.onError?.(event);
    });
    socket.addEventListener("close", () => {
      handlers.onClose?.();
      scheduleReconnect();
    });
  };

  const scheduleReconnect = () => {
    if (closedByUser) return;
    const delayMs = Math.min(30_000, 1000 * 2 ** attempt);
    attempt += 1;
    handlers.onReconnectScheduled?.(delayMs);
    reconnectTimer = window.setTimeout(connect, delayMs);
  };

  connect();

  return {
    close() {
      closedByUser = true;
      window.clearTimeout(reconnectTimer);
      socket?.close();
    },
    reconnectNow() {
      if (closedByUser) return;
      window.clearTimeout(reconnectTimer);
      socket?.close();
      connect();
    }
  };
}

async function fetchJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "x-player-id": getPlayerId(),
      ...(init.headers ?? {})
    }
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}
