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
import { VISUAL_REQUIREMENTS } from "@synergy/visual-spec";
import { QUALITY_LABEL, getAtlasItem } from "@synergy/shared";
import type { InventoryStack, PlayerPublic, PlayerSnapshot, PlotState, Quality, WorldSnapshot } from "@synergy/shared";

export type SyncState = "loading" | "online" | "offline" | "syncing";

export interface ToastState {
  kind: "ok" | "warn";
  message: string;
}

export interface GameScreenProps {
  player: PlayerSnapshot;
  world: WorldSnapshot;
  sync: SyncState;
  toast: ToastState;
  now: number;
  useBait: boolean;
  selectedSeed: string;
  selectedSell: string;
  seedOptions: InventoryStack[];
  sellOptions: InventoryStack[];
  marketPrice: Map<string, number>;
  assetValue: number;
  fishingProgress: number;
  currentTip: string;
  avatarDirection: "left" | "right" | "down";
  readyFishing: boolean | undefined;
  onUseBaitChange(value: boolean): void;
  onSelectedSeedChange(value: string): void;
  onSelectedSellChange(value: string): void;
  onStartFishing(): void;
  onClaimFishing(): void;
  onPlant(plotId: string): void;
  onHarvest(plotId: string): void;
  onUnlock(plotId: string): void;
  onSellSelected(): void;
  onSteal(friend: PlayerPublic): void;
}

export function GameScreen(props: GameScreenProps) {
  const {
    player,
    world,
    sync,
    toast,
    now,
    useBait,
    selectedSeed,
    selectedSell,
    seedOptions,
    sellOptions,
    marketPrice,
    assetValue,
    fishingProgress,
    currentTip,
    avatarDirection,
    readyFishing,
    onUseBaitChange,
    onSelectedSeedChange,
    onSelectedSellChange,
    onStartFishing,
    onClaimFishing,
    onPlant,
    onHarvest,
    onUnlock,
    onSellSelected,
    onSteal
  } = props;

  return (
    <main className="app-shell" data-visual-requirements={VISUAL_REQUIREMENTS.length}>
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
                onPlant={() => onPlant(plot.id)}
                onHarvest={() => onHarvest(plot.id)}
                onUnlock={() => onUnlock(plot.id)}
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
              <input type="checkbox" checked={useBait} onChange={(event) => onUseBaitChange(event.target.checked)} />
              <span>使用漂木鱼饵</span>
            </label>
            {!player.fishingTask ? (
              <button className="primary" type="button" onClick={onStartFishing}>
                <Fish size={18} /> 开始钓鱼
              </button>
            ) : (
              <button className="primary" type="button" onClick={onClaimFishing} disabled={!readyFishing}>
                <RefreshCw size={18} /> 结算钓鱼
              </button>
            )}
          </div>

          <div className="field-tools">
            <label>
              <span>播种</span>
              <select value={selectedSeed} onChange={(event) => onSelectedSeedChange(event.target.value)}>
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
            <select value={selectedSell} onChange={(event) => onSelectedSellChange(event.target.value)}>
              {sellOptions.map((stack) => (
                <option key={stackKey(stack)} value={stackKey(stack)}>
                  {itemName(stack.itemId)} / {QUALITY_LABEL[stack.quality]} / {marketPrice.get(stackKey(stack)) ?? 0} 金
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={onSellSelected} disabled={!selectedSell}>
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
            {world.players
              .filter((friend) => friend.id !== player.public.id)
              .slice(0, 5)
              .map((friend) => (
                <article key={friend.id} className="friend-row">
                  <span className="avatar-dot" style={{ backgroundColor: friend.color }} aria-hidden="true" />
                  <div>
                    <h3>{friend.nickname}</h3>
                    <p>{friend.online ? "在线" : "离线"} / 资产 {friend.assetValue}</p>
                  </div>
                  <button type="button" onClick={() => onSteal(friend)}>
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

function stackKey(stack: Pick<InventoryStack, "itemId" | "quality">) {
  return `${stack.itemId}:${stack.quality}`;
}

export function parseStackKey(value: string): { itemId: string; quality: Quality } | undefined {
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

export function progressBetween(start: string, end: string, now: number) {
  const starts = new Date(start).getTime();
  const ends = new Date(end).getTime();
  if (Number.isNaN(starts) || Number.isNaN(ends) || ends <= starts) return 0;
  return Math.max(0, Math.min(1, (now - starts) / (ends - starts)));
}

export function progressForPlot(plot: PlotState, now: number) {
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
