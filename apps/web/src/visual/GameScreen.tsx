import {
  Backpack,
  BookOpen,
  CloudSun,
  Coins,
  Fish,
  Hand,
  MessageSquare,
  Radio,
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
import type { FeedMessage, InventoryStack, ItemType, PlayerPublic, PlayerSnapshot, PlotState, Quality, WorldSnapshot } from "@synergy/shared";
import type { ReactNode } from "react";
import type { SyncState, ToastState } from "../appState";

export type InventoryFilter = "all" | ItemType;

export interface GameScreenProps {
  player: PlayerSnapshot;
  world: WorldSnapshot;
  sync: SyncState;
  toast: ToastState;
  now: number;
  useBait: boolean;
  selectedSeed: string;
  selectedSell: string;
  seedPickerPlotId?: string;
  inventoryFilter: InventoryFilter;
  seedOptions: InventoryStack[];
  sellOptions: InventoryStack[];
  marketPrice: Map<string, number>;
  assetValue: number;
  fishingProgress: number;
  currentTip: string;
  avatarDirection: "left" | "right" | "down";
  readyFishing: boolean | undefined;
  personalFeed: FeedMessage[];
  worldFeed: FeedMessage[];
  onUseBaitChange(value: boolean): void;
  onSelectedSeedChange(value: string): void;
  onSelectedSellChange(value: string): void;
  onInventoryFilterChange(value: InventoryFilter): void;
  onStartFishing(): void;
  onClaimFishing(): void;
  onOpenSeedPicker(plotId: string): void;
  onCloseSeedPicker(): void;
  onPlant(plotId: string, seedKey: string): void;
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
    seedPickerPlotId,
    inventoryFilter,
    seedOptions,
    sellOptions,
    marketPrice,
    assetValue,
    fishingProgress,
    currentTip,
    avatarDirection,
    readyFishing,
    personalFeed,
    worldFeed,
    onUseBaitChange,
    onSelectedSeedChange,
    onSelectedSellChange,
    onInventoryFilterChange,
    onStartFishing,
    onClaimFishing,
    onOpenSeedPicker,
    onCloseSeedPicker,
    onPlant,
    onHarvest,
    onUnlock,
    onSellSelected,
    onSteal
  } = props;

  const visibleInventory = player.inventory.filter((stack) => inventoryFilter === "all" || getAtlasItem(stack.itemId)?.type === inventoryFilter);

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
        <Metric icon={<Coins size={18} />} label="金币" value={player.coins.toString()} />
        <Metric icon={<Trophy size={18} />} label="资产" value={assetValue.toString()} />
        <StatusPill sync={sync} />
        <button className="top-action" type="button" disabled>
          <BookOpen size={18} /> 图鉴
        </button>
        <button className="top-action" type="button" disabled>
          <Trophy size={18} /> 排行
        </button>
      </section>

      <section className="layout-grid">
        <section className="stage" aria-label="农场舞台">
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
                seedOptions={seedOptions}
                seedPickerOpen={seedPickerPlotId === plot.id}
                onOpenSeedPicker={() => onOpenSeedPicker(plot.id)}
                onCloseSeedPicker={onCloseSeedPicker}
                onPlant={(seedKey) => onPlant(plot.id, seedKey)}
                onHarvest={() => onHarvest(plot.id)}
                onUnlock={() => onUnlock(plot.id)}
              />
            ))}
          </div>
        </section>

        <section className="action-panel" aria-labelledby="actions-title">
          <h2 id="actions-title">
            <Fish size={20} /> 行动
          </h2>
          <div className="fishing-box">
            <div>
              <strong>{player.fishingTask ? "正在钓鱼" : "鱼竿空闲"}</strong>
              <p>{player.fishingTask ? `${formatRemaining(player.fishingTask.endsAt, now)} 后可结算` : "首次钓鱼 30 秒，前 5 次会加速"}</p>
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

          <label>
            <span>默认种子</span>
            <select value={selectedSeed} onChange={(event) => onSelectedSeedChange(event.target.value)}>
              {seedOptions.map((stack) => (
                <option key={stackKey(stack)} value={stackKey(stack)}>
                  {itemName(stack.itemId)} / {QUALITY_LABEL[stack.quality]} x{stack.quantity}
                </option>
              ))}
            </select>
          </label>
        </section>

        <section className="trade-panel" aria-labelledby="trade-title">
          <h2 id="trade-title">
            <ShoppingBasket size={20} /> 交易区
          </h2>
          <MarketTable world={world} marketPrice={marketPrice} selectedSell={selectedSell} onSelectedSellChange={onSelectedSellChange} onSellSelected={onSellSelected} sellOptions={sellOptions} />
          <InventoryGrid stacks={visibleInventory} filter={inventoryFilter} onFilterChange={onInventoryFilterChange} />
        </section>

        <section className="friends-panel" aria-labelledby="friends-title">
          <h2 id="friends-title">
            <UserRound size={20} /> 群友
          </h2>
          <div className="friend-list">
            {world.players
              .filter((friend) => friend.id !== player.public.id)
              .slice(0, 8)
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

        <FeedPanel className="personal-feed" title="个人消息" icon={<MessageSquare size={20} />} messages={personalFeed} empty="暂无个人消息" />
        <FeedPanel className="world-feed" title="世界频道" icon={<Radio size={20} />} messages={worldFeed} empty="等待全服事件" />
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

function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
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

function PlotTile({
  plot,
  now,
  seedOptions,
  seedPickerOpen,
  onOpenSeedPicker,
  onCloseSeedPicker,
  onPlant,
  onHarvest,
  onUnlock
}: {
  plot: PlotState;
  now: number;
  seedOptions: InventoryStack[];
  seedPickerOpen: boolean;
  onOpenSeedPicker: () => void;
  onCloseSeedPicker: () => void;
  onPlant: (seedKey: string) => void;
  onHarvest: () => void;
  onUnlock: () => void;
}) {
  const progress = progressForPlot(plot, now);
  const crop = plot.cropId ? getAtlasItem(plot.cropId) : undefined;
  return (
    <article className={`plot-tile ${plot.status}`}>
      <span className="soil-pixels" aria-hidden="true" />
      <div className="plot-copy">
        <h3>{plot.status === "locked" ? "锁定地块" : crop?.name ?? "空地"}</h3>
        <p>{plot.status === "growing" ? formatRemaining(plot.readyAt, now) : plot.status === "ready" ? "可收获" : plot.status === "locked" ? `${plot.unlockCost} 金` : "点击播种"}</p>
      </div>
      {plot.status === "growing" && <Progress value={progress} label={`${plot.id} 成长进度`} />}
      {plot.status === "empty" && (
        <button type="button" onClick={onOpenSeedPicker} disabled={seedOptions.length === 0} aria-expanded={seedPickerOpen}>
          <Sprout size={16} /> 播种
        </button>
      )}
      {plot.status === "ready" && (
        <button type="button" onClick={onHarvest}>
          <Wheat size={16} /> 收割
        </button>
      )}
      {plot.status === "locked" && (
        <button type="button" onClick={onUnlock}>
          <Coins size={16} /> 解锁
        </button>
      )}
      {seedPickerOpen && (
        <div className="seed-popover" role="dialog" aria-label={`${plot.id} 种子选择`}>
          <div className="seed-popover-head">
            <strong>选择种子</strong>
            <button type="button" onClick={onCloseSeedPicker} aria-label="关闭种子选择">
              x
            </button>
          </div>
          {seedOptions.map((stack) => (
            <button key={stackKey(stack)} type="button" onClick={() => onPlant(stackKey(stack))}>
              {itemName(stack.itemId)} / {QUALITY_LABEL[stack.quality]} x{stack.quantity}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

function MarketTable({
  world,
  marketPrice,
  selectedSell,
  onSelectedSellChange,
  onSellSelected,
  sellOptions
}: {
  world: WorldSnapshot;
  marketPrice: Map<string, number>;
  selectedSell: string;
  onSelectedSellChange: (value: string) => void;
  onSellSelected: () => void;
  sellOptions: InventoryStack[];
}) {
  return (
    <div className="market-table">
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
      <div className="price-table" role="table" aria-label="动态行情">
        <div className="price-row price-head" role="row">
          <span role="columnheader">物品</span>
          <span role="columnheader">原价</span>
          <span role="columnheader">现价</span>
          <span role="columnheader">涨跌</span>
        </div>
        {world.market.slice(0, 10).map((price) => {
          const item = getAtlasItem(price.itemId);
          const base = item?.basePrice ?? price.price;
          const delta = Math.round((price.price / Math.max(1, base) - 1) * 100);
          return (
            <button
              className={`price-row ${delta >= 0 ? "up" : "down"}`}
              role="row"
              type="button"
              key={`${price.itemId}:${price.quality}`}
              onClick={() => onSelectedSellChange(`${price.itemId}:${price.quality}`)}
              onDoubleClick={onSellSelected}
              title={`供需 EMA ${price.supplyDemandEMA.toFixed(2)}`}
            >
              <span role="cell">{itemName(price.itemId)} {QUALITY_LABEL[price.quality]}</span>
              <span role="cell">{base}</span>
              <span role="cell">{price.price}</span>
              <span role="cell">{delta >= 0 ? "+" : ""}{delta}%</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function InventoryGrid({ stacks, filter, onFilterChange }: { stacks: InventoryStack[]; filter: InventoryFilter; onFilterChange: (value: InventoryFilter) => void }) {
  const filters: Array<{ value: InventoryFilter; label: string }> = [
    { value: "all", label: "全部" },
    { value: "fish", label: "鱼获" },
    { value: "seed", label: "种子" },
    { value: "crop", label: "作物" },
    { value: "bait", label: "道具" },
    { value: "tool", label: "工具" },
    { value: "charm", label: "护符" }
  ];
  return (
    <div className="inventory-grid-panel">
      <h3>
        <Backpack size={18} /> 背包
      </h3>
      <div className="filter-tabs" role="group" aria-label="背包分类">
        {filters.map((entry) => (
          <button key={entry.value} type="button" aria-pressed={filter === entry.value} onClick={() => onFilterChange(entry.value)}>
            {entry.label}
          </button>
        ))}
      </div>
      <div className="inventory-grid" aria-label="背包物品">
        {stacks.map((stack) => (
          <article key={stackKey(stack)} className={`inventory-card quality-${stack.quality}`}>
            <span className={`item-sprite type-${getAtlasItem(stack.itemId)?.type ?? "crop"}`} aria-hidden="true" />
            <div>
              <h4>{itemName(stack.itemId)}</h4>
              <p>{itemDescription(stack.itemId)}</p>
            </div>
            <strong>{QUALITY_LABEL[stack.quality]} x{stack.quantity}</strong>
          </article>
        ))}
      </div>
    </div>
  );
}

function FeedPanel({ className, title, icon, messages, empty }: { className: string; title: string; icon: ReactNode; messages: FeedMessage[]; empty: string }) {
  return (
    <section className={`feed-panel ${className}`} aria-labelledby={`${className}-title`}>
      <h2 id={`${className}-title`}>
        {icon} {title}
      </h2>
      <div className="feed-list" aria-live={className === "personal-feed" ? "polite" : "off"}>
        {messages.length === 0 ? (
          <p>{empty}</p>
        ) : (
          messages.slice(0, 6).map((message) => (
            <article key={message.id} className={`feed-message ${message.severity}`}>
              <span>{formatClock(message.createdAt)}</span>
              <strong>{message.text}</strong>
            </article>
          ))
        )}
      </div>
    </section>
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

function TaskItem({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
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
