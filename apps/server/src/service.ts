import {
  QUALITIES,
  SERVER_TICK_MS,
  STARTING_COINS,
  defaultFormulaKernel,
  itemHash,
  resultHash,
  saveHash
} from "@synergy/shared";
import type {
  ActionResponse,
  BootstrapResponse,
  FeedMessage,
  FishingTask,
  InventoryStack,
  MarketPrice,
  PlayerPublic,
  PlayerSnapshot,
  PlotState,
  Quality,
  SeasonState,
  WeatherState,
  WorldSnapshot
} from "@synergy/shared";
import { SeededRng, randomId } from "@synergy/shared";
import { largeSaleEvent, presenceEvent, rareFishingEvent, stealEvent, templateBroadcastAdapter } from "./broadcast.js";
import { log, warn } from "./logging.js";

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
  fishingTask?: FishingTask;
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

  start() {
    this.ensureDemoFriends();
    this.tick = setInterval(() => {
      this.decayMarketSupply();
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

  bootstrap(playerId: string, nickname?: string): BootstrapResponse {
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

  connect(playerId: string, socket: SocketLike) {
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

  startFishing(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; baitItemId?: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      if (player.fishingTask?.status === "active") {
        throw new GameError("已有钓鱼任务正在进行");
      }
      if (body.baitItemId) {
        this.removeInventory(player, body.baitItemId, "common", 1);
      }
      const rng = new SeededRng(`${playerId}:${body.clientActionId}:${Date.now()}`);
      const durationSeconds = this.formulas.fishing.durationSecondsForPlayer(rng, player.stats.fishCaught);
      const now = new Date();
      const endsAt = new Date(now.getTime() + durationSeconds * 1000);
      const task: FishingTask = {
        id: randomId("fish", () => rng.next()),
        status: "active",
        startsAt: now.toISOString(),
        endsAt: endsAt.toISOString(),
        durationSeconds,
        rodPower: this.hasItem(player, "copper_rod") ? 2 : 1,
        baitItemId: body.baitItemId,
        seed: `${playerId}:${body.clientActionId}`
      };
      player.fishingTask = task;
      this.touch(player);
      log("fishing", "start", { playerId, taskId: task.id, durationSeconds });
      return this.response(player, "钓鱼开始", { task, player: this.snapshotPlayer(player) });
    });
  }

  claimFishing(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; taskId: string }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const task = player.fishingTask;
      if (!task || task.id !== body.taskId || task.status !== "active") {
        throw new GameError("没有可结算的钓鱼任务");
      }
      if (Date.now() < new Date(task.endsAt).getTime()) {
        throw new GameError("钓鱼还没结束");
      }
      const rng = new SeededRng(task.seed);
      const loot = this.formulas.fishing.loot(rng, this.weather(), this.season()).map((drop) => ({
        ...drop,
        quantity: drop.quantity + (task.rodPower > 1 && drop.itemId.endsWith("_seed") ? 1 : 0)
      }));
      for (const drop of loot) {
        this.addInventory(player, drop.itemId, drop.quality, drop.quantity);
        const item = this.formulas.catalog.getItem(drop.itemId);
        if (item?.type === "fish") {
          player.stats.fishCaught += drop.quantity;
          const event = rareFishingEvent(this.toPublic(player), item.name, drop.quality);
          if (event) {
            void this.broadcastWorldEvent(event);
          }
        }
      }
      task.status = "claimed";
      player.fishingTask = undefined;
      this.touch(player);
      log("fishing", "claim", { playerId, taskId: task.id, loot });
      return this.response(player, "钓鱼结算完成", { loot, player: this.snapshotPlayer(player) });
    });
  }

  plant(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; plotId: string; seedItemId: string; quality: Quality }) {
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
      this.removeInventory(player, body.seedItemId, body.quality, 1);
      const now = new Date();
      const growSeconds = this.formulas.farming.growSeconds(seed, body.quality, this.weather(), this.season(), plot.plotCoeff);
      plot.status = "growing";
      plot.seedId = body.seedItemId;
      plot.cropId = crop.id;
      plot.quality = body.quality;
      plot.plantedAt = now.toISOString();
      plot.readyAt = new Date(now.getTime() + growSeconds * 1000).toISOString();
      plot.harvestQty = this.formulas.farming.harvestQuantity(body.quality);
      plot.stealableQty = Math.min(1, plot.harvestQty);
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
        this.addInventory(player, plot.cropId, plot.quality, qty);
        player.stats.cropsHarvested += qty;
      }
      const harvested = { itemId: plot.cropId, quality: plot.quality, quantity: qty };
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
      const plot = this.findPlot(target, body.plotId);
      this.refreshPlot(plot);
      if (plot.status !== "ready" || !plot.cropId || !plot.quality || !plot.stealableQty || plot.stealableQty <= 0) {
        throw new GameError("这块地没有可偷产物");
      }
      if (plot.stolenBy?.includes(player.id)) {
        throw new GameError("你已经偷过这块地");
      }
      plot.stealableQty -= 1;
      plot.harvestQty = Math.max(0, (plot.harvestQty ?? 1) - 1);
      plot.stolenBy = [...(plot.stolenBy ?? []), player.id];
      this.addInventory(player, plot.cropId, plot.quality, 1);
      player.stats.steals += 1;
      const stolenItem = this.formulas.catalog.getItem(plot.cropId);
      this.touch(target);
      this.touch(player);
      log("farming", "steal", { playerId, targetPlayerId: target.id, plotId: plot.id, itemId: plot.cropId });
      if (stolenItem) {
        void this.broadcastWorldEvent(stealEvent(this.toPublic(player), this.toPublic(target), stolenItem.name, plot.quality));
      }
      return this.response(player, "偷菜成功", { stolen: { itemId: plot.cropId, quality: plot.quality, quantity: 1 }, player: this.snapshotPlayer(player), target: this.toPublic(target) });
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

  sell(playerId: string, body: { clientActionId: string; version?: string; atlasHash?: string; itemId: string; quality: Quality; quantity: number }) {
    return this.withIdempotency(playerId, body.clientActionId, body, () => {
      this.assertVersion(body.version, body.atlasHash);
      const player = this.ensurePlayer(playerId);
      const item = this.formulas.catalog.getItem(body.itemId);
      if (!item) {
        throw new GameError("物品不存在");
      }
      this.removeInventory(player, body.itemId, body.quality, body.quantity);
      const price = this.market().find((entry) => entry.itemId === body.itemId && entry.quality === body.quality);
      const gain = (price?.price ?? item.basePrice) * body.quantity;
      player.coins += gain;
      this.bumpSupply(`${body.itemId}:${body.quality}`, body.quantity);
      this.touch(player);
      log("market", "sell", { playerId, itemId: body.itemId, quality: body.quality, quantity: body.quantity, gain });
      const event = largeSaleEvent(this.toPublic(player), gain);
      if (event) {
        void this.broadcastWorldEvent(event);
      }
      return this.response(player, "出售成功", { gain, player: this.snapshotPlayer(player), market: this.market() });
    });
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
    return this.formulas.meta.atlas.flatMap((item) =>
      QUALITIES.map((quality) => {
        const key = `${item.id}:${quality}`;
        return this.formulas.market.price(item, quality, weather, season, this.marketSupplyEMA.get(key) ?? 1);
      })
    );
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
      serverRevision: this.serverRevision,
      saveHash: "",
      stats: { fishCaught: 0, cropsHarvested: 0, steals: 0 }
    };
    this.addInventory(player, "turnip_seed", "common", 3, false);
    this.addInventory(player, "lotus_seed", "fine", 1, false);
    this.addInventory(player, "driftwood_bait", "common", 2, false);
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

  private withIdempotency<T>(playerId: string, clientActionId: string, body: unknown, action: () => ActionResponse<T>): ActionResponse<T> {
    const key = `${playerId}:${clientActionId}`;
    const cached = this.idempotency.get(key) as ActionResponse<T> | undefined;
    if (cached) {
      log("validation", "idempotency_replay", { playerId, clientActionId });
      return cached;
    }
    try {
      const result = action();
      this.idempotency.set(key, result as ActionResponse<unknown>);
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

  private addInventory(player: PlayerState, itemId: string, quality: Quality, quantity: number, bump = true) {
    if (quantity <= 0) return;
    const item = this.formulas.catalog.getItem(itemId);
    if (!item) {
      throw new GameError("物品不存在");
    }
    const normalizedQuality = item.qualityEnabled ? quality : "common";
    const key = `${itemId}:${normalizedQuality}`;
    const current = player.inventory.get(key);
    const nextQuantity = (current?.quantity ?? 0) + quantity;
    player.inventory.set(key, {
      itemId,
      quality: normalizedQuality,
      quantity: nextQuantity,
      itemHash: itemHash({ itemId, quality: normalizedQuality, quantity: nextQuantity })
    });
    if (bump) {
      log("inventory", "add", { playerId: player.id, itemId, quality: normalizedQuality, quantity });
    }
  }

  private removeInventory(player: PlayerState, itemId: string, quality: Quality, quantity: number) {
    const item = this.formulas.catalog.getItem(itemId);
    const normalizedQuality = item?.qualityEnabled ? quality : "common";
    const key = `${itemId}:${normalizedQuality}`;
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
        itemHash: itemHash({ itemId, quality: normalizedQuality, quantity: nextQuantity })
      });
    }
    log("inventory", "remove", { playerId: player.id, itemId, quality: normalizedQuality, quantity });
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
    player.saveHash = saveHash({
      id: player.id,
      coins: player.coins,
      inventory: [...player.inventory.values()],
      plots: player.plots,
      fishingTask: player.fishingTask,
      stats: player.stats,
      serverRevision: player.serverRevision
    });
  }

  private snapshotPlayer(player: PlayerState): PlayerSnapshot {
    for (const plot of player.plots) {
      this.refreshPlot(plot);
    }
    return {
      public: this.toPublic(player),
      coins: player.coins,
      inventory: [...player.inventory.values()].sort((a, b) => `${a.itemId}:${a.quality}`.localeCompare(`${b.itemId}:${b.quality}`)),
      plots: player.plots.map((plot) => ({ ...plot, stolenBy: [...(plot.stolenBy ?? [])] })),
      fishingTask: player.fishingTask,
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
    const next = Math.max(0.65, Math.min(1.45, current * 0.92 - quantity * 0.005));
    this.marketSupplyEMA.set(key, next);
  }

  private decayMarketSupply() {
    for (const [key, value] of this.marketSupplyEMA.entries()) {
      const next = value + (1 - value) * 0.05;
      this.marketSupplyEMA.set(key, Math.round(next * 1000) / 1000);
    }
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
    this.broadcastPublic("world_event", rendered);
    log("broadcast", "world_event", { id: rendered.id, kind: rendered.kind, actorId: rendered.actorId });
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
