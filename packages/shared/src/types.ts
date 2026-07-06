export const QUALITIES = ["common", "fine", "rare", "epic", "legendary"] as const;
export type Quality = (typeof QUALITIES)[number];

export const ITEM_TYPES = ["fish", "seed", "crop", "tool", "bait", "charm"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export type WeatherKind = "neutral" | "sunny" | "rain" | "wind" | "storm" | "frost";

export interface WeatherState {
  kind: WeatherKind;
  label: string;
  growTimeMultiplier: number;
  fishBias: Record<string, number>;
  marketMultiplier: number;
  generatedAt: string;
  expiresAt: string;
}

export interface SeasonState {
  id: string;
  label: string;
  trait: string;
  growTimeMultiplier: number;
  fishMultiplier: number;
  marketMultiplier: number;
  startsAt: string;
  endsAt: string;
}

export interface AtlasItem {
  id: string;
  type: ItemType;
  name: string;
  description: string;
  basePrice: number;
  qualityEnabled: boolean;
  marketTags: string[];
  growSeconds?: number;
  cropId?: string;
  seedId?: string;
  unlockLevel?: number;
}

export interface InventoryStack {
  itemId: string;
  quality: Quality;
  quantity: number;
  itemHash: string;
}

export type PlotStatus = "locked" | "empty" | "growing" | "ready";

export interface PlotState {
  id: string;
  status: PlotStatus;
  plotCoeff: number;
  unlockCost: number;
  seedId?: string;
  cropId?: string;
  quality?: Quality;
  plantedAt?: string;
  readyAt?: string;
  harvestQty?: number;
  stealableQty?: number;
  stolenBy?: string[];
}

export interface FishingTask {
  id: string;
  status: "active" | "claimed";
  startsAt: string;
  endsAt: string;
  durationSeconds: number;
  rodPower: number;
  baitItemId?: string;
  seed: string;
}

export interface PlayerPublic {
  id: string;
  nickname: string;
  color: string;
  tags: string[];
  online: boolean;
  lastSeenAt: string;
  assetValue: number;
  stats: {
    fishCaught: number;
    cropsHarvested: number;
    steals: number;
  };
}

export interface PlayerSnapshot {
  public: PlayerPublic;
  coins: number;
  inventory: InventoryStack[];
  plots: PlotState[];
  fishingTask?: FishingTask;
  serverRevision: number;
  saveHash: string;
}

export interface MarketPrice {
  itemId: string;
  quality: Quality;
  price: number;
  supplyDemandEMA: number;
  signedMarketPrice: string;
}

export type FeedScope = "personal" | "world";
export type FeedKind = "system" | "fishing" | "farming" | "market" | "steal" | "presence" | "milestone" | "error";
export type FeedSeverity = "info" | "success" | "rare" | "warning";

export interface FeedMessage {
  id: string;
  scope: FeedScope;
  kind: FeedKind;
  text: string;
  createdAt: string;
  actorId?: string;
  severity: FeedSeverity;
}

export interface WorldSnapshot {
  now: string;
  timezone: "Asia/Shanghai";
  serverRevision: number;
  atlasHash: string;
  version: string;
  minSupportedVersion: string;
  region: string;
  season: SeasonState;
  weather: WeatherState;
  market: MarketPrice[];
  players: PlayerPublic[];
}

export interface BootstrapResponse {
  player: PlayerSnapshot;
  world: WorldSnapshot;
}

export interface ActionResponse<T> {
  ok: boolean;
  message: string;
  serverRevision: number;
  atlasHash: string;
  resultHash: string;
  saveHash?: string;
  data?: T;
}

export interface AgentContextEnvelope {
  world: Pick<WorldSnapshot, "now" | "season" | "weather" | "atlasHash">;
  playerPublic: PlayerPublic;
  atlasHash: string;
  action: string;
  constraints: string[];
  result?: unknown;
}
