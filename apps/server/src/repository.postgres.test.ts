import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ActionResponse, FeedMessage, PlayerSnapshot } from "@synergy/shared";
import { defaultQualityScore, itemHash } from "@synergy/shared";
import * as schema from "./db/schema.js";
import { createGameRepository } from "./repository.js";

const describePostgres = process.env.DATABASE_URL ? describe : describe.skip;
const migrationsFolder = resolve(dirname(fileURLToPath(import.meta.url)), "../drizzle");

describePostgres("PostgresGameRepository", () => {
  let pool: pg.Pool;
  let database: NodePgDatabase<typeof schema>;

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    database = drizzle(pool, { schema });
    await migrate(database, { migrationsFolder });
  });

  beforeEach(async () => {
    await database.execute(sql`
      TRUNCATE TABLE
        action_results,
        feed_messages,
        market_snapshots,
        fishing_tasks,
        inventory,
        plots,
        players,
        audit_logs
      RESTART IDENTITY CASCADE
    `);
  });

  afterAll(async () => {
    await pool?.end();
  });

  it("saves player snapshots and restores them through a fresh repository", async () => {
    const player = makeSnapshot("pg_player_a");
    const repository = createGameRepository(database);

    await repository.savePlayer(player);

    const freshRepository = createGameRepository(database);
    const loaded = await freshRepository.loadPlayer(player.public.id);

    expect(loaded?.public.nickname).toBe(player.public.nickname);
    expect(loaded?.coins).toBe(player.coins);
    expect(loaded?.inventory).toEqual(player.inventory);
    expect(loaded?.plots[0]).toMatchObject({
      id: "plot_1",
      status: "ready",
      cropId: "pixel_turnip",
      quality: "fine",
      harvestQty: 2,
      stealableQty: 1
    });
    expect(loaded?.fishingTasks[0]).toMatchObject({
      id: "fish_pg_player_a",
      slotId: "slot_1",
      status: "active",
      rodLevel: 1
    });
    expect(loaded?.progression.guideCompleted).toEqual(["fishing"]);
  });

  it("persists idempotent action responses and feed messages", async () => {
    const player = makeSnapshot("pg_player_b");
    const repository = createGameRepository(database);
    await repository.savePlayer(player);

    const response: ActionResponse<unknown> = {
      ok: true,
      message: "ok",
      serverRevision: 42,
      atlasHash: "atlas:test",
      saveHash: "save:test",
      resultHash: "result:test",
      data: { gain: 12 }
    };
    const message: FeedMessage = {
      id: "feed_pg_player_b",
      scope: "personal",
      kind: "market",
      text: "sold",
      actorId: player.public.id,
      severity: "success",
      createdAt: new Date().toISOString()
    };

    await repository.saveActionResult(player.public.id, "client_action_1", response);
    await repository.saveFeedMessage(message);

    expect(await repository.loadActionResult(player.public.id, "client_action_1")).toEqual(response);
    const feedRows = await database.select().from(schema.feedMessages);
    expect(feedRows).toHaveLength(1);
    expect(feedRows[0]?.text).toBe("sold");
  });
});

function makeSnapshot(id: string): PlayerSnapshot {
  const now = new Date("2026-01-01T00:00:00.000Z").toISOString();
  const qualityScore = defaultQualityScore("fine");
  const inventory = [
    {
      itemId: "river_sardine",
      quality: "fine" as const,
      qualityScore,
      affixId: undefined,
      quantity: 2,
      itemHash: itemHash({ itemId: "river_sardine", quality: "fine", qualityScore, affixId: undefined, quantity: 2 })
    }
  ];

  return {
    public: {
      id,
      nickname: "Postgres Player",
      color: "#6ab0ff",
      tags: ["test"],
      online: true,
      lastSeenAt: now,
      assetValue: 0,
      stats: { fishCaught: 3, cropsHarvested: 2, steals: 1 }
    },
    coins: 123,
    inventory,
    plots: [
      {
        id: "plot_1",
        status: "ready",
        plotCoeff: 1,
        unlockCost: 80,
        seedId: "turnip_seed",
        cropId: "pixel_turnip",
        quality: "fine",
        qualityScore,
        affixId: undefined,
        plantedAt: now,
        readyAt: now,
        harvestQty: 2,
        stealableQty: 1,
        stolenBy: []
      }
    ],
    fishingTasks: [
      {
        id: `fish_${id}`,
        slotId: "slot_1",
        mode: "quick",
        status: "active",
        startsAt: now,
        endsAt: new Date("2026-01-01T00:01:00.000Z").toISOString(),
        durationSeconds: 60,
        rodPower: 2,
        rodLevel: 1,
        baitItemId: undefined,
        seed: `seed:${id}`
      }
    ],
    fishingTask: undefined,
    progression: {
      fishingLevel: 1,
      farmingLevel: 1,
      rodLevel: 1,
      unlockedRodSlots: 1,
      equippedRodId: "copper_rod",
      activeCharms: [],
      guideCompleted: ["fishing"]
    },
    serverRevision: 7,
    saveHash: "save:test"
  };
}
