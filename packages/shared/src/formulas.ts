import { DEFAULT_ATLAS } from "./atlas.js";
import { affixesForQuality, getAffix } from "./affixes.js";
import { GAME_VERSION, MIN_SUPPORTED_VERSION, WORLD_TIMEZONE } from "./constants.js";
import { atlasHash, hashRecord } from "./hashes.js";
import { seasonForDate } from "./seasons.js";
import type { AffixDefinition, AtlasItem, FishingMode, InventoryStack, MarketPrice, Quality, SeasonState, WeatherKind, WeatherState } from "./types.js";
import { QUALITIES } from "./types.js";
import type { RandomSource } from "./rng.js";
import { weightedPick } from "./rng.js";

export const DEFAULT_ATLAS_HASH = atlasHash(DEFAULT_ATLAS);

export const QUALITY_COEFF: Record<Quality, number> = {
  common: 1,
  fine: 1.2,
  rare: 1.6,
  epic: 2.5,
  legendary: 5
};

export const QUALITY_LABEL: Record<Quality, string> = {
  common: "普通",
  fine: "良品",
  rare: "稀有",
  epic: "史诗",
  legendary: "传说"
};

export const QUALITY_WEIGHTS: Record<Quality, number> = {
  common: 60,
  fine: 20,
  rare: 12,
  epic: 6,
  legendary: 2
};

export const QUALITY_SCORE_RANGE: Record<Quality, { min: number; max: number }> = {
  common: { min: 1, max: 60 },
  fine: { min: 61, max: 80 },
  rare: { min: 81, max: 92 },
  epic: { min: 93, max: 98 },
  legendary: { min: 99, max: 100 }
};

export const WEATHER_TABLE: Record<WeatherKind, Omit<WeatherState, "generatedAt" | "expiresAt">> = {
  neutral: {
    kind: "neutral",
    label: "平稳",
    growTimeMultiplier: 1,
    fishBias: {},
    marketMultiplier: 1
  },
  sunny: {
    kind: "sunny",
    label: "晴",
    growTimeMultiplier: 0.9,
    fishBias: { river_sardine: 1.15, turnip_seed: 1.08 },
    marketMultiplier: 0.98
  },
  rain: {
    kind: "rain",
    label: "雨",
    growTimeMultiplier: 0.82,
    fishBias: { moon_carp: 1.35, lotus_seed: 1.25 },
    marketMultiplier: 1.04
  },
  wind: {
    kind: "wind",
    label: "风",
    growTimeMultiplier: 1.05,
    fishBias: { glass_eel: 1.3 },
    marketMultiplier: 1.02
  },
  storm: {
    kind: "storm",
    label: "暴风",
    growTimeMultiplier: 1.18,
    fishBias: { thunder_trout: 1.6, pepper_seed: 1.25 },
    marketMultiplier: 1.12
  },
  frost: {
    kind: "frost",
    label: "霜",
    growTimeMultiplier: 1.25,
    fishBias: { iron_catfish: 1.25 },
    marketMultiplier: 1.08
  }
};

export function getSeason(date = new Date()): SeasonState {
  return seasonForDate(date);
}

export function getWeather(date = new Date(), seed = "world"): WeatherState {
  const dayKey = `${seed}:${date.toISOString().slice(0, 10)}`;
  const score = [...dayKey].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const kinds: WeatherKind[] = ["neutral", "sunny", "rain", "wind", "storm", "frost"];
  const kind = kinds[score % kinds.length];
  const generatedAt = new Date(date);
  generatedAt.setUTCHours(0, 0, 0, 0);
  const expiresAt = new Date(generatedAt);
  expiresAt.setUTCDate(expiresAt.getUTCDate() + 1);
  return {
    ...WEATHER_TABLE[kind],
    generatedAt: generatedAt.toISOString(),
    expiresAt: expiresAt.toISOString()
  };
}

export function qualityFromScore(score: number): Quality {
  const clamped = Math.max(1, Math.min(100, Math.round(score)));
  if (clamped >= QUALITY_SCORE_RANGE.legendary.min) return "legendary";
  if (clamped >= QUALITY_SCORE_RANGE.epic.min) return "epic";
  if (clamped >= QUALITY_SCORE_RANGE.rare.min) return "rare";
  if (clamped >= QUALITY_SCORE_RANGE.fine.min) return "fine";
  return "common";
}

export function defaultQualityScore(quality: Quality): number {
  const range = QUALITY_SCORE_RANGE[quality];
  return Math.round((range.min + range.max) / 2);
}

export function inventoryStackKey(stack: Pick<InventoryStack, "itemId" | "quality" | "qualityScore" | "affixId">): string {
  return `${stack.itemId}:${stack.quality}:${stack.qualityScore}:${stack.affixId ?? "none"}`;
}

export function rollQualityScore(rng: RandomSource, bonus = 0): number {
  return Math.max(1, Math.min(100, Math.ceil(rng.next() * 100) + Math.round(bonus)));
}

export function rollQuality(rng: RandomSource, bonus = 0): Quality {
  return qualityFromScore(rollQualityScore(rng, bonus));
}

export function rollAffix(rng: RandomSource, quality: Quality, preferredFamily?: string): AffixDefinition | undefined {
  if (quality === "common") return undefined;
  const chance = quality === "fine" ? 0.25 : quality === "rare" ? 0.45 : 1;
  if (rng.next() > chance) return undefined;
  const candidates = affixesForQuality(quality);
  if (candidates.length === 0) return undefined;
  return weightedPick(
    rng,
    candidates.map((affix) => ({
      value: affix,
      weight: preferredFamily && affix.family === preferredFamily ? 2.5 : 1
    }))
  );
}

export function rollQualityResult(rng: RandomSource, bonus = 0, preferredAffixFamily?: string) {
  const qualityScore = rollQualityScore(rng, bonus);
  const quality = qualityFromScore(qualityScore);
  const affix = rollAffix(rng, quality, preferredAffixFamily);
  return { quality, qualityScore, affixId: affix?.id };
}

export function affixValueMultiplier(affixId: string | undefined): number {
  return getAffix(affixId)?.valueMultiplier ?? 1;
}

export function rollFishingDurationSeconds(rng: RandomSource, mode: FishingMode = "quick"): number {
  const buckets: Array<{ value: readonly [number, number]; weight: number }> =
    mode === "deep"
      ? [
          { value: [10, 20] as const, weight: 35 },
          { value: [20, 40] as const, weight: 40 },
          { value: [40, 70] as const, weight: 25 }
        ]
      : [
          { value: [1, 3] as const, weight: 60 },
          { value: [3, 6] as const, weight: 30 },
          { value: [6, 10] as const, weight: 10 }
        ];
  const bucket = weightedPick(rng, buckets);
  const minutes = bucket[0] + rng.next() * (bucket[1] - bucket[0]);
  return Math.round(minutes * 60);
}

export function calculateLevelFromCount(count: number, thresholds: number[]): number {
  let level = 1;
  for (const threshold of thresholds) {
    if (count >= threshold) level += 1;
  }
  return Math.min(20, level);
}

export function calculateFishingLevel(fishCaught: number): number {
  return calculateLevelFromCount(fishCaught, [5, 10, 15, 20, 35, 50, 70, 85, 100, 140, 180, 220, 260, 300, 400, 500, 600, 700, 800]);
}

export function calculateFarmingLevel(cropsHarvested: number): number {
  return calculateLevelFromCount(cropsHarvested, [4, 8, 12, 15, 25, 35, 45, 52, 60, 90, 120, 150, 175, 200, 280, 360, 440, 520, 600]);
}

export function calculateFishingDurationSeconds(rng: RandomSource, fishCaught: number, rodLevel = 0, mode: FishingMode = "quick"): number {
  if (fishCaught <= 0) {
    return 30;
  }
  const normalDuration = rollFishingDurationSeconds(rng, mode);
  const fishingLevel = calculateFishingLevel(fishCaught);
  const reduction = Math.min(0.55, (fishingLevel - 1) * 0.02 + rodLevel * 0.04);
  const adjusted = Math.round(normalDuration * (1 - reduction));
  if (fishCaught < 5) {
    return Math.max(30, Math.round(adjusted * 0.5));
  }
  return Math.max(mode === "deep" ? 300 : 60, adjusted);
}

export function rollFishingLoot(
  rng: RandomSource,
  weather: WeatherState,
  season: SeasonState,
  rodLevel = 0,
  fishingLevel = 1,
  qualityBonus = 0,
  rareWeightMultiplier = 1,
  mode: FishingMode = "quick"
): Array<{ itemId: string; quality: Quality; qualityScore: number; affixId?: string; quantity: number }> {
  const fish = DEFAULT_ATLAS.filter((item) => item.type === "fish");
  const seedItems = DEFAULT_ATLAS.filter((item) => item.type === "seed");
  const modeRareMultiplier = mode === "deep" ? 1.25 : 1;
  const modeQualityBonus = mode === "deep" ? 4 : 0;
  const fishItem = weightedPick(
    rng,
    fish.map((item) => ({
      value: item,
      weight:
        item.basePrice *
        (rodSpeciesWeight(item, rodLevel) * rareWeightMultiplier * modeRareMultiplier) *
        (weather.fishBias[item.id] ?? item.weatherBias?.[weather.kind] ?? 1) *
        (item.seasonBias?.[season.themeId] ?? 1) *
        seasonUnlockBonus(item, season) *
        season.fishMultiplier
    }))
  );
  const seedItem = weightedPick(
    rng,
    seedItems.map((item) => ({
      value: item,
      weight:
        (100 / item.basePrice) *
        (weather.fishBias[item.id] ?? item.weatherBias?.[weather.kind] ?? 1) *
        (item.seasonBias?.[season.themeId] ?? 1) *
        seasonUnlockBonus(item, season) *
        season.seedDropMultiplier
    }))
  );
  const bonus = (weather.kind === "storm" ? 6 : weather.kind === "rain" ? 4 : 2) + season.qualityBonus + qualityBonus + modeQualityBonus + Math.max(0, fishingLevel - 1) * 2 + rodLevel * 5;
  const fishQuality = rollQualityResult(rng, bonus, season.affixBias);
  const seedQuality = rollQualityResult(rng, bonus / 2, season.affixBias);
  const loot = [
    { itemId: fishItem.id, ...fishQuality, quantity: 1 },
    { itemId: seedItem.id, ...seedQuality, quantity: 1 }
  ];
  const bonusDrop = rollFishingBonusDrop(rng, season, mode);
  if (bonusDrop) {
    loot.push({ itemId: bonusDrop, quality: "common", qualityScore: 0, affixId: undefined, quantity: 1 });
  }
  return loot;
}

function rollFishingBonusDrop(rng: RandomSource, season: SeasonState, mode: FishingMode): string | undefined {
  const dropChance = mode === "deep" ? 0.34 : 0.22;
  if (rng.next() > dropChance) return undefined;
  return weightedPick(rng, [
    { value: "driftwood_bait", weight: 18 },
    { value: "spicy_bait", weight: season.themeId === "fire_pepper_tide" ? 12 : 5 },
    { value: "moon_bait", weight: season.themeId === "star_night_festival" ? 6 : 2 },
    { value: "rain_charm", weight: season.themeId === "rain_lotus" ? 5 : 3 },
    { value: "harvest_charm", weight: season.themeId === "harvest_plenty" ? 5 : 2 },
    { value: "field_guard_charm", weight: 2 },
    { value: "luck_charm", weight: mode === "deep" ? 2 : 1 }
  ]);
}

export function rodSpeciesWeight(item: AtlasItem, rodLevel: number): number {
  const minRodLevel = item.minRodLevel ?? 0;
  if (minRodLevel <= rodLevel) return 1;
  if (minRodLevel === rodLevel + 1) return 0.08;
  return 0.02;
}

function seasonUnlockBonus(item: AtlasItem, season: SeasonState): number {
  return season.unlockedItemIds.includes(item.id) ? 3 : 1;
}

export function calculateGrowSeconds(seed: AtlasItem, quality: Quality, weather: WeatherState, season: SeasonState, plotCoeff: number, farmingLevel = 1, charmMultiplier = 1): number {
  const seedQualityTimeCoeff: Record<Quality, number> = {
    common: 1,
    fine: 0.96,
    rare: 0.9,
    epic: 0.84,
    legendary: 0.78
  };
  const base = seed.growSeconds ?? 900;
  const levelMultiplier = Math.max(0.45, 1 - (farmingLevel - 1) * 0.03);
  return Math.max(60, Math.round(base * seedQualityTimeCoeff[quality] * weather.growTimeMultiplier * season.growTimeMultiplier * plotCoeff * levelMultiplier * charmMultiplier));
}

export function calculateHarvestQuantity(quality: Quality, farmingLevel = 1, season: SeasonState = getSeason(), charmMultiplier = 1): number {
  const tierBonus = quality === "legendary" ? 3 : quality === "epic" ? 2 : quality === "rare" ? 1 : 0;
  const levelBonus = farmingLevel >= 15 ? 3 : farmingLevel >= 10 ? 2 : farmingLevel >= 5 ? 1 : 0;
  return Math.max(1, Math.floor((1 + tierBonus + levelBonus + season.harvestBonus) * charmMultiplier));
}

export function calculateMarketPrice(item: AtlasItem, quality: Quality, weather: WeatherState, season: SeasonState, supplyDemandEMA: number): MarketPrice {
  const qualityCoeff = item.qualityEnabled ? QUALITY_COEFF[quality] : 1;
  const boundedSupplyDemand = Math.max(0.4, Math.min(2.5, supplyDemandEMA));
  const volatileSupplyDemand = Math.max(0.4, Math.min(2.5, 1 + (boundedSupplyDemand - 1) * season.supplyVolatility));
  const bias = (item.weatherBias?.[weather.kind] ?? 1) * (item.seasonBias?.[season.themeId] ?? 1);
  const raw = item.basePrice * qualityCoeff * weather.marketMultiplier * season.marketMultiplier * volatileSupplyDemand * bias;
  const floor = Math.max(1, item.basePrice * 0.45);
  const ceiling = item.basePrice * 8;
  const price = Math.round(Math.min(ceiling, Math.max(floor, raw)));
  const basePrice = Math.round(item.basePrice * qualityCoeff);
  const deltaPercent = Math.round((price / Math.max(1, basePrice) - 1) * 100);
  return {
    itemId: item.id,
    quality,
    basePrice,
    price,
    supplyDemandEMA: volatileSupplyDemand,
    deltaPercent,
    trend: deltaPercent > 2 ? "up" : deltaPercent < -2 ? "down" : "flat",
    recentPrices: [price],
    signedMarketPrice: hashRecord("price", { itemId: item.id, quality, price, supplyDemandEMA: volatileSupplyDemand, season: season.id, weather: weather.kind })
  };
}

export function calculateAssetValue(coins: number, inventory: InventoryStack[], market: MarketPrice[]): number {
  const priceMap = new Map(market.map((price) => [`${price.itemId}:${price.quality}`, price.price]));
  const basePriceMap = new Map(market.map((price) => [price.itemId, price.price]));
  const inventoryValue = inventory.reduce((sum, stack) => {
    const exactPrice = priceMap.get(`${stack.itemId}:${stack.quality}`);
    const fallbackPrice = basePriceMap.get(stack.itemId);
    const stackPrice = exactPrice ?? (fallbackPrice ? Math.round(fallbackPrice * QUALITY_COEFF[stack.quality] * affixValueMultiplier(stack.affixId)) : 0);
    return sum + stack.quantity * stackPrice;
  }, 0);
  return Math.round(coins + inventoryValue);
}

export function makeVersionManifest(assetHashValue: string) {
  return {
    version: GAME_VERSION,
    minSupportedVersion: MIN_SUPPORTED_VERSION,
    assetHash: assetHashValue,
    atlasHash: DEFAULT_ATLAS_HASH,
    refreshRequired: false
  };
}

export function worldClock(date = new Date()) {
  return {
    now: date.toISOString(),
    timezone: WORLD_TIMEZONE
  };
}
