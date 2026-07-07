import { describe, expect, it } from "vitest";
import { defaultFormulaKernel } from "./formula-kernel.js";
import { SeededRng } from "./rng.js";

describe("GameFormulaKernel", () => {
  it("exposes the stable top-level formula contract", () => {
    expect(defaultFormulaKernel.meta.atlasHash).toMatch(/^atlas:/);
    expect(defaultFormulaKernel.meta.atlas.length).toBeGreaterThan(0);
    expect(defaultFormulaKernel.catalog.getItem("turnip_seed")?.type).toBe("seed");
  });

  it("routes fishing and farming through the kernel", () => {
    const rng = new SeededRng("formula-kernel-test");
    const weather = defaultFormulaKernel.world.weather(new Date("2026-07-06T00:00:00.000Z"));
    const season = defaultFormulaKernel.world.season(new Date("2026-07-06T00:00:00.000Z"));
    const duration = defaultFormulaKernel.fishing.durationSeconds(rng);
    const beginnerDuration = defaultFormulaKernel.fishing.durationSecondsForPlayer(new SeededRng("beginner"), 0);
    const loot = defaultFormulaKernel.fishing.loot(rng, weather, season);
    const seed = defaultFormulaKernel.catalog.getItem("turnip_seed");

    expect(duration).toBeGreaterThanOrEqual(60);
    expect(defaultFormulaKernel.fishing.durationSeconds(new SeededRng("deep"), "deep")).toBeGreaterThanOrEqual(600);
    expect(beginnerDuration).toBe(30);
    expect(loot.length).toBeGreaterThanOrEqual(2);
    expect(seed).toBeDefined();
    expect(defaultFormulaKernel.farming.growSeconds(seed!, "common", weather, season, 1)).toBeGreaterThan(0);
  });
});
