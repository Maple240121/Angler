export const QUALITIES = ["common", "fine", "rare", "epic", "legendary"] as const;
export type Quality = (typeof QUALITIES)[number];

export const ITEM_TYPES = ["fish", "seed", "crop", "tool", "bait", "charm"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export type WeatherKind = "neutral" | "sunny" | "rain" | "wind" | "storm" | "frost";
export type FishingMode = "quick" | "deep";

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
  themeId: string;
  growTimeMultiplier: number;
  fishMultiplier: number;
  marketMultiplier: number;
  seedDropMultiplier: number;
  harvestBonus: number;
  stealMultiplier: number;
  qualityBonus: number;
  supplyVolatility: number;
  unlockedItemIds: string[];
  affixBias?: string;
  startsAt: string;
  endsAt: string;
}

export type MarketTrend = "up" | "down" | "flat";
export type AffixFamily = "nature" | "mutation" | "fate" | "time" | "mystic";

export interface AffixDefinition {
  id: string;
  family: AffixFamily;
  name: string;
  minQuality: Quality;
  valueMultiplier: number;
}

export interface ItemEffects {
  rodLevel?: number;
  baitQualityBonus?: number;
  rareWeightMultiplier?: number;
  growTimeMultiplier?: number;
  harvestMultiplier?: number;
  protectHours?: number;
  qualityBonus?: number;
  marketMultiplier?: number;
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
  minRodLevel?: number;
  seasonBias?: Record<string, number>;
  weatherBias?: Partial<Record<WeatherKind, number>>;
  effects?: ItemEffects;
}

export interface InventoryStack {
  itemId: string;
  quality: Quality;
  qualityScore: number;
  affixId?: string;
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
  qualityScore?: number;
  affixId?: string;
  plantedAt?: string;
  readyAt?: string;
  harvestQty?: number;
  stealableQty?: number;
  stolenBy?: string[];
}

export interface FishingTask {
  id: string;
  slotId: string;
  mode: FishingMode;
  status: "active" | "claimed";
  startsAt: string;
  endsAt: string;
  durationSeconds: number;
  rodPower: number;
  rodLevel: number;
  baitItemId?: string;
  seed: string;
}

export interface ActiveCharmEffect {
  itemId: string;
  effect: "growth" | "harvest" | "protection" | "luck";
  usesRemaining?: number;
  expiresAt?: string;
}

export interface PlayerProgression {
  fishingLevel: number;
  farmingLevel: number;
  rodLevel: number;
  unlockedRodSlots: number;
  equippedRodId?: string;
  activeCharms: ActiveCharmEffect[];
  guideCompleted: string[];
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
  fishingTasks: FishingTask[];
  progression: PlayerProgression;
  fishingTask?: FishingTask;
  serverRevision: number;
  saveHash: string;
}

export interface MarketPrice {
  itemId: string;
  quality: Quality;
  basePrice: number;
  price: number;
  supplyDemandEMA: number;
  deltaPercent: number;
  trend: MarketTrend;
  recentPrices: number[];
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
