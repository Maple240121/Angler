import { simulateEconomy } from "@synergy/shared";

const result = simulateEconomy("synergy-verifier", 800);
const seedRatio = result.seedsFound / result.ticks;

if (result.fishCaught < result.ticks) {
  throw new Error(`Expected at least one fish per fishing action, got ${result.fishCaught} for ${result.ticks}`);
}

if (seedRatio < 0.95) {
  throw new Error(`Fishing should strongly feed farming; seed ratio was ${seedRatio.toFixed(2)}`);
}

if (result.estimatedInventoryValue <= 0) {
  throw new Error("Economy simulation produced no inventory value");
}

console.log(
  JSON.stringify(
    {
      ok: true,
      seed: result.seed,
      ticks: result.ticks,
      fishCaught: result.fishCaught,
      seedsFound: result.seedsFound,
      estimatedInventoryValue: result.estimatedInventoryValue
    },
    null,
    2
  )
);
