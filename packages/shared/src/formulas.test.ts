import { describe, expect, it } from "vitest";
import { DEFAULT_ATLAS, DEFAULT_ATLAS_HASH, calculateFarmingLevel, calculateFishingDurationSeconds, calculateFishingLevel, calculateGrowSeconds, calculateHarvestQuantity, calculateMarketPrice, getSeason, getWeather, qualityFromScore, rollFishingDurationSeconds, rollFishingLoot, validateAtlas } from "./index.js";
import { SeededRng } from "./rng.js";

describe("shared formulas", () => {
  it("keeps fishing durations in explicit quick and deep ranges", () => {
    const rng = new SeededRng("duration-test");
    for (let i = 0; i < 200; i += 1) {
      const quick = rollFishingDurationSeconds(rng, "quick");
      const deep = rollFishingDurationSeconds(rng, "deep");
      expect(quick).toBeGreaterThanOrEqual(60);
      expect(quick).toBeLessThanOrEqual(10 * 60);
      expect(deep).toBeGreaterThanOrEqual(10 * 60);
      expect(deep).toBeLessThanOrEqual(70 * 60);
    }
  });

  it("accelerates beginner fishing cadence", () => {
    expect(calculateFishingDurationSeconds(new SeededRng("first-cast"), 0)).toBe(30);
    const rng = new SeededRng("beginner-cast");
    const duration = calculateFishingDurationSeconds(rng, 3, 0, "quick");
    expect(duration).toBeGreaterThanOrEqual(30);
    expect(duration).toBeLessThanOrEqual(5 * 60);
    const normal = calculateFishingDurationSeconds(new SeededRng("normal-cast"), 5, 0, "quick");
    expect(normal).toBeGreaterThanOrEqual(60);
    expect(normal).toBeLessThanOrEqual(10 * 60);
    const deep = calculateFishingDurationSeconds(new SeededRng("deep-cast"), 5, 0, "deep");
    expect(deep).toBeGreaterThanOrEqual(5 * 60);
    expect(deep).toBeLessThanOrEqual(70 * 60);
  });

  it("always includes a seed drop in fishing loot", () => {
    const rng = new SeededRng("loot-test");
    const loot = rollFishingLoot(rng, getWeather(new Date("2026-07-06T00:00:00.000Z")), getSeason(new Date("2026-07-06T00:00:00.000Z")));
    expect(loot.some((drop) => DEFAULT_ATLAS.find((item) => item.id === drop.itemId)?.type === "seed")).toBe(true);
    expect(loot.every((drop) => typeof drop.qualityScore === "number")).toBe(true);
  });

  it("keeps market prices bounded", () => {
    const item = DEFAULT_ATLAS[0];
    const price = calculateMarketPrice(item, "legendary", getWeather(), getSeason(), 9);
    expect(price.price).toBeLessThanOrEqual(item.basePrice * 8);
    expect(price.supplyDemandEMA).toBe(2.5);
  });

  it("calculates grow time with quality and weather coefficients", () => {
    const seed = DEFAULT_ATLAS.find((item) => item.id === "turnip_seed");
    expect(seed).toBeDefined();
    const common = calculateGrowSeconds(seed!, "common", getWeather(new Date("2026-07-06T00:00:00.000Z")), getSeason(), 1);
    const legendary = calculateGrowSeconds(seed!, "legendary", getWeather(new Date("2026-07-06T00:00:00.000Z")), getSeason(), 1);
    expect(legendary).toBeLessThan(common);
  });

  it("uses a stable atlas hash", () => {
    expect(DEFAULT_ATLAS_HASH).toMatch(/^atlas:/);
  });

  it("maps 1-100 quality scores to display tiers", () => {
    expect(qualityFromScore(1)).toBe("common");
    expect(qualityFromScore(61)).toBe("fine");
    expect(qualityFromScore(81)).toBe("rare");
    expect(qualityFromScore(93)).toBe("epic");
    expect(qualityFromScore(99)).toBe("legendary");
  });

  it("calculates proficiency levels and farming bonuses", () => {
    expect(calculateFishingLevel(0)).toBe(1);
    expect(calculateFishingLevel(20)).toBe(5);
    expect(calculateFishingLevel(100)).toBe(10);
    expect(calculateFishingLevel(300)).toBe(15);
    expect(calculateFishingLevel(800)).toBe(20);
    expect(calculateFarmingLevel(15)).toBe(5);
    expect(calculateFarmingLevel(60)).toBe(10);
    expect(calculateFarmingLevel(200)).toBe(15);
    expect(calculateFarmingLevel(600)).toBe(20);
    expect(calculateHarvestQuantity("common", 10)).toBeGreaterThan(calculateHarvestQuantity("common", 1));
  });

  it("validates the expanded atlas content", () => {
    expect(validateAtlas()).toEqual([]);
    expect(DEFAULT_ATLAS.filter((item) => item.type === "fish")).toHaveLength(30);
    expect(DEFAULT_ATLAS.filter((item) => item.type === "crop")).toHaveLength(30);
    expect(DEFAULT_ATLAS.filter((item) => item.type === "seed")).toHaveLength(30);
  });
});
