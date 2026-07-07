import {
  SERVER_TICK_MS,
  STARTING_COINS,
  affixValueMultiplier,
  defaultQualityScore,
  defaultFormulaKernel,
  inventoryStackKey,
  itemHash,
  resultHash,
  saveHash
} from "@synergy/shared";
import type {
  ActiveCharmEffect,
  ActionResponse,
  BootstrapResponse,
  FeedMessage,
  FishingMode,
  FishingTask,
  InventoryStack,
  MarketPrice,
  PlayerPublic,
  PlayerProgression,
  PlayerSnapshot,
  PlotState,
  Quality,
  SeasonState,
  WeatherState,
  WorldSnapshot
} from "@synergy/shared";
import { SeededRng, randomId } from "@synergy/shared";
import {
  cropReadyEvent,
  largeSaleEvent,
  presenceEvent,
  rankMilestoneEvent,
  rareFishingEvent,
  seasonEvent,
  stealEvent,
  stolenNoticeEvent,
  templateBroadcastAdapter,
  weatherEvent
} from "./broadcast.js";
import { log, warn } from "./logging.js";
import type { GameRepository } from "./repository.js";

type SocketLike = {
  send(data: string): void;
  close(): void;
};

interface PlayerState {
  id: string;
  nickname: string;
  color: string;
  tags: string[];
  online: boolean;
  lastSeenAt: string;
  coins: number;
  inventory: Map<string, InventoryStack>;
  plots: PlotState[];
  fishingTasks: FishingTask[];
  progression: PlayerProgression;
  serverRevision: number;
  saveHash: string;
  stats: {
    fishCaught: number;
    cropsHarvested: number;
    steals: number;
  };
}

export class GameService {
  private readonly formulas = defaultFormulaKernel;
  private players = new Map<string, PlayerState>();
  private idempotency = new Map<string, ActionResponse<unknown>>();
  private sockets = new Map<string, Set<SocketLike>>();
  private marketSupplyEMA = new Map<string, number>();
  private serverRevision = 1;
  private tick?: NodeJS.Timeout;
  private assetHash = "asset:dev-web";
  private region = process.env.SERVER_REGION ?? "cn-east-demo";
  private lastMarketDecayAt = Date.now();
  private lastSeasonId = this.season().id;
  private lastWeatherKind = this.weather().kind;
  private lastTopAssetPlayerId?: string;
  private cropReadyNotices = new Set<string>();
  private marketPriceHistory = new Map<string, number[]>();
  private lastMarketSnapshotSignature?: string;

  constructor(private readonly repository?: GameRepository) {}

  start() {
    this.ensureDemoFriends();
    void this.persistMarketSnapshot();
    this.tick = setInterval(() => {
      this.decayMarketSupply();
      this.announceReadyCrops();
      this.announceWeatherChange();
      this.announceSeasonChange();
      this.announceLeaderboardMilestone();
      void this.persistMarketSnapshot();
      this.broadcast();
    }, SERVER_TICK_MS);
    this.tick.unref();
    log("server", "game_service_started", { tickMs: SERVER_TICK_MS });
  }

  stop() {
    if (this.tick) {
      clearInterval(this.tick);
    }
    for (const peers of this.sockets.values()) {
      for (const socket of peers) {
        socket.close();
      }
    }
    this.sockets.clear();
  }

  storageMode() {
    return this.repository?.storageMode() ?? "memory";
  }

  async bootstrap(playerId: string, nickname?: string): Promise<BootstrapResponse> {
    await this.hydratePlayer(playerId);
    const player = this.ensurePlayer(playerId, nickname);
    player.online = true;
    player.lastSeenAt = new Date().toISOString();
    if (nickname) {
      player.nickname = nickname.slice(0, 20);
    }
    this.touch(player);
    log("auth", "bootstrap", { playerId });
    return {
      player: this.snapshotPlayer(player),
      world: this.snapshotWorld()
    };
  }

  versionManifest() {
    return this.formulas.world.versionManifest(this.assetHash);
  }

  async connect(playerId: string, socket: SocketLike) {
    await this.hydratePlayer(playerId);
    const player = this.ensurePlayer(playerId);
    player.online = true;
    player.lastSeenAt = new Date().toISOString();
    this.touch(player);
    const peers = this.sockets.get(playerId) ?? new Set<SocketLike>();
    peers.add(socket);
    this.sockets.set(playerId, peers);
    log("sync", "connected", { playerId, peers: peers.size });
    this.send(socket, "bootstrap", {
      player: this.snapshotPlayer(player),
      world: this.snapshotWorld()
    });
    this.broadcastPublic("presence", { playerId, online: true });
    void this.broadcastWorldEvent(presenceEvent(this.toPublic(player), true));
  }

  disconnect(playerId: string, socket: SocketLike) {
    const peers = this.sockets.get(playerId);
    peers?.delete(socket);
    if (!peers || peers.size === 0) {
      this.sockets.delete(playerId);
      const player = this.players.get(playerId);
      if (player) {
        player.online = false;
        player.lastSeenAt = new Date().toISOString();
        this.touch(player);
        void this.broadcastWorldEvent(presenceEvent(this.toPublic(player), false));
      }
      this.broadcastPublic("presence", { playerId, online: false });
    }
    log("sync", "disconnected", { playerId, peers: peers?.size ?? 0 });
  }

  startFishing(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; slotId?: string; mode?: FishingMode; baitItemId?: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const slotId = body.slotId ?? "slot_1";
      this.assertFishingSlot(player, slotId);
      if (player.fishingTasks.some((task) => task.slotId === slotId && task.status === "active")) {
        throw new GameError("这个竿位正在钓鱼");
      }
      const bait = body.baitItemId ? this.formulas.catalog.getItem(body.baitItemId) : undefined;
      if (body.baitItemId) {
        this.removeInventory(player, body.baitItemId, "common", 0, undefined, 1);
      }
      const rng = new SeededRng(`${playerId}:${body.clientActionId}:${Date.now()}`);
      const rodLevel = this.currentRodLevel(player);
      const mode = body.mode ?? "quick";
      const durationSeconds = this.formulas.fishing.durationSecondsForPlayer(rng, player.stats.fishCaught, rodLevel, mode);
      const now = new Date();
      const endsAt = new Date(now.getTime() + durationSeconds * 1000);
      const task: FishingTask = {
        id: randomId("fish", () => rng.next()),
        slotId,
        mode,
        status: "active",
        startsAt: now.toISOString(),
        endsAt: endsAt.toISOString(),
        durationSeconds,
        rodPower: Math.max(1, rodLevel + 1),
        rodLevel,
        baitItemId: body.baitItemId,
        seed: `${playerId}:${body.clientActionId}`
      };
      player.fishingTasks = [...player.fishingTasks.filter((entry) => entry.slotId !== slotId), task];
      this.touch(player);
      log("fishing", "start", { playerId, taskId: task.id, slotId, durationSeconds, rodLevel, baitItemId: bait?.id });
      return this.response(player, "钓鱼开始", { task, player: this.snapshotPlayer(player) });
    });
  }

  claimFishing(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; taskId: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const task = player.fishingTasks.find((entry) => entry.id === body.taskId);
      if (!task || task.id !== body.taskId || task.status !== "active") {
        throw new GameError("没有可结算的钓鱼任务");
      }
      if (Date.now() < new Date(task.endsAt).getTime()) {
        throw new GameError("钓鱼还没结束");
      }
      const rng = new SeededRng(task.seed);
      const bait = task.baitItemId ? this.formulas.catalog.getItem(task.baitItemId) : undefined;
      const rareWeightMultiplier = bait?.effects?.rareWeightMultiplier ?? 1;
      const qualityBonus = (bait?.effects?.baitQualityBonus ?? 0) + this.consumeLuckCharm(player);
      const fishingLevel = this.formulas.fishing.level(player.stats.fishCaught);
      const loot = this.formulas.fishing.loot(rng, this.weather(), this.season(), task.rodLevel, fishingLevel, qualityBonus, rareWeightMultiplier, task.mode).map((drop) => ({
        ...drop,
        quantity: drop.quantity + (task.rodPower > 1 && drop.itemId.endsWith("_seed") ? 1 : 0)
      }));
      for (const drop of loot) {
        this.addInventory(player, drop.itemId, drop.quality, drop.qualityScore, drop.affixId, drop.quantity);
        const item = this.formulas.catalog.getItem(drop.itemId);
        if (item?.type === "fish") {
          this.bumpSupply(drop.itemId, drop.quantity);
          player.stats.fishCaught += drop.quantity;
          const event = rareFishingEvent(this.toPublic(player), item.name, drop.quality);
          if (event) {
            void this.broadcastWorldEvent(event);
          }
        }
      }
      task.status = "claimed";
      player.fishingTasks = player.fishingTasks.filter((entry) => entry.id !== task.id);
      this.touch(player);
      log("fishing", "claim", { playerId, taskId: task.id, loot });
      return this.response(player, "钓鱼结算完成", { loot, player: this.snapshotPlayer(player) });
    });
  }

  plant(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; plotId: string; seedItemId: string; quality: Quality; qualityScore?: number; affixId?: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const plot = this.findPlot(player, body.plotId);
      if (plot.status !== "empty") {
        throw new GameError("这块地不能种植");
      }
      const seed = this.formulas.catalog.getItem(body.seedItemId);
      const crop = this.formulas.catalog.getCropForSeed(body.seedItemId);
      if (!seed || seed.type !== "seed" || !crop) {
        throw new GameError("种子不存在或没有对应作物");
      }
      const qualityScore = body.qualityScore && body.qualityScore > 0 ? body.qualityScore : defaultQualityScore(body.quality);
      this.removeInventory(player, body.seedItemId, body.quality, qualityScore, body.affixId, 1);
      const now = new Date();
      const growthCharm = this.consumeGrowthCharm(player);
      const growSeconds = this.formulas.farming.growSeconds(seed, body.quality, this.weather(), this.season(), plot.plotCoeff, this.formulas.farming.level(player.stats.cropsHarvested), growthCharm);
      plot.status = "growing";
      plot.seedId = body.seedItemId;
      plot.cropId = crop.id;
      plot.quality = body.quality;
      plot.qualityScore = qualityScore;
      plot.affixId = body.affixId;
      plot.plantedAt = now.toISOString();
      plot.readyAt = new Date(now.getTime() + growSeconds * 1000).toISOString();
      plot.harvestQty = this.formulas.farming.harvestQuantity(body.quality, this.formulas.farming.level(player.stats.cropsHarvested), this.season(), this.consumeHarvestCharm(player));
      plot.stealableQty = Math.min(Math.max(1, Math.floor(this.season().stealMultiplier)), plot.harvestQty);
      plot.stolenBy = [];
      this.touch(player);
      log("farming", "plant", { playerId, plotId: plot.id, seedId: seed.id, growSeconds });
      return this.response(player, "种植成功", { plot, player: this.snapshotPlayer(player) });
    });
  }

  harvest(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; plotId: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const plot = this.findPlot(player, body.plotId);
      this.refreshPlot(plot);
      if (plot.status !== "ready" || !plot.cropId || !plot.quality) {
        throw new GameError("作物还不能收获");
      }
      const qty = Math.max(0, plot.harvestQty ?? 1);
      if (qty > 0) {
        this.addInventory(player, plot.cropId, plot.quality, plot.qualityScore ?? defaultQualityScore(plot.quality), plot.affixId, qty);
        this.bumpSupply(plot.cropId, qty);
        player.stats.cropsHarvested += qty;
      }
      const harvested = { itemId: plot.cropId, quality: plot.quality, qualityScore: plot.qualityScore ?? defaultQualityScore(plot.quality), affixId: plot.affixId, quantity: qty };
      this.clearPlot(plot);
      this.touch(player);
      log("farming", "harvest", { playerId, plotId: plot.id, harvested });
      return this.response(player, "收获完成", { harvested, player: this.snapshotPlayer(player) });
    });
  }

  steal(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; targetPlayerId: string; plotId: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const target = this.players.get(body.targetPlayerId);
      if (!target || target.id === player.id) {
        throw new GameError("目标群友不可偷");
      }
      if (this.hasProtection(target)) {
        throw new GameError("对方农场有护田符保护");
      }
      const plot = this.findPlot(target, body.plotId);
      this.refreshPlot(plot);
      if (plot.status !== "ready" || !plot.cropId || !plot.quality || !plot.stealableQty || plot.stealableQty <= 0) {
        throw new GameError("这块地没有可偷作物");
      }
      if (plot.stolenBy?.includes(player.id)) {
        throw new GameError("你已经偷过这块地");
      }
      const stealQuantity = Math.min(plot.stealableQty, Math.max(1, Math.floor(this.season().stealMultiplier)));
      plot.stealableQty -= stealQuantity;
      plot.harvestQty = Math.max(0, (plot.harvestQty ?? 1) - stealQuantity);
      plot.stolenBy = [...(plot.stolenBy ?? []), player.id];
      this.addInventory(player, plot.cropId, plot.quality, plot.qualityScore ?? defaultQualityScore(plot.quality), plot.affixId, stealQuantity);
      player.stats.steals += stealQuantity;
      const stolenItem = this.formulas.catalog.getItem(plot.cropId);
      this.touch(target);
      this.touch(player);
      log("farming", "steal", { playerId, targetPlayerId: target.id, plotId: plot.id, itemId: plot.cropId });
      if (stolenItem) {
        void this.broadcastWorldEvent(stealEvent(this.toPublic(player), this.toPublic(target), stolenItem.name, plot.quality));
        void this.sendPersonalEvent(target.id, stolenNoticeEvent(this.toPublic(player), stolenItem.name, plot.quality, stealQuantity));
      }
      return this.response(player, "偷菜成功", { stolen: { itemId: plot.cropId, quality: plot.quality, qualityScore: plot.qualityScore ?? defaultQualityScore(plot.quality), affixId: plot.affixId, quantity: stealQuantity }, player: this.snapshotPlayer(player), target: this.toPublic(target) });
    });
  }

  unlockPlot(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; plotId: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const plot = this.findPlot(player, body.plotId);
      if (plot.status !== "locked") {
        throw new GameError("这块地已经解锁");
      }
      if (player.coins < plot.unlockCost) {
        throw new GameError("金币不足");
      }
      player.coins -= plot.unlockCost;
      plot.status = "empty";
      this.touch(player);
      log("farming", "unlock", { playerId, plotId: plot.id, cost: plot.unlockCost });
      return this.response(player, "地块解锁完成", { plot, player: this.snapshotPlayer(player) });
    });
  }

  sell(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; itemId: string; quality: Quality; qualityScore?: number; affixId?: string; quantity: number }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const item = this.formulas.catalog.getItem(body.itemId);
      if (!item) {
        throw new GameError("物品不存在");
      }
      if (item.type !== "fish" && item.type !== "crop") {
        throw new GameError("该物品不能出售");
      }
      const qualityScore = body.qualityScore && body.qualityScore > 0 ? body.qualityScore : defaultQualityScore(body.quality);
      this.removeInventory(player, body.itemId, body.quality, qualityScore, body.affixId, body.quantity);
      const price = this.formulas.market.price(item, body.quality, this.weather(), this.season(), this.marketSupplyEMA.get(body.itemId) ?? 1);
      const gain = Math.round(price.price * affixValueMultiplier(body.affixId) * body.quantity);
      player.coins += gain;
      this.bumpSupply(body.itemId, body.quantity);
      this.touch(player);
      log("market", "sell", { playerId, itemId: body.itemId, quality: body.quality, quantity: body.quantity, gain });
      const event = largeSaleEvent(this.toPublic(player), gain);
      if (event) {
        void this.broadcastWorldEvent(event);
      }
      this.announceLeaderboardMilestone();
      void this.persistMarketSnapshot();
      return this.response(player, "出售成功", { gain, player: this.snapshotPlayer(player), market: this.market() });
    });
  }

  purchaseRod(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; itemId: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const rod = this.formulas.catalog.getItem(body.itemId);
      if (!rod || rod.type !== "tool" || typeof rod.effects?.rodLevel !== "number") {
        throw new GameError("鱼竿不存在");
      }
      const fishingLevel = this.formulas.fishing.level(player.stats.fishCaught);
      if (rod.unlockLevel && fishingLevel < rod.unlockLevel) {
        throw new GameError(`需要钓鱼熟练度 Lv.${rod.unlockLevel}`);
      }
      if (player.coins < rod.basePrice) {
        throw new GameError("金币不足");
      }
      player.coins -= rod.basePrice;
      this.addInventory(player, rod.id, "common", 0, undefined, 1);
      player.progression.equippedRodId = rod.id;
      player.progression.rodLevel = rod.effects.rodLevel;
      this.touch(player);
      return this.response(player, "鱼竿已购买并装备", { itemId: rod.id, player: this.snapshotPlayer(player) });
    });
  }

  equipRod(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; itemId?: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      if (!body.itemId) {
        player.progression.equippedRodId = undefined;
        player.progression.rodLevel = 0;
        this.touch(player);
        return this.response(player, "已卸下鱼竿", { player: this.snapshotPlayer(player) });
      }
      const rod = this.formulas.catalog.getItem(body.itemId);
      if (!rod || rod.type !== "tool" || typeof rod.effects?.rodLevel !== "number") {
        throw new GameError("鱼竿不存在");
      }
      if (!this.hasItem(player, body.itemId)) {
        throw new GameError("尚未拥有这根鱼竿");
      }
      player.progression.equippedRodId = body.itemId;
      player.progression.rodLevel = rod.effects.rodLevel;
      this.touch(player);
      return this.response(player, "鱼竿已装备", { player: this.snapshotPlayer(player) });
    });
  }

  unlockFishingSlot(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; slotId?: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const nextSlot = player.progression.unlockedRodSlots + 1;
      if (nextSlot > 3) {
        throw new GameError("竿位已达上限");
      }
      const requested = body.slotId ?? `slot_${nextSlot}`;
      if (requested !== `slot_${nextSlot}`) {
        throw new GameError("只能按顺序解锁竿位");
      }
      const requirement = nextSlot === 2 ? { level: 6, cost: 800 } : { level: 12, cost: 2400 };
      const fishingLevel = this.formulas.fishing.level(player.stats.fishCaught);
      if (fishingLevel < requirement.level) {
        throw new GameError(`需要钓鱼熟练度 Lv.${requirement.level}`);
      }
      if (player.coins < requirement.cost) {
        throw new GameError("金币不足");
      }
      player.coins -= requirement.cost;
      player.progression.unlockedRodSlots = nextSlot;
      this.touch(player);
      return this.response(player, "竿位已解锁", { slotId: requested, player: this.snapshotPlayer(player) });
    });
  }

  useCharm(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; itemId: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const charm = this.formulas.catalog.getItem(body.itemId);
      if (!charm || charm.type !== "charm") {
        throw new GameError("护符不存在");
      }
      this.removeInventory(player, charm.id, "common", 0, undefined, 1);
      player.progression.activeCharms.push(this.charmEffect(charm.id));
      this.touch(player);
      return this.response(player, "护符已生效", { itemId: charm.id, player: this.snapshotPlayer(player) });
    });
  }

  purchaseItem(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; itemId: string; quantity?: number }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const item = this.formulas.catalog.getItem(body.itemId);
      if (!item || (item.type !== "bait" && item.type !== "charm")) {
        throw new GameError("该物品不能直接购买");
      }
      const quantity = Math.max(1, Math.min(99, body.quantity ?? 1));
      const cost = item.basePrice * quantity;
      if (player.coins < cost) {
        throw new GameError("金币不足");
      }
      player.coins -= cost;
      this.addInventory(player, item.id, "common", 0, undefined, quantity);
      this.touch(player);
      return this.response(player, "物品购买成功", { itemId: item.id, quantity, cost, player: this.snapshotPlayer(player) });
    });
  }

  craftItem(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; recipeId: "spicy_bait_from_fire_pepper" }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      if (body.recipeId !== "spicy_bait_from_fire_pepper") {
        throw new GameError("配方不存在");
      }
      this.removeAnyQualityInventory(player, "fire_pepper", 2);
      this.addInventory(player, "spicy_bait", "common", 0, undefined, 1);
      this.touch(player);
      return this.response(player, "辛辣鱼饵合成成功", { itemId: "spicy_bait", quantity: 1, player: this.snapshotPlayer(player) });
    });
  }

  recordGuideProgress(playerId: string, step: string) {
    const player = this.ensurePlayer(playerId);
    if (!player.progression.guideCompleted.includes(step)) {
      player.progression.guideCompleted.push(step);
      this.touch(player);
    }
    return { ok: true, completed: player.progression.guideCompleted };
  }

  atlasProgress(playerId: string) {
    const player = this.ensurePlayer(playerId);
    const owned = new Set<string>();
    for (const stack of player.inventory.values()) {
      const item = this.formulas.catalog.getItem(stack.itemId);
      if (item?.type === "fish" || item?.type === "crop") {
        owned.add(stack.itemId);
      }
    }
    for (const plot of player.plots) {
      if (plot.cropId) owned.add(plot.cropId);
    }
    const total = this.formulas.meta.atlas.filter((item) => item.type === "fish" || item.type === "crop").length;
    return {
      owned: [...owned].sort(),
      ownedCount: owned.size,
      total
    };
  }

  updateProfile(playerId: string, profile: { nickname: string; color: string; tags: string[] }) {
    const player = this.ensurePlayer(playerId);
    player.nickname = profile.nickname;
    player.color = profile.color;
    player.tags = profile.tags;
    this.touch(player);
    log("profile", "update", { playerId });
    return this.snapshotPlayer(player);
  }

  market(): MarketPrice[] {
    const weather = this.weather();
    const season = this.season();
    return this.formulas.meta.atlas
      .filter((item) => item.type === "fish" || item.type === "crop")
      .map((item) => {
        const price = this.formulas.market.price(item, "common", weather, season, this.marketSupplyEMA.get(item.id) ?? 1);
        return {
          ...price,
          recentPrices: this.recordMarketPrice(item.id, price.price)
        };
      });
  }

  private async persistMarketSnapshot() {
    if (!this.repository) return;
    const weather = this.weather();
    const season = this.season();
    const prices = this.market();
    const signature = `${season.id}:${weather.kind}:${prices.map((price) => price.signedMarketPrice).join("|")}`;
    if (signature === this.lastMarketSnapshotSignature) return;
    this.lastMarketSnapshotSignature = signature;
    try {
      await this.repository.saveMarketSnapshot({
        id: `market:${season.id}:${weather.kind}:${new Date().toISOString().slice(0, 16)}`,
        seasonId: season.id,
        weatherKind: weather.kind,
        prices
      });
    } catch (error) {
      warn("market", "market_snapshot_persist_failed", { message: error instanceof Error ? error.message : "unknown repository error" });
    }
  }

  leaderboard(): PlayerPublic[] {
    const market = this.market();
    return [...this.players.values()]
      .map((player) => this.toPublic(player, market))
      .sort((a, b) => b.assetValue - a.assetValue)
      .slice(0, 50);
  }

  publicFarm(playerId: string) {
    const player = this.players.get(playerId);
    if (!player) {
      return undefined;
    }
    for (const plot of player.plots) {
      this.refreshPlot(plot);
    }
    return {
      public: this.toPublic(player),
      plots: player.plots.map((plot) => ({
        id: plot.id,
        status: plot.status,
        cropId: plot.cropId,
        quality: plot.quality,
        qualityScore: plot.qualityScore,
        affixId: plot.affixId,
        readyAt: plot.readyAt,
        stealableQty: plot.stealableQty ?? 0
      }))
    };
  }

  snapshotWorld(): WorldSnapshot {
    const date = new Date();
    return {
      ...this.formulas.world.clock(date),
      serverRevision: this.serverRevision,
      atlasHash: this.formulas.meta.atlasHash,
      version: this.formulas.meta.version,
      minSupportedVersion: this.formulas.meta.minSupportedVersion,
      region: this.region,
      season: this.season(date),
      weather: this.weather(date),
      market: this.market(),
      players: this.leaderboard()
    };
  }

  private async hydratePlayer(playerId: string) {
    if (this.players.has(playerId)) return;
    const snapshot = await this.repository?.loadPlayer(playerId);
    if (!snapshot) return;
    const player = this.stateFromSnapshot(snapshot);
    this.players.set(playerId, player);
    this.serverRevision = Math.max(this.serverRevision, player.serverRevision);
    log("auth", "player_hydrated", { playerId, storageMode: this.storageMode() });
  }

  private stateFromSnapshot(snapshot: PlayerSnapshot): PlayerState {
    return {
      id: snapshot.public.id,
      nickname: snapshot.public.nickname,
      color: snapshot.public.color,
      tags: [...snapshot.public.tags],
      online: snapshot.public.online,
      lastSeenAt: snapshot.public.lastSeenAt,
      coins: snapshot.coins,
      inventory: new Map(snapshot.inventory.map((stack) => [inventoryStackKey(stack), { ...stack }])),
      plots: snapshot.plots.map((plot) => ({
        ...plot,
        stolenBy: [...(plot.stolenBy ?? [])]
      })),
      fishingTasks: snapshot.fishingTasks.map((task) => ({ ...task, mode: task.mode ?? "quick" })),
      progression: {
        ...snapshot.progression,
        activeCharms: snapshot.progression.activeCharms.map((charm) => ({ ...charm })),
        guideCompleted: [...snapshot.progression.guideCompleted]
      },
      serverRevision: snapshot.serverRevision,
      saveHash: snapshot.saveHash,
      stats: { ...snapshot.public.stats }
    };
  }

  private ensurePlayer(playerId: string, nickname?: string): PlayerState {
    const existing = this.players.get(playerId);
    if (existing) return existing;
    const player: PlayerState = {
      id: playerId,
      nickname: nickname?.slice(0, 20) ?? `群友-${playerId.slice(-4).toUpperCase()}`,
      color: this.pickColor(playerId),
      tags: ["新芽", "钓手"],
      online: false,
      lastSeenAt: new Date().toISOString(),
      coins: STARTING_COINS,
      inventory: new Map(),
      plots: this.createPlots(),
      fishingTasks: [],
      progression: {
        fishingLevel: 1,
        farmingLevel: 1,
        rodLevel: 0,
        unlockedRodSlots: 1,
        equippedRodId: undefined,
        activeCharms: [],
        guideCompleted: []
      },
      serverRevision: this.serverRevision,
      saveHash: "",
      stats: { fishCaught: 0, cropsHarvested: 0, steals: 0 }
    };
    this.addInventory(player, "turnip_seed", "common", defaultQualityScore("common"), undefined, 3, false);
    this.addInventory(player, "lotus_seed", "fine", defaultQualityScore("fine"), undefined, 1, false);
    this.addInventory(player, "driftwood_bait", "common", 0, undefined, 2, false);
    this.touch(player);
    this.players.set(playerId, player);
    log("auth", "player_created", { playerId });
    return player;
  }

  private ensureDemoFriends() {
    const friends = [
      ["friend_river", "河灯", "#4a8f8a", "moon_lotus", "fine"],
      ["friend_pepper", "阿椒", "#b6543c", "fire_pepper", "rare"],
      ["friend_pixel", "像素K", "#7b6fd6", "pixel_turnip", "common"]
    ] as const;
    for (const [id, nickname, color, cropId, quality] of friends) {
      const player = this.ensurePlayer(id, nickname);
      player.color = color;
      player.tags = ["群友", "可偷"];
      const plot = player.plots[0];
      plot.status = "ready";
      plot.cropId = cropId;
      plot.seedId = this.formulas.catalog.getItem(cropId)?.seedId;
      plot.quality = quality;
      plot.qualityScore = defaultQualityScore(quality);
      plot.affixId = undefined;
      plot.plantedAt = new Date(Date.now() - 120_000).toISOString();
      plot.readyAt = new Date(Date.now() - 60_000).toISOString();
      plot.harvestQty = 2;
      plot.stealableQty = 1;
      plot.stolenBy = [];
      player.online = id === "friend_river";
      this.touch(player);
    }
  }

  private createPlots(): PlotState[] {
    return Array.from({ length: 8 }, (_, index) => ({
      id: `plot_${index + 1}`,
      status: index < 4 ? "empty" : "locked",
      plotCoeff: index === 1 ? 0.95 : index === 2 ? 1.05 : 1,
      unlockCost: 80 + index * 45,
      stolenBy: []
    }));
  }

  private async withIdempotency<T>(playerId: string, clientActionId: string, body: unknown, action: () => ActionResponse<T>): Promise<ActionResponse<T>> {
    const key = `${playerId}:${clientActionId}`;
    const cached = this.idempotency.get(key) as ActionResponse<T> | undefined;
    if (cached) {
      log("validation", "idempotency_replay", { playerId, clientActionId });
      return cached;
    }
    const persisted = (await this.repository?.loadActionResult(playerId, clientActionId)) as ActionResponse<T> | undefined;
    if (persisted) {
      this.idempotency.set(key, persisted as ActionResponse<unknown>);
      log("validation", "idempotency_replay_persisted", { playerId, clientActionId });
      return persisted;
    }
    try {
      const result = action();
      this.idempotency.set(key, result as ActionResponse<unknown>);
      await this.repository?.saveActionResult(playerId, clientActionId, result as ActionResponse<unknown>);
      return result;
    } catch (error) {
      const message = error instanceof GameError ? error.message : "操作失败";
      warn("validation", "action_rejected", { playerId, clientActionId, message, body });
      const response: ActionResponse<T> = {
        ok: false,
        message,
        serverRevision: this.serverRevision,
        atlasHash: this.formulas.meta.atlasHash,
        resultHash: resultHash({ ok: false, message, body })
      };
      this.idempotency.set(key, response as ActionResponse<unknown>);
      await this.repository?.saveActionResult(playerId, clientActionId, response as ActionResponse<unknown>);
      return response;
    }
  }

  private response<T>(player: PlayerState, message: string, data: T): ActionResponse<T> {
    const payload = {
      ok: true,
      message,
      serverRevision: this.serverRevision,
        atlasHash: this.formulas.meta.atlasHash,
      saveHash: player.saveHash,
      data
    };
    return {
      ...payload,
      resultHash: resultHash(payload)
    };
  }

  private assertVersion(version: string | undefined, clientAtlasHash?: string) {
    const allowed = semverGte(version ?? this.formulas.meta.version, this.formulas.meta.minSupportedVersion);
    if (!allowed) {
      throw new GameError("前端版本过旧，请刷新页面");
    }
    if (clientAtlasHash && clientAtlasHash !== this.formulas.meta.atlasHash) {
      throw new GameError("图鉴版本不一致，请刷新页面");
    }
  }

  private assertFishingSlot(player: PlayerState, slotId: string) {
    const match = /^slot_(\d+)$/.exec(slotId);
    const slotNumber = match ? Number.parseInt(match[1], 10) : Number.NaN;
    if (!Number.isInteger(slotNumber) || slotNumber < 1 || slotNumber > player.progression.unlockedRodSlots) {
      throw new GameError("竿位未解锁");
    }
  }

  private currentRodLevel(player: PlayerState) {
    if (!player.progression.equippedRodId) return 0;
    const rod = this.formulas.catalog.getItem(player.progression.equippedRodId);
    return rod?.effects?.rodLevel ?? 0;
  }

  private charmEffect(itemId: string): ActiveCharmEffect {
    if (itemId === "rain_charm") {
      return { itemId, effect: "growth", usesRemaining: 1 };
    }
    if (itemId === "harvest_charm") {
      return { itemId, effect: "harvest", usesRemaining: 1 };
    }
    if (itemId === "field_guard_charm") {
      return { itemId, effect: "protection", expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() };
    }
    return { itemId, effect: "luck", usesRemaining: 1 };
  }

  private consumeGrowthCharm(player: PlayerState) {
    return this.consumeCharm(player, "growth") ? 0.8 : 1;
  }

  private consumeHarvestCharm(player: PlayerState) {
    return this.consumeCharm(player, "harvest") ? 2 : 1;
  }

  private consumeLuckCharm(player: PlayerState) {
    return this.consumeCharm(player, "luck") ? 20 : 0;
  }

  private consumeCharm(player: PlayerState, effect: ActiveCharmEffect["effect"]) {
    const index = player.progression.activeCharms.findIndex((entry) => entry.effect === effect && !this.charmExpired(entry));
    if (index < 0) return false;
    const charm = player.progression.activeCharms[index];
    if (charm.usesRemaining !== undefined) {
      charm.usesRemaining -= 1;
      if (charm.usesRemaining <= 0) {
        player.progression.activeCharms.splice(index, 1);
      }
    }
    return true;
  }

  private hasProtection(player: PlayerState) {
    player.progression.activeCharms = player.progression.activeCharms.filter((entry) => !this.charmExpired(entry));
    return player.progression.activeCharms.some((entry) => entry.effect === "protection");
  }

  private charmExpired(charm: ActiveCharmEffect) {
    return charm.expiresAt ? Date.now() >= new Date(charm.expiresAt).getTime() : false;
  }

  private addInventory(player: PlayerState, itemId: string, quality: Quality, qualityScore: number, affixId: string | undefined, quantity: number, bump = true) {
    if (quantity <= 0) return;
    const item = this.formulas.catalog.getItem(itemId);
    if (!item) {
      throw new GameError("物品不存在");
    }
    const normalizedQuality = item.qualityEnabled ? quality : "common";
    const normalizedScore = item.qualityEnabled ? qualityScore || defaultQualityScore(normalizedQuality) : 0;
    const normalizedAffixId = item.qualityEnabled ? affixId : undefined;
    const key = inventoryStackKey({ itemId, quality: normalizedQuality, qualityScore: normalizedScore, affixId: normalizedAffixId });
    const current = player.inventory.get(key);
    const nextQuantity = (current?.quantity ?? 0) + quantity;
    player.inventory.set(key, {
      itemId,
      quality: normalizedQuality,
      qualityScore: normalizedScore,
      affixId: normalizedAffixId,
      quantity: nextQuantity,
      itemHash: itemHash({ itemId, quality: normalizedQuality, qualityScore: normalizedScore, affixId: normalizedAffixId, quantity: nextQuantity })
    });
    if (bump) {
      log("inventory", "add", { playerId: player.id, itemId, quality: normalizedQuality, quantity });
    }
  }

  private removeInventory(player: PlayerState, itemId: string, quality: Quality, qualityScore: number, affixId: string | undefined, quantity: number) {
    const item = this.formulas.catalog.getItem(itemId);
    const normalizedQuality = item?.qualityEnabled ? quality : "common";
    const normalizedScore = item?.qualityEnabled ? qualityScore || defaultQualityScore(normalizedQuality) : 0;
    const normalizedAffixId = item?.qualityEnabled ? affixId : undefined;
    const key = inventoryStackKey({ itemId, quality: normalizedQuality, qualityScore: normalizedScore, affixId: normalizedAffixId });
    const current = player.inventory.get(key);
    if (!current || current.quantity < quantity) {
      throw new GameError("背包数量不足");
    }
    const nextQuantity = current.quantity - quantity;
    if (nextQuantity === 0) {
      player.inventory.delete(key);
    } else {
      player.inventory.set(key, {
        ...current,
        quantity: nextQuantity,
        itemHash: itemHash({ itemId, quality: normalizedQuality, qualityScore: normalizedScore, affixId: normalizedAffixId, quantity: nextQuantity })
      });
    }
    log("inventory", "remove", { playerId: player.id, itemId, quality: normalizedQuality, quantity });
  }

  private removeAnyQualityInventory(player: PlayerState, itemId: string, quantity: number) {
    let remaining = quantity;
    const stacks = [...player.inventory.values()].filter((stack) => stack.itemId === itemId && stack.quantity > 0).sort((a, b) => a.qualityScore - b.qualityScore);
    const available = stacks.reduce((sum, stack) => sum + stack.quantity, 0);
    if (available < quantity) {
      throw new GameError("材料不足");
    }
    for (const stack of stacks) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, stack.quantity);
      this.removeInventory(player, stack.itemId, stack.quality, stack.qualityScore, stack.affixId, take);
      remaining -= take;
    }
  }

  private hasItem(player: PlayerState, itemId: string) {
    return [...player.inventory.values()].some((stack) => stack.itemId === itemId && stack.quantity > 0);
  }

  private findPlot(player: PlayerState, plotId: string) {
    const plot = player.plots.find((entry) => entry.id === plotId);
    if (!plot) {
      throw new GameError("地块不存在");
    }
    this.refreshPlot(plot);
    return plot;
  }

  private refreshPlot(plot: PlotState) {
    if (plot.status === "growing" && plot.readyAt && Date.now() >= new Date(plot.readyAt).getTime()) {
      plot.status = "ready";
    }
  }

  private clearPlot(plot: PlotState) {
    plot.status = "empty";
    plot.seedId = undefined;
    plot.cropId = undefined;
    plot.quality = undefined;
    plot.qualityScore = undefined;
    plot.affixId = undefined;
    plot.plantedAt = undefined;
    plot.readyAt = undefined;
    plot.harvestQty = undefined;
    plot.stealableQty = undefined;
    plot.stolenBy = [];
  }

  private touch(player: PlayerState) {
    this.serverRevision += 1;
    player.serverRevision = this.serverRevision;
    for (const plot of player.plots) {
      this.refreshPlot(plot);
    }
    player.progression.fishingLevel = this.formulas.fishing.level(player.stats.fishCaught);
    player.progression.farmingLevel = this.formulas.farming.level(player.stats.cropsHarvested);
    player.progression.rodLevel = this.currentRodLevel(player);
    player.saveHash = saveHash({
      id: player.id,
      coins: player.coins,
      inventory: [...player.inventory.values()],
      plots: player.plots,
      fishingTasks: player.fishingTasks,
      progression: player.progression,
      stats: player.stats,
      serverRevision: player.serverRevision
    });
    void this.repository?.savePlayer(this.snapshotPlayer(player)).catch((error: unknown) => {
      warn("server", "player_persist_failed", { playerId: player.id, message: error instanceof Error ? error.message : "unknown repository error" });
    });
  }

  private snapshotPlayer(player: PlayerState): PlayerSnapshot {
    for (const plot of player.plots) {
      this.refreshPlot(plot);
    }
    return {
      public: this.toPublic(player),
      coins: player.coins,
      inventory: [...player.inventory.values()].sort((a, b) => inventoryStackKey(a).localeCompare(inventoryStackKey(b))),
      plots: player.plots.map((plot) => ({ ...plot, stolenBy: [...(plot.stolenBy ?? [])] })),
      fishingTasks: [...player.fishingTasks],
      fishingTask: player.fishingTasks[0],
      progression: {
        ...player.progression,
        activeCharms: [...player.progression.activeCharms],
        guideCompleted: [...player.progression.guideCompleted]
      },
      serverRevision: player.serverRevision,
      saveHash: player.saveHash
    };
  }

  private toPublic(player: PlayerState, market = this.market()): PlayerPublic {
    const assetValue = this.formulas.market.assetValue(player.coins, [...player.inventory.values()], market);
    return {
      id: player.id,
      nickname: player.nickname,
      color: player.color,
      tags: player.tags,
      online: player.online,
      lastSeenAt: player.lastSeenAt,
      assetValue,
      stats: { ...player.stats }
    };
  }

  private weather(date = new Date()): WeatherState {
    return this.formulas.world.weather(date, this.region);
  }

  private season(date = new Date()): SeasonState {
    return this.formulas.world.season(date);
  }

  private bumpSupply(key: string, quantity: number) {
    const current = this.marketSupplyEMA.get(key) ?? 1;
    const pressure = quantity * 0.02 * this.season().supplyVolatility;
    const next = Math.max(0.4, Math.min(2.5, current - pressure));
    this.marketSupplyEMA.set(key, next);
  }

  private decayMarketSupply() {
    const now = Date.now();
    if (now - this.lastMarketDecayAt < 15 * 60 * 1000) {
      return;
    }
    this.lastMarketDecayAt = now;
    for (const [key, value] of this.marketSupplyEMA.entries()) {
      const next = value + (1 - value) * 0.05;
      this.marketSupplyEMA.set(key, Math.round(next * 1000) / 1000);
    }
  }

  private recordMarketPrice(key: string, price: number) {
    const history = this.marketPriceHistory.get(key) ?? [];
    const next = history[history.length - 1] === price ? history : [...history, price].slice(-3);
    this.marketPriceHistory.set(key, next);
    return next;
  }

  private announceReadyCrops() {
    for (const player of this.players.values()) {
      let changed = false;
      for (const plot of player.plots) {
        const wasGrowing = plot.status === "growing";
        this.refreshPlot(plot);
        if (!wasGrowing || plot.status !== "ready" || !plot.cropId) continue;
        const noticeKey = `${player.id}:${plot.id}:${plot.readyAt ?? "ready"}`;
        if (this.cropReadyNotices.has(noticeKey)) continue;
        this.cropReadyNotices.add(noticeKey);
        const crop = this.formulas.catalog.getItem(plot.cropId);
        void this.sendPersonalEvent(player.id, cropReadyEvent(crop?.name ?? plot.cropId, plot.harvestQty ?? 1));
        changed = true;
      }
      if (changed) {
        this.touch(player);
      }
    }
  }

  private announceWeatherChange() {
    const weather = this.weather();
    if (weather.kind === this.lastWeatherKind) return;
    this.lastWeatherKind = weather.kind;
    void this.broadcastWorldEvent(weatherEvent(this.systemPublic(), weather.label));
  }

  private announceSeasonChange() {
    const season = this.season();
    if (season.id === this.lastSeasonId) return;
    this.lastSeasonId = season.id;
    const announcer: PlayerPublic = {
      id: "system_world",
      nickname: "涓栫晫",
      color: "#f2df7b",
      tags: ["鍏憡"],
      online: true,
      lastSeenAt: new Date().toISOString(),
      assetValue: 0,
      stats: { fishCaught: 0, cropsHarvested: 0, steals: 0 }
    };
    void this.broadcastWorldEvent(seasonEvent(announcer, season.label, season.trait));
  }

  private announceLeaderboardMilestone() {
    const leader = this.leaderboard()[0];
    if (!leader) return;
    if (!this.lastTopAssetPlayerId) {
      this.lastTopAssetPlayerId = leader.id;
      return;
    }
    if (leader.id === this.lastTopAssetPlayerId) return;
    this.lastTopAssetPlayerId = leader.id;
    void this.broadcastWorldEvent(rankMilestoneEvent(leader, leader.assetValue));
  }

  private systemPublic(): PlayerPublic {
    return {
      id: "system_world",
      nickname: "世界",
      color: "#f2df7b",
      tags: ["公告"],
      online: true,
      lastSeenAt: new Date().toISOString(),
      assetValue: 0,
      stats: { fishCaught: 0, cropsHarvested: 0, steals: 0 }
    };
  }

  private broadcast() {
    const world = this.snapshotWorld();
    for (const [playerId, peers] of this.sockets.entries()) {
      const player = this.players.get(playerId);
      for (const socket of peers) {
        this.send(socket, "tick", {
          player: player ? this.snapshotPlayer(player) : undefined,
          world
        });
      }
    }
    log("broadcast", "tick", { peers: [...this.sockets.values()].reduce((sum, peers) => sum + peers.size, 0), revision: world.serverRevision });
  }

  private broadcastPublic(type: string, payload: unknown) {
    const message = JSON.stringify({ type, payload, at: new Date().toISOString() });
    for (const peers of this.sockets.values()) {
      for (const socket of peers) {
        socket.send(message);
      }
    }
  }

  private async broadcastWorldEvent(event: FeedMessage) {
    const rendered = await templateBroadcastAdapter.render(event);
    try {
      await this.repository?.saveFeedMessage(rendered);
    } catch (error) {
      warn("broadcast", "feed_persist_failed", { id: rendered.id, message: error instanceof Error ? error.message : "unknown repository error" });
    }
    this.broadcastPublic("world_event", rendered);
    log("broadcast", "world_event", { id: rendered.id, kind: rendered.kind, actorId: rendered.actorId });
  }

  private async sendPersonalEvent(playerId: string, event: FeedMessage) {
    try {
      await this.repository?.saveFeedMessage(event);
    } catch (error) {
      warn("broadcast", "personal_feed_persist_failed", { id: event.id, playerId, message: error instanceof Error ? error.message : "unknown repository error" });
    }
    const peers = this.sockets.get(playerId);
    if (!peers) return;
    for (const socket of peers) {
      this.send(socket, "personal_event", event);
    }
    log("broadcast", "personal_event", { id: event.id, kind: event.kind, playerId });
  }

  private send(socket: SocketLike, type: string, payload: unknown) {
    socket.send(JSON.stringify({ type, payload, at: new Date().toISOString() }));
  }

  private pickColor(input: string) {
    const palette = ["#6ab0ff", "#70c36b", "#f2b84b", "#d96c75", "#a781ff", "#52c7b8"];
    const score = [...input].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    return palette[score % palette.length];
  }
}

class GameError extends Error {}

function semverGte(version: string, minimum: string) {
  const parse = (value: string) => value.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const a = parse(version);
  const b = parse(minimum);
  for (let i = 0; i < 3; i += 1) {
    if ((a[i] ?? 0) > (b[i] ?? 0)) return true;
    if ((a[i] ?? 0) < (b[i] ?? 0)) return false;
  }
  return true;
}
