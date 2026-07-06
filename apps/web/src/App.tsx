import {
  Backpack,
  CloudSun,
  Coins,
  Fish,
  Hand,
  RefreshCw,
  Satellite,
  ShoppingBasket,
  Sprout,
  Trophy,
  UserRound,
  Wheat,
  Wifi,
  WifiOff
} from "lucide-react";
import {
  DEFAULT_ATLAS,
  QUALITY_LABEL,
  calculateAssetValue,
  getAtlasItem
} from "@synergy/shared";
import type { ActionResponse, BootstrapResponse, InventoryStack, PlayerPublic, PlayerSnapshot, PlotState, Quality, WorldSnapshot } from "@synergy/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { bootstrap, getPlayerId, getPublicFarm, makeActionPayload, openSyncSocket, postAction } from "./api";
import type { PublicFarmResponse } from "./api";
import { addPendingAction, listPendingActions, loadSnapshot, removePendingAction, saveSnapshot } from "./storage";

type SyncState = "loading" | "online" | "offline" | "syncing";

interface ToastState {
  kind: "ok" | "warn";
  message: string;
}

export function App() {
  const [player, setPlayer] = useState<PlayerSnapshot>();
  const [world, setWorld] = useState<WorldSnapshot>();
  const [sync, setSync] = useState<SyncState>("loading");
  const [toast, setToast] = useState<ToastState>({ kind: "ok", message: "正在连接世界时钟" });
  const [now, setNow] = useState(() => Date.now());
  const [useBait, setUseBait] = useState(false);
  const [selectedSeed, setSelectedSeed] = useState("");
  const [selectedSell, setSelectedSell] = useState("");
  const [friendFarm, setFriendFarm] = useState<PublicFarmResponse>();
  const [tipsIndex, setTipsIndex] = useState(0);

  const refresh = useCallback(async () => {
    setSync((value) => (value === "offline" ? "syncing" : value));
    try {
      const snapshot = await bootstrap();
      applySnapshot(snapshot, setPlayer, setWorld);
      await saveSnapshot(snapshot);
      setSync("online");
      setToast({ kind: "ok", message: "同步完成" });
      await flushPending(snapshot.world, setPlayer, setWorld, setToast);
    } catch (error) {
      setSync("offline");
      setToast({ kind: "warn", message: "网络不可用，显示最近缓存" });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadSnapshot().then((cached) => {
      if (cached && !cancelled) {
        applySnapshot(cached, setPlayer, setWorld);
        setToast({ kind: "ok", message: "已载入本地备份" });
      }
    });
    refresh();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const syncTimer = window.setInterval(refresh, 60_000);
    const focus = () => refresh();
    window.addEventListener("focus", focus);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(syncTimer);
      window.removeEventListener("focus", focus);
    };
  }, [refresh]);

  useEffect(() => {
    const playerId = getPlayerId();
    const socket = openSyncSocket(playerId, (event) => {
      const message = JSON.parse(event.data) as { type: string; payload: BootstrapResponse | { player?: PlayerSnapshot; world: WorldSnapshot } };
      if (message.type === "bootstrap") {
        const payload = message.payload as BootstrapResponse;
        applySnapshot(payload, setPlayer, setWorld);
        void saveSnapshot(payload);
      }
      if (message.type === "tick") {
        const payload = message.payload as { player?: PlayerSnapshot; world: WorldSnapshot };
        if (payload.player) setPlayer(payload.player);
        setWorld(payload.world);
      }
      setSync("online");
    });
    socket.addEventListener("open", () => setSync("online"));
    socket.addEventListener("close", () => setSync("offline"));
    socket.addEventListener("error", () => setSync("offline"));
    return () => socket.close();
  }, []);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (event.key.toLowerCase() === "f") {
        void startFishing();
      }
      if (event.key.toLowerCase() === "h") {
        const plot = player?.plots.find((entry) => progressForPlot(entry, now) >= 1);
        if (plot) void harvest(plot.id);
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });

  useEffect(() => {
    const timer = window.setInterval(() => setTipsIndex((value) => value + 1), 7000);
    return () => window.clearInterval(timer);
  }, []);

  const seedOptions = useMemo(() => {
    return (player?.inventory ?? []).filter((stack) => getAtlasItem(stack.itemId)?.type === "seed" && stack.quantity > 0);
  }, [player]);

  const sellOptions = useMemo(() => {
    return (player?.inventory ?? []).filter((stack) => stack.quantity > 0);
  }, [player]);

  useEffect(() => {
    if (!selectedSeed && seedOptions[0]) {
      setSelectedSeed(stackKey(seedOptions[0]));
    }
    if (!selectedSell && sellOptions[0]) {
      setSelectedSell(stackKey(sellOptions[0]));
    }
  }, [seedOptions, selectedSeed, selectedSell, sellOptions]);

  const marketPrice = useMemo(() => new Map((world?.market ?? []).map((entry) => [`${entry.itemId}:${entry.quality}`, entry.price])), [world]);
  const assetValue = player && world ? calculateAssetValue(player.coins, player.inventory, world.market) : 0;
  const fishingProgress = player?.fishingTask ? progressBetween(player.fishingTask.startsAt, player.fishingTask.endsAt, now) : 0;
  const currentTip = world ? tips(world)[tipsIndex % tips(world).length] : "正在读取图鉴";
  const avatarDirection = player?.fishingTask ? "left" : player?.plots.some((plot) => progressForPlot(plot, now) >= 1) ? "down" : "right";
  const readyFishing = player?.fishingTask && fishingProgress >= 1;

  async function startFishing() {
    const baitAvailable = (player?.inventory ?? []).some((stack) => stack.itemId === "driftwood_bait" && stack.quantity > 0);
    await action<{ player: PlayerSnapshot }>("/actions/fishing/start", {
      baitItemId: useBait && baitAvailable ? "driftwood_bait" : undefined
    });
  }

  async function claimFishing() {
    if (!player?.fishingTask) return;
    await action<{ player: PlayerSnapshot; loot: InventoryStack[] }>("/actions/fishing/claim", { taskId: player.fishingTask.id });
  }

  async function plant(plotId: string) {
    const stack = parseStackKey(selectedSeed);
    if (!stack) return;
    await action<{ player: PlayerSnapshot }>("/plots/plant", {
      plotId,
      seedItemId: stack.itemId,
      quality: stack.quality
    });
  }

  async function harvest(plotId: string) {
    await action<{ player: PlayerSnapshot }>("/plots/harvest", { plotId });
  }

  async function unlock(plotId: string) {
    await action<{ player: PlayerSnapshot }>("/plots/unlock", { plotId });
  }

  async function sellSelected() {
    const stack = parseStackKey(selectedSell);
    if (!stack) return;
    await action<{ player: PlayerSnapshot; gain: number }>("/market/sell", {
      itemId: stack.itemId,
      quality: stack.quality,
      quantity: 1
    });
  }

  async function steal(friend: PlayerPublic) {
    try {
      const farm = friendFarm?.public.id === friend.id ? friendFarm : await getPublicFarm(friend.id);
      setFriendFarm(farm);
      const target = farm.plots.find((plot) => plot.stealableQty > 0) ?? farm.plots.find((plot) => plot.status === "ready");
      if (!target) {
        setToast({ kind: "warn", message: "这位群友暂无可偷作物" });
        return;
      }
      await action<{ player: PlayerSnapshot }>("/plots/steal", {
        targetPlayerId: friend.id,
        plotId: target.id
      });
    } catch {
      setToast({ kind: "warn", message: "群友农场读取失败" });
    }
  }

  async function action<T>(path: string, extra: Record<string, unknown>) {
    if (!world) return;
    const payload = makeActionPayload(extra, world);
    setSync("syncing");
    try {
      const result = await postAction<T>(path, payload);
      applyActionResult(result, setPlayer, setWorld);
      setToast({ kind: result.ok ? "ok" : "warn", message: result.message });
      setSync("online");
      const snapshot = await bootstrap();
      applySnapshot(snapshot, setPlayer, setWorld);
      await saveSnapshot(snapshot);
    } catch {
      await addPendingAction(path, payload);
      setSync("offline");
      setToast({ kind: "warn", message: "操作已缓存，恢复连接后重试" });
    }
  }

  if (!player || !world) {
    return (
      <main className="boot-screen">
        <div className="pixel-loader" aria-hidden="true" />
        <h1>Synergy</h1>
        <p>连接服务端权威世界...</p>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <section className="top-strip" aria-label="玩家概览">
        <div className="identity">
          <span className="avatar-dot" style={{ backgroundColor: player.public.color }} aria-hidden="true" />
          <div>
            <h1>{player.public.nickname}</h1>
            <p>{player.public.tags.join(" / ")}</p>
          </div>
        </div>
        <StatusPill sync={sync} />
        <Metric icon={<Coins size={18} />} label="金币" value={player.coins.toString()} />
        <Metric icon={<Trophy size={18} />} label="资产" value={assetValue.toString()} />
        <Metric icon={<Satellite size={18} />} label="版本" value={world.version} />
      </section>

      <section className="game-grid">
        <div className="stage" aria-label="农场和鱼塘">
          <div className="pond" aria-hidden="true">
            <div className="water-line" />
            <div className="dock" />
            <div className="fish-pixel fish-a" />
            <div className="fish-pixel fish-b" />
          </div>
          <div className={`pixel-person facing-${avatarDirection}`} aria-label={`人物朝向${avatarDirection}`} />
          <div className="plot-grid">
            {player.plots.map((plot) => (
              <PlotTile
                key={plot.id}
                plot={plot}
                now={now}
                selectedSeed={selectedSeed}
                onPlant={() => plant(plot.id)}
                onHarvest={() => harvest(plot.id)}
                onUnlock={() => unlock(plot.id)}
              />
            ))}
          </div>
        </div>

        <section className="action-panel" aria-labelledby="actions-title">
          <h2 id="actions-title">
            <Fish size={20} /> 行动
          </h2>
          <div className="fishing-box">
            <div>
              <strong>{player.fishingTask ? "正在钓鱼" : "鱼竿空闲"}</strong>
              <p>{player.fishingTask ? `${formatRemaining(player.fishingTask.endsAt, now)} 后可结算` : "钓鱼会产出鱼、种子和少量道具"}</p>
            </div>
            <Progress value={fishingProgress} label="钓鱼进度" />
            <label className="check-row">
              <input type="checkbox" checked={useBait} onChange={(event) => setUseBait(event.target.checked)} />
              <span>使用漂木鱼饵</span>
            </label>
            {!player.fishingTask ? (
              <button className="primary" type="button" onClick={() => startFishing()}>
                <Fish size={18} /> 开始钓鱼
              </button>
            ) : (
              <button className="primary" type="button" onClick={() => claimFishing()} disabled={!readyFishing}>
                <RefreshCw size={18} /> 结算钓鱼
              </button>
            )}
          </div>

          <div className="field-tools">
            <label>
              <span>播种</span>
              <select value={selectedSeed} onChange={(event) => setSelectedSeed(event.target.value)}>
                {seedOptions.map((stack) => (
                  <option key={stackKey(stack)} value={stackKey(stack)}>
                    {itemName(stack.itemId)} / {QUALITY_LABEL[stack.quality]} x{stack.quantity}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="inventory-panel" aria-labelledby="bag-title">
          <h2 id="bag-title">
            <Backpack size={20} /> 背包
          </h2>
          <div className="stack-list">
            {player.inventory.map((stack) => (
              <article key={stackKey(stack)} className="stack-row">
                <span className={`item-sprite type-${getAtlasItem(stack.itemId)?.type ?? "crop"}`} aria-hidden="true" />
                <div>
                  <h3>{itemName(stack.itemId)}</h3>
                  <p>{itemDescription(stack.itemId)}</p>
                </div>
                <strong>{QUALITY_LABEL[stack.quality]} x{stack.quantity}</strong>
              </article>
            ))}
          </div>
        </section>

        <section className="market-panel" aria-labelledby="market-title">
          <h2 id="market-title">
            <ShoppingBasket size={20} /> 市场
          </h2>
          <label>
            <span>出售</span>
            <select value={selectedSell} onChange={(event) => setSelectedSell(event.target.value)}>
              {sellOptions.map((stack) => (
                <option key={stackKey(stack)} value={stackKey(stack)}>
                  {itemName(stack.itemId)} / {QUALITY_LABEL[stack.quality]} / {marketPrice.get(stackKey(stack)) ?? 0} 金
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => sellSelected()} disabled={!selectedSell}>
            <Coins size={18} /> 出售 1 个
          </button>
          <div className="price-ticker" aria-label="市场价格">
            {world.market.slice(0, 8).map((price) => (
              <span key={`${price.itemId}:${price.quality}`}>
                {itemName(price.itemId)} {QUALITY_LABEL[price.quality]} {price.price}
              </span>
            ))}
          </div>
        </section>

        <section className="friends-panel" aria-labelledby="friends-title">
          <h2 id="friends-title">
            <UserRound size={20} /> 群友
          </h2>
          <div className="friend-list">
            {world.players.filter((friend) => friend.id !== player.public.id).slice(0, 5).map((friend) => (
              <article key={friend.id} className="friend-row">
                <span className="avatar-dot" style={{ backgroundColor: friend.color }} aria-hidden="true" />
                <div>
                  <h3>{friend.nickname}</h3>
                  <p>{friend.online ? "在线" : "离线"} / 资产 {friend.assetValue}</p>
                </div>
                <button type="button" onClick={() => steal(friend)}>
                  <Hand size={16} /> 偷菜
                </button>
              </article>
            ))}
          </div>
        </section>
      </section>

      <section className="taskbar" aria-label="当前状态">
        <TaskItem icon={<CloudSun size={18} />} label="天气" value={`${world.weather.label} x${world.weather.growTimeMultiplier}`} />
        <TaskItem icon={<Sprout size={18} />} label="赛季" value={`${world.season.label} / ${world.season.trait}`} />
        <TaskItem icon={<Wheat size={18} />} label="作物" value={plotSummary(player.plots, now)} />
        <TaskItem icon={<Fish size={18} />} label="钓鱼" value={player.fishingTask ? `${Math.round(fishingProgress * 100)}%` : "空闲"} />
        <TaskItem icon={<Satellite size={18} />} label="时钟" value={formatClock(world.now)} />
        <TaskItem icon={<Sprout size={18} />} label="提示" value={currentTip} />
      </section>

      <div className={`toast ${toast.kind}`} role="status" aria-live="polite">
        {toast.message}
      </div>
    </main>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="metric">
      {icon}
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function StatusPill({ sync }: { sync: SyncState }) {
  const online = sync === "online";
  return (
    <div className={`status-pill ${sync}`} aria-live="polite">
      {online ? <Wifi size={18} /> : <WifiOff size={18} />}
      <span>{sync === "syncing" ? "同步中" : online ? "在线" : sync === "loading" ? "连接中" : "离线"}</span>
    </div>
  );
}

function PlotTile({ plot, now, selectedSeed, onPlant, onHarvest, onUnlock }: { plot: PlotState; now: number; selectedSeed: string; onPlant: () => void; onHarvest: () => void; onUnlock: () => void }) {
  const progress = progressForPlot(plot, now);
  const crop = plot.cropId ? getAtlasItem(plot.cropId) : undefined;
  return (
    <article className={`plot-tile ${plot.status}`}>
      <span className="soil-pixels" aria-hidden="true" />
      <div className="plot-copy">
        <h3>{plot.status === "locked" ? "锁定地块" : crop?.name ?? "空地"}</h3>
        <p>{plot.status === "growing" ? formatRemaining(plot.readyAt, now) : plot.status === "ready" ? "可收获" : plot.status === "locked" ? `${plot.unlockCost} 金` : "待播种"}</p>
      </div>
      {plot.status === "growing" && <Progress value={progress} label={`${plot.id} 成长进度`} />}
      {plot.status === "empty" && (
        <button type="button" onClick={onPlant} disabled={!selectedSeed}>
          <Sprout size={16} /> 种
        </button>
      )}
      {plot.status === "ready" && (
        <button type="button" onClick={onHarvest}>
          <Wheat size={16} /> 收
        </button>
      )}
      {plot.status === "locked" && (
        <button type="button" onClick={onUnlock}>
          <Coins size={16} /> 解锁
        </button>
      )}
    </article>
  );
}

function Progress({ value, label }: { value: number; label: string }) {
  const percent = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

function TaskItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="task-item">
      {icon}
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function applySnapshot(snapshot: BootstrapResponse, setPlayer: (player: PlayerSnapshot) => void, setWorld: (world: WorldSnapshot) => void) {
  setPlayer(snapshot.player);
  setWorld(snapshot.world);
}

function applyActionResult(result: ActionResponse<unknown>, setPlayer: (player: PlayerSnapshot) => void, setWorld: React.Dispatch<React.SetStateAction<WorldSnapshot | undefined>>) {
  if (!result.ok || !result.data || typeof result.data !== "object") return;
  const data = result.data as { player?: PlayerSnapshot; market?: WorldSnapshot["market"] };
  if (data.player) setPlayer(data.player);
  if (data.market) {
    setWorld((world) => (world ? { ...world, market: data.market! } : world));
  }
}

async function flushPending(world: WorldSnapshot, setPlayer: (player: PlayerSnapshot) => void, setWorld: React.Dispatch<React.SetStateAction<WorldSnapshot | undefined>>, setToast: (toast: ToastState) => void) {
  const pending = await listPendingActions();
  for (const action of pending.slice(0, 5)) {
    try {
      const result = await postAction(action.path, { ...action.payload, atlasHash: world.atlasHash });
      applyActionResult(result, setPlayer, setWorld);
      await removePendingAction(action.id);
    } catch {
      setToast({ kind: "warn", message: "仍有操作等待重试" });
      return;
    }
  }
}

function stackKey(stack: Pick<InventoryStack, "itemId" | "quality">) {
  return `${stack.itemId}:${stack.quality}`;
}

function parseStackKey(value: string): { itemId: string; quality: Quality } | undefined {
  const [itemId, quality] = value.split(":");
  if (!itemId || !quality) return undefined;
  return { itemId, quality: quality as Quality };
}

function itemName(itemId: string) {
  return getAtlasItem(itemId)?.name ?? itemId;
}

function itemDescription(itemId: string) {
  return getAtlasItem(itemId)?.description ?? "图鉴缺失";
}

function progressBetween(start: string, end: string, now: number) {
  const starts = new Date(start).getTime();
  const ends = new Date(end).getTime();
  if (Number.isNaN(starts) || Number.isNaN(ends) || ends <= starts) return 0;
  return Math.max(0, Math.min(1, (now - starts) / (ends - starts)));
}

function progressForPlot(plot: PlotState, now: number) {
  if (plot.status === "ready") return 1;
  if (!plot.plantedAt || !plot.readyAt) return 0;
  return progressBetween(plot.plantedAt, plot.readyAt, now);
}

function formatRemaining(date: string | undefined, now: number) {
  if (!date) return "等待";
  const remaining = Math.max(0, new Date(date).getTime() - now);
  const minutes = Math.floor(remaining / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1000);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatClock(date: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date(date));
}

function plotSummary(plots: PlotState[], now: number) {
  const ready = plots.filter((plot) => progressForPlot(plot, now) >= 1).length;
  const growing = plots.filter((plot) => plot.status === "growing").length;
  return `${ready} 熟 / ${growing} 长`;
}

function tips(world: WorldSnapshot) {
  return [
    `${world.weather.label}天会改变鱼群倾向`,
    `${world.season.trait}影响市场估值`,
    "钓鱼固定带种子，品质由服务端结算",
    "排行榜只认服务端资产"
  ];
}
