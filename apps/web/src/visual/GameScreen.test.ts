import { describe, expect, it } from "vitest";
import type { InventoryStack, MarketPrice } from "@synergy/shared";
import { getVisibleMarketRows, nextGuideStep, priceHistoryTitle } from "./GameScreen";

describe("GameScreen helpers", () => {
  it("keeps all sellable inventory rows visible before market highlights", () => {
    const market = Array.from({ length: 14 }, (_, index) => marketPrice(`item_${index + 1}`));
    const sellOptions = [inventoryStack("item_12"), inventoryStack("item_14")];

    const rows = getVisibleMarketRows(market, sellOptions, 10);

    expect(rows[0].itemId).toBe("item_12");
    expect(rows[1].itemId).toBe("item_14");
    expect(rows.some((row) => row.itemId === "item_12")).toBe(true);
    expect(rows.some((row) => row.itemId === "item_14")).toBe(true);
    expect(rows.length).toBe(12);
  });

  it("formats price history for hover details", () => {
    expect(priceHistoryTitle({ ...marketPrice("turnip_seed"), recentPrices: [11, 10, 9], supplyDemandEMA: 0.87 })).toContain("11 -> 10 -> 9");
  });

  it("selects the next incomplete guide step", () => {
    expect(nextGuideStep(["fishing", "planting"])?.id).toBe("harvesting");
    expect(nextGuideStep(["fishing", "planting", "harvesting", "selling", "stealing"])).toBeUndefined();
  });
});

function marketPrice(itemId: string): MarketPrice {
  return {
    itemId,
    quality: "common",
    basePrice: 10,
    price: 10,
    supplyDemandEMA: 1,
    deltaPercent: 0,
    trend: "flat",
    recentPrices: [10],
    signedMarketPrice: `price:${itemId}`
  };
}

function inventoryStack(itemId: string): InventoryStack {
  return {
    itemId,
    quality: "common",
    qualityScore: 31,
    quantity: 1,
    itemHash: `item:${itemId}`
  };
}
