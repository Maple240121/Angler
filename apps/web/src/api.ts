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
