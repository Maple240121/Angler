import { DEFAULT_ATLAS, getAtlasItem } from "./atlas.js";
import { getSeason, getWeather, inventoryStackKey, rollFishingDurationSeconds, rollFishingLoot, calculateMarketPrice } from "./formulas.js";
import { SeededRng } from "./rng.js";
import type { InventoryStack, MarketPrice } from "./types.js";
import { itemHash } from "./hashes.js";
import { QUALITIES } from "./types.js";

export interface EconomySimulationResult {
  seed: string;
  ticks: number;
  fishCaught: number;
  seedsFound: number;
  estimatedInventoryValue: number;
  market: MarketPrice[];
  inventory: InventoryStack[];
}

export function simulateEconomy(seed: string, ticks = 500): EconomySimulationResult {
  const rng = new SeededRng(seed);
  const now = new Date("2026-07-06T04:00:00.000Z");
  const weather = getWeather(now, seed);
  const season = getSeason(now);
  const market = DEFAULT_ATLAS.flatMap((item) => (item.qualityEnabled ? QUALITIES : ["common" as const]).map((quality) => calculateMarketPrice(item, quality, weather, season, 1)));
  const bag = new Map<string, InventoryStack>();
  let fishCaught = 0;
  let seedsFound = 0;
  for (let i = 0; i < ticks; i += 1) {
    rollFishingDurationSeconds(rng);
    const loot = rollFishingLoot(rng, weather, season);
    for (const drop of loot) {
      const key = inventoryStackKey(drop);
      const existing = bag.get(key);
      const quantity = (existing?.quantity ?? 0) + drop.quantity;
      bag.set(key, {
        itemId: drop.itemId,
        quality: drop.quality,
        qualityScore: drop.qualityScore,
        affixId: drop.affixId,
        quantity,
        itemHash: itemHash({ itemId: drop.itemId, quality: drop.quality, qualityScore: drop.qualityScore, affixId: drop.affixId, quantity })
      });
      const item = getAtlasItem(drop.itemId);
      if (item?.type === "fish") fishCaught += drop.quantity;
      if (item?.type === "seed") seedsFound += drop.quantity;
    }
  }
  const inventory = [...bag.values()];
  const priceMap = new Map(market.map((entry) => [`${entry.itemId}:${entry.quality}`, entry.price]));
  const estimatedInventoryValue = inventory.reduce((sum, stack) => sum + stack.quantity * (priceMap.get(`${stack.itemId}:${stack.quality}`) ?? 0), 0);
  return { seed, ticks, fishCaught, seedsFound, estimatedInventoryValue, market, inventory };
}
