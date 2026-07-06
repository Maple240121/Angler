import { describe, expect, it } from "vitest";
import { DEFAULT_ATLAS, DEFAULT_ATLAS_HASH, calculateFishingDurationSeconds, calculateGrowSeconds, calculateMarketPrice, getSeason, getWeather, rollFishingDurationSeconds, rollFishingLoot } from "./index.js";
import { SeededRng } from "./rng.js";

describe("shared formulas", () => {
  it("keeps fishing durations in the configured 5 minute to 1 hour range", () => {
    const rng = new SeededRng("duration-test");
    for (let i = 0; i < 200; i += 1) {
      const seconds = rollFishingDurationSeconds(rng);
      expect(seconds).toBeGreaterThanOrEqual(5 * 60);
      expect(seconds).toBeLessThanOrEqual(60 * 60);
    }
  });

  it("accelerates beginner fishing cadence", () => {
    expect(calculateFishingDurationSeconds(new SeededRng("first-cast"), 0)).toBe(30);
    const rng = new SeededRng("beginner-cast");
    const duration = calculateFishingDurationSeconds(rng, 3);
    expect(duration).toBeGreaterThanOrEqual(30);
    expect(duration).toBeLessThanOrEqual(30 * 60);
    const normal = calculateFishingDurationSeconds(new SeededRng("normal-cast"), 5);
    expect(normal).toBeGreaterThanOrEqual(5 * 60);
    expect(normal).toBeLessThanOrEqual(60 * 60);
  });

  it("always includes a seed drop in fishing loot", () => {
    const rng = new SeededRng("loot-test");
    const loot = rollFishingLoot(rng, getWeather(new Date("2026-07-06T00:00:00.000Z")), getSeason(new Date("2026-07-06T00:00:00.000Z")));
    expect(loot.some((drop) => DEFAULT_ATLAS.find((item) => item.id === drop.itemId)?.type === "seed")).toBe(true);
  });

  it("keeps market prices bounded", () => {
    const item = DEFAULT_ATLAS[0];
    const price = calculateMarketPrice(item, "legendary", getWeather(), getSeason(), 9);
    expect(price.price).toBeLessThanOrEqual(item.basePrice * 3.5);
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
});
