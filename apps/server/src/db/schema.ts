import { boolean, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const players = pgTable("players", {
  id: text("id").primaryKey(),
  nickname: text("nickname").notNull(),
  color: text("color").notNull(),
  tags: jsonb("tags").$type<string[]>().notNull(),
  coins: integer("coins").notNull(),
  online: boolean("online").notNull().default(false),
  stats: jsonb("stats").$type<{ fishCaught: number; cropsHarvested: number; steals: number }>().notNull(),
  progression: jsonb("progression")
    .$type<{
      fishingLevel: number;
      farmingLevel: number;
      rodLevel: number;
      unlockedRodSlots: number;
      equippedRodId?: string;
      activeCharms: Array<{ itemId: string; effect: string; usesRemaining?: number; expiresAt?: string }>;
      guideCompleted: string[];
    }>()
    .notNull()
    .default({ fishingLevel: 1, farmingLevel: 1, rodLevel: 0, unlockedRodSlots: 1, activeCharms: [], guideCompleted: [] }),
  serverRevision: integer("server_revision").notNull(),
  saveHash: text("save_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow()
});

export const inventory = pgTable(
  "inventory",
  {
    playerId: text("player_id").notNull().references(() => players.id, { onDelete: "cascade" }),
    itemId: text("item_id").notNull(),
    quality: text("quality").notNull(),
    qualityScore: integer("quality_score").notNull().default(0),
    affixId: text("affix_id").notNull().default("none"),
    quantity: integer("quantity").notNull(),
    itemHash: text("item_hash").notNull()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.playerId, table.itemId, table.quality, table.qualityScore, table.affixId] })
  })
);

export const plots = pgTable(
  "plots",
  {
    id: text("id").notNull(),
    playerId: text("player_id").notNull().references(() => players.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    plotCoeff: integer("plot_coeff_basis_points").notNull(),
    unlockCost: integer("unlock_cost").notNull(),
    seedId: text("seed_id"),
    cropId: text("crop_id"),
    quality: text("quality"),
    qualityScore: integer("quality_score"),
    affixId: text("affix_id"),
    plantedAt: timestamp("planted_at", { withTimezone: true }),
    readyAt: timestamp("ready_at", { withTimezone: true }),
    harvestQty: integer("harvest_qty"),
    stealableQty: integer("stealable_qty"),
    stolenBy: jsonb("stolen_by").$type<string[]>().notNull().default([])
  },
  (table) => ({
    pk: primaryKey({ columns: [table.playerId, table.id] })
  })
);

export const fishingTasks = pgTable("fishing_tasks", {
  id: text("id").primaryKey(),
  playerId: text("player_id").notNull().references(() => players.id, { onDelete: "cascade" }),
  slotId: text("slot_id").notNull().default("slot_1"),
  mode: text("mode").notNull().default("quick"),
  status: text("status").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  durationSeconds: integer("duration_seconds").notNull(),
  rodPower: integer("rod_power").notNull(),
  rodLevel: integer("rod_level").notNull().default(0),
  baitItemId: text("bait_item_id"),
  seed: text("seed").notNull()
});

export const actionResults = pgTable(
  "action_results",
  {
    playerId: text("player_id").notNull().references(() => players.id, { onDelete: "cascade" }),
    clientActionId: text("client_action_id").notNull(),
    resultHash: text("result_hash").notNull(),
    response: jsonb("response").$type<unknown>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.playerId, table.clientActionId] })
  })
);

export const marketSnapshots = pgTable("market_snapshots", {
  id: text("id").primaryKey(),
  seasonId: text("season_id").notNull(),
  weatherKind: text("weather_kind").notNull(),
  prices: jsonb("prices")
    .$type<
      Array<{
        itemId: string;
        quality: string;
        basePrice: number;
        price: number;
        supplyDemandEMA: number;
        deltaPercent: number;
        trend: string;
        recentPrices: number[];
      }>
    >()
    .notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const feedMessages = pgTable("feed_messages", {
  id: text("id").primaryKey(),
  scope: text("scope").notNull(),
  kind: text("kind").notNull(),
  text: text("text").notNull(),
  actorId: text("actor_id"),
  severity: text("severity").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const auditLogs = pgTable("audit_logs", {
  id: text("id").primaryKey(),
  module: text("module").notNull(),
  event: text("event").notNull(),
  actorId: text("actor_id"),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
