import { DEFAULT_ATLAS, getAtlasItem, getCropForSeed } from "./atlas.js";
import { GAME_VERSION, MIN_SUPPORTED_VERSION } from "./constants.js";
import {
  DEFAULT_ATLAS_HASH,
  calculateAssetValue,
  calculateFarmingLevel,
  calculateFishingLevel,
  calculateGrowSeconds,
  calculateHarvestQuantity,
  calculateFishingDurationSeconds,
  calculateMarketPrice,
  getSeason,
  getWeather,
  makeVersionManifest,
  rollFishingDurationSeconds,
  rollFishingLoot,
  worldClock
} from "./formulas.js";
import type { AtlasItem, FishingMode, InventoryStack, MarketPrice, Quality, SeasonState, WeatherState } from "./types.js";
import type { RandomSource } from "./rng.js";

export interface FormulaKernelMeta {
  version: string;
  minSupportedVersion: string;
  atlasHash: string;
  atlas: readonly AtlasItem[];
}

export interface GameFormulaKernel {
  readonly meta: FormulaKernelMeta;
  readonly catalog: {
    getItem(itemId: string): AtlasItem | undefined;
    getCropForSeed(seedId: string): AtlasItem | undefined;
  };
  readonly world: {
    clock(date?: Date): ReturnType<typeof worldClock>;
    season(date?: Date): SeasonState;
    weather(date?: Date, seed?: string): WeatherState;
    versionManifest(assetHash: string): ReturnType<typeof makeVersionManifest>;
  };
  readonly fishing: {
    durationSeconds(rng: RandomSource, mode?: FishingMode): number;
    durationSecondsForPlayer(rng: RandomSource, fishCaught: number, rodLevel?: number, mode?: FishingMode): number;
    loot(rng: RandomSource, weather: WeatherState, season: SeasonState, rodLevel?: number, fishingLevel?: number, qualityBonus?: number, rareWeightMultiplier?: number, mode?: FishingMode): Array<{ itemId: string; quality: Quality; qualityScore: number; affixId?: string; quantity: number }>;
    level(fishCaught: number): number;
  };
  readonly farming: {
    growSeconds(seed: AtlasItem, quality: Quality, weather: WeatherState, season: SeasonState, plotCoeff: number, farmingLevel?: number, charmMultiplier?: number): number;
    harvestQuantity(quality: Quality, farmingLevel?: number, season?: SeasonState, charmMultiplier?: number): number;
    level(cropsHarvested: number): number;
  };
  readonly market: {
    price(item: AtlasItem, quality: Quality, weather: WeatherState, season: SeasonState, supplyDemandEMA: number): MarketPrice;
    assetValue(coins: number, inventory: InventoryStack[], market: MarketPrice[]): number;
  };
}

export const defaultFormulaKernel: GameFormulaKernel = {
  meta: {
    version: GAME_VERSION,
    minSupportedVersion: MIN_SUPPORTED_VERSION,
    atlasHash: DEFAULT_ATLAS_HASH,
    atlas: DEFAULT_ATLAS
  },
  catalog: {
    getItem: getAtlasItem,
    getCropForSeed
  },
  world: {
    clock: worldClock,
    season: getSeason,
    weather: getWeather,
    versionManifest: makeVersionManifest
  },
  fishing: {
    durationSeconds: rollFishingDurationSeconds,
    durationSecondsForPlayer: calculateFishingDurationSeconds,
    loot: rollFishingLoot,
    level: calculateFishingLevel
  },
  farming: {
    growSeconds: calculateGrowSeconds,
    harvestQuantity: calculateHarvestQuantity,
    level: calculateFarmingLevel
  },
  market: {
    price: calculateMarketPrice,
    assetValue: calculateAssetValue
  }
};
