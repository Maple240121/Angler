import { DEFAULT_ATLAS } from "./atlas.js";
import { GAME_VERSION, MIN_SUPPORTED_VERSION, WORLD_TIMEZONE } from "./constants.js";
import { atlasHash, hashRecord } from "./hashes.js";
import type { AtlasItem, InventoryStack, MarketPrice, Quality, SeasonState, WeatherKind, WeatherState } from "./types.js";
import { QUALITIES } from "./types.js";
import type { RandomSource } from "./rng.js";
import { weightedPick } from "./rng.js";

export const DEFAULT_ATLAS_HASH = atlasHash(DEFAULT_ATLAS);

export const QUALITY_COEFF: Record<Quality, number> = {
  common: 1,
  fine: 1.1,
  rare: 1.25,
  epic: 1.45,
  legendary: 1.75
};

export const QUALITY_LABEL: Record<Quality, string> = {
  common: "普通",
  fine: "良品",
  rare: "稀有",
  epic: "史诗",
  legendary: "传说"
};

export const QUALITY_WEIGHTS: Record<Quality, number> = {
  common: 55,
  fine: 28,
  rare: 12,
  epic: 4,
  legendary: 1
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
  const starts = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, -8 + 4, 0, 0));
  const ends = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1, -8 + 4, 0, 0));
  const month = date.getUTCMonth() + 1;
  const traits = [
    "溪流加成",
    "早春萌发",
    "群友丰收",
    "雨莲季",
    "风口市集",
    "火椒热潮",
    "夜钓回声",
    "星果窗口",
    "稳价月",
    "深水回流",
    "霜线试炼",
    "年末公告"
  ];
  const growTimeMultiplier = month === 4 || month === 5 ? 0.92 : month === 11 || month === 12 ? 1.08 : 1;
  const marketMultiplier = month === 8 || month === 12 ? 1.08 : month === 9 ? 0.96 : 1;
  const fishMultiplier = month === 7 || month === 10 ? 1.08 : 1;
  return {
    id: `${date.getUTCFullYear()}-${String(month).padStart(2, "0")}`,
    label: `${month}月赛季`,
    trait: traits[month - 1],
    growTimeMultiplier,
    fishMultiplier,
    marketMultiplier,
    startsAt: starts.toISOString(),
    endsAt: ends.toISOString()
  };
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

export function rollQuality(rng: RandomSource, bonus = 0): Quality {
  const entries = QUALITIES.map((quality) => {
    const rarityBoost = quality === "rare" ? bonus * 2 : quality === "epic" ? bonus * 1.2 : quality === "legendary" ? bonus * 0.7 : 0;
    const commonPenalty = quality === "common" ? bonus * 2.4 : 0;
    return { value: quality, weight: Math.max(0.4, QUALITY_WEIGHTS[quality] + rarityBoost - commonPenalty) };
  });
  return weightedPick(rng, entries);
}

export function rollFishingDurationSeconds(rng: RandomSource): number {
  const bucket = weightedPick(rng, [
    { value: [5, 15] as const, weight: 35 },
    { value: [15, 30] as const, weight: 40 },
    { value: [30, 60] as const, weight: 25 }
  ]);
  const minutes = bucket[0] + rng.next() * (bucket[1] - bucket[0]);
  return Math.round(minutes * 60);
}

export function calculateFishingDurationSeconds(rng: RandomSource, fishCaught: number): number {
  if (fishCaught <= 0) {
    return 30;
  }
  const normalDuration = rollFishingDurationSeconds(rng);
  if (fishCaught < 5) {
    return Math.max(30, Math.round(normalDuration * 0.5));
  }
  return normalDuration;
}

export function rollFishingLoot(rng: RandomSource, weather: WeatherState, season: SeasonState): Array<{ itemId: string; quality: Quality; quantity: number }> {
  const fish = DEFAULT_ATLAS.filter((item) => item.type === "fish");
  const seedItems = DEFAULT_ATLAS.filter((item) => item.type === "seed");
  const fishItem = weightedPick(
    rng,
    fish.map((item) => ({
      value: item,
      weight: item.basePrice * (weather.fishBias[item.id] ?? 1) * season.fishMultiplier
    }))
  );
  const seedItem = weightedPick(
    rng,
    seedItems.map((item) => ({
      value: item,
      weight: (100 / item.basePrice) * (weather.fishBias[item.id] ?? 1)
    }))
  );
  const bonus = weather.kind === "storm" ? 6 : weather.kind === "rain" ? 4 : 2;
  const loot = [
    { itemId: fishItem.id, quality: rollQuality(rng, bonus), quantity: 1 },
    { itemId: seedItem.id, quality: rollQuality(rng, bonus / 2), quantity: 1 }
  ];
  if (rng.next() > 0.82) {
    loot.push({ itemId: "driftwood_bait", quality: "common", quantity: 1 });
  }
  return loot;
}

export function calculateGrowSeconds(seed: AtlasItem, quality: Quality, weather: WeatherState, season: SeasonState, plotCoeff: number): number {
  const seedQualityTimeCoeff: Record<Quality, number> = {
    common: 1,
    fine: 0.96,
    rare: 0.9,
    epic: 0.84,
    legendary: 0.78
  };
  const base = seed.growSeconds ?? 900;
  return Math.max(60, Math.round(base * seedQualityTimeCoeff[quality] * weather.growTimeMultiplier * season.growTimeMultiplier * plotCoeff));
}

export function calculateHarvestQuantity(quality: Quality): number {
  const base = QUALITY_COEFF[quality];
  return Math.max(1, Math.floor(base + 1));
}

export function calculateMarketPrice(item: AtlasItem, quality: Quality, weather: WeatherState, season: SeasonState, supplyDemandEMA: number): MarketPrice {
  const raw = item.basePrice * QUALITY_COEFF[quality] * weather.marketMultiplier * season.marketMultiplier * supplyDemandEMA;
  const floor = Math.max(1, item.basePrice * 0.45);
  const ceiling = item.basePrice * 3.5;
  const price = Math.round(Math.min(ceiling, Math.max(floor, raw)));
  return {
    itemId: item.id,
    quality,
    price,
    supplyDemandEMA,
    signedMarketPrice: hashRecord("price", { itemId: item.id, quality, price, supplyDemandEMA, season: season.id, weather: weather.kind })
  };
}

export function calculateAssetValue(coins: number, inventory: InventoryStack[], market: MarketPrice[]): number {
  const priceMap = new Map(market.map((price) => [`${price.itemId}:${price.quality}`, price.price]));
  const inventoryValue = inventory.reduce((sum, stack) => sum + stack.quantity * (priceMap.get(`${stack.itemId}:${stack.quality}`) ?? 0), 0);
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
