import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { ActionResponse, FeedMessage, FishingMode, InventoryStack, MarketPrice, PlayerProgression, PlayerSnapshot, PlotState, Quality } from "@synergy/shared";
import { log } from "./logging.js";
import * as schema from "./db/schema.js";

export interface GameRepository {
  storageMode(): "memory" | "postgres";
  loadPlayer(playerId: string): Promise<PlayerSnapshot | undefined>;
  savePlayer(player: PlayerSnapshot): Promise<void>;
  loadActionResult(playerId: string, clientActionId: string): Promise<ActionResponse<unknown> | undefined>;
  saveActionResult(playerId: string, clientActionId: string, response: ActionResponse<unknown>): Promise<void>;
  saveMarketSnapshot(snapshot: { id: string; seasonId: string; weatherKind: string; prices: MarketPrice[] }): Promise<void>;
  saveFeedMessage(message: FeedMessage): Promise<void>;
}

export class MemoryGameRepository implements GameRepository {
  protected readonly players = new Map<string, PlayerSnapshot>();
  protected readonly actionResults = new Map<string, ActionResponse<unknown>>();
  protected readonly marketSnapshots = new Map<string, { id: string; seasonId: string; weatherKind: string; prices: MarketPrice[] }>();
  protected readonly feedMessages = new Map<string, FeedMessage>();

  storageMode(): "memory" | "postgres" {
    return "memory" as const;
  }

  async loadPlayer(playerId: string) {
    return this.players.get(playerId);
  }

  async savePlayer(player: PlayerSnapshot) {
    this.players.set(player.public.id, player);
  }

  async loadActionResult(playerId: string, clientActionId: string) {
    return this.actionResults.get(actionKey(playerId, clientActionId));
  }

  async saveActionResult(playerId: string, clientActionId: string, response: ActionResponse<unknown>) {
    this.actionResults.set(actionKey(playerId, clientActionId), response);
  }

  async saveMarketSnapshot(snapshot: { id: string; seasonId: string; weatherKind: string; prices: MarketPrice[] }) {
    this.marketSnapshots.set(snapshot.id, snapshot);
  }

  async saveFeedMessage(message: FeedMessage) {
    this.feedMessages.set(message.id, message);
  }
}

class PostgresGameRepository extends MemoryGameRepository {
  constructor(private readonly database: NodePgDatabase<typeof schema>) {
    super();
    log("server", "postgres_repository_configured");
  }

  override storageMode() {
    return "postgres" as const;
  }

  get rawDatabase() {
    return this.database;
  }

  override async loadPlayer(playerId: string): Promise<PlayerSnapshot | undefined> {
    const [player] = await this.database.select().from(schema.players).where(eq(schema.players.id, playerId));
    if (!player) return undefined;

    const [inventoryRows, plotRows, fishingTaskRows] = await Promise.all([
      this.database.select().from(schema.inventory).where(eq(schema.inventory.playerId, playerId)),
      this.database.select().from(schema.plots).where(eq(schema.plots.playerId, playerId)),
      this.database.select().from(schema.fishingTasks).where(eq(schema.fishingTasks.playerId, playerId))
    ]);

    const inventoryStacks: InventoryStack[] = inventoryRows.map((row) => ({
      itemId: row.itemId,
      quality: row.quality as Quality,
      qualityScore: row.qualityScore,
      affixId: row.affixId === "none" ? undefined : row.affixId,
      quantity: row.quantity,
      itemHash: row.itemHash
    }));

    const plots: PlotState[] = plotRows
      .map((row) => ({
        id: row.id,
        status: row.status as PlotState["status"],
        plotCoeff: row.plotCoeff / 10_000,
        unlockCost: row.unlockCost,
        seedId: row.seedId ?? undefined,
        cropId: row.cropId ?? undefined,
        quality: (row.quality as Quality | null) ?? undefined,
        qualityScore: row.qualityScore ?? undefined,
        affixId: row.affixId ?? undefined,
        plantedAt: row.plantedAt?.toISOString(),
        readyAt: row.readyAt?.toISOString(),
        harvestQty: row.harvestQty ?? undefined,
        stealableQty: row.stealableQty ?? undefined,
        stolenBy: row.stolenBy
      }))
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

    return {
      public: {
        id: player.id,
        nickname: player.nickname,
        color: player.color,
        tags: player.tags,
        online: player.online,
        lastSeenAt: player.lastSeenAt.toISOString(),
        assetValue: 0,
        stats: player.stats
      },
      coins: player.coins,
      inventory: inventoryStacks,
      plots,
      fishingTasks: fishingTaskRows.map((row) => ({
        id: row.id,
        slotId: row.slotId,
        mode: row.mode as FishingMode,
        status: row.status as "active" | "claimed",
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        durationSeconds: row.durationSeconds,
        rodPower: row.rodPower,
        rodLevel: row.rodLevel,
        baitItemId: row.baitItemId ?? undefined,
        seed: row.seed
      })),
      fishingTask: undefined,
      progression: player.progression as PlayerProgression,
      serverRevision: player.serverRevision,
      saveHash: player.saveHash
    };
  }

  override async savePlayer(player: PlayerSnapshot): Promise<void> {
    await super.savePlayer(player);
    await this.database.transaction(async (tx) => {
      await tx
        .insert(schema.players)
        .values({
          id: player.public.id,
          nickname: player.public.nickname,
          color: player.public.color,
          tags: player.public.tags,
          coins: player.coins,
          online: player.public.online,
          stats: player.public.stats,
          progression: player.progression,
          serverRevision: player.serverRevision,
          saveHash: player.saveHash,
          lastSeenAt: new Date(player.public.lastSeenAt),
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: schema.players.id,
          set: {
            nickname: player.public.nickname,
            color: player.public.color,
            tags: player.public.tags,
            coins: player.coins,
            online: player.public.online,
            stats: player.public.stats,
            progression: player.progression,
            serverRevision: player.serverRevision,
            saveHash: player.saveHash,
            lastSeenAt: new Date(player.public.lastSeenAt),
            updatedAt: new Date()
          }
        });

      await tx.delete(schema.inventory).where(eq(schema.inventory.playerId, player.public.id));
      if (player.inventory.length > 0) {
        await tx.insert(schema.inventory).values(
          player.inventory.map((stack) => ({
            playerId: player.public.id,
            itemId: stack.itemId,
            quality: stack.quality,
            qualityScore: stack.qualityScore,
            affixId: stack.affixId ?? "none",
            quantity: stack.quantity,
            itemHash: stack.itemHash
          }))
        );
      }

      await tx.delete(schema.plots).where(eq(schema.plots.playerId, player.public.id));
      if (player.plots.length > 0) {
        await tx.insert(schema.plots).values(
          player.plots.map((plot) => ({
            id: plot.id,
            playerId: player.public.id,
            status: plot.status,
            plotCoeff: Math.round(plot.plotCoeff * 10_000),
            unlockCost: plot.unlockCost,
            seedId: plot.seedId,
            cropId: plot.cropId,
            quality: plot.quality,
            qualityScore: plot.qualityScore,
            affixId: plot.affixId,
            plantedAt: plot.plantedAt ? new Date(plot.plantedAt) : undefined,
            readyAt: plot.readyAt ? new Date(plot.readyAt) : undefined,
            harvestQty: plot.harvestQty,
            stealableQty: plot.stealableQty,
            stolenBy: plot.stolenBy ?? []
          }))
        );
      }

      await tx.delete(schema.fishingTasks).where(eq(schema.fishingTasks.playerId, player.public.id));
      if (player.fishingTasks.length > 0) {
        await tx.insert(schema.fishingTasks).values(
          player.fishingTasks.map((task) => ({
            id: task.id,
            playerId: player.public.id,
            slotId: task.slotId,
            mode: task.mode,
            status: task.status,
            startsAt: new Date(task.startsAt),
            endsAt: new Date(task.endsAt),
            durationSeconds: task.durationSeconds,
            rodPower: task.rodPower,
            rodLevel: task.rodLevel,
            baitItemId: task.baitItemId,
            seed: task.seed
          }))
        );
      }
    });
  }

  override async loadActionResult(playerId: string, clientActionId: string): Promise<ActionResponse<unknown> | undefined> {
    const [row] = await this.database
      .select()
      .from(schema.actionResults)
      .where(and(eq(schema.actionResults.playerId, playerId), eq(schema.actionResults.clientActionId, clientActionId)));
    return row?.response as ActionResponse<unknown> | undefined;
  }

  override async saveActionResult(playerId: string, clientActionId: string, response: ActionResponse<unknown>): Promise<void> {
    await super.saveActionResult(playerId, clientActionId, response);
    await this.database
      .insert(schema.actionResults)
      .values({
        playerId,
        clientActionId,
        resultHash: response.resultHash,
        response
      })
      .onConflictDoUpdate({
        target: [schema.actionResults.playerId, schema.actionResults.clientActionId],
        set: {
          resultHash: response.resultHash,
          response
        }
      });
  }

  override async saveMarketSnapshot(snapshot: { id: string; seasonId: string; weatherKind: string; prices: MarketPrice[] }): Promise<void> {
    await super.saveMarketSnapshot(snapshot);
    await this.database
      .insert(schema.marketSnapshots)
      .values(snapshot)
      .onConflictDoUpdate({
        target: schema.marketSnapshots.id,
        set: {
          seasonId: snapshot.seasonId,
          weatherKind: snapshot.weatherKind,
          prices: snapshot.prices
        }
      });
  }

  override async saveFeedMessage(message: FeedMessage): Promise<void> {
    await super.saveFeedMessage(message);
    await this.database
      .insert(schema.feedMessages)
      .values({
        id: message.id,
        scope: message.scope,
        kind: message.kind,
        text: message.text,
        actorId: message.actorId,
        severity: message.severity,
        createdAt: new Date(message.createdAt)
      })
      .onConflictDoUpdate({
        target: schema.feedMessages.id,
        set: {
          text: message.text,
          severity: message.severity
        }
      });
  }
}

export function createGameRepository(database: unknown): GameRepository {
  return database ? new PostgresGameRepository(database as NodePgDatabase<typeof schema>) : new MemoryGameRepository();
}

function actionKey(playerId: string, clientActionId: string) {
  return `${playerId}:${clientActionId}`;
}
