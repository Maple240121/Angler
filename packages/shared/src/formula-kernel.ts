import { DEFAULT_ATLAS, getAtlasItem, getCropForSeed } from "./atlas.js";
import { GAME_VERSION, MIN_SUPPORTED_VERSION } from "./constants.js";
import {
  DEFAULT_ATLAS_HASH,
  calculateAssetValue,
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
import type { AtlasItem, InventoryStack, MarketPrice, Quality, SeasonState, WeatherState } from "./types.js";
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
    durationSeconds(rng: RandomSource): number;
    durationSecondsForPlayer(rng: RandomSource, fishCaught: number): number;
    loot(rng: RandomSource, weather: WeatherState, season: SeasonState): Array<{ itemId: string; quality: Quality; quantity: number }>;
  };
  readonly farming: {
    growSeconds(seed: AtlasItem, quality: Quality, weather: WeatherState, season: SeasonState, plotCoeff: number): number;
    harvestQuantity(quality: Quality): number;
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
    loot: rollFishingLoot
  },
  farming: {
    growSeconds: calculateGrowSeconds,
    harvestQuantity: calculateHarvestQuantity
  },
  market: {
    price: calculateMarketPrice,
    assetValue: calculateAssetValue
  }
};
