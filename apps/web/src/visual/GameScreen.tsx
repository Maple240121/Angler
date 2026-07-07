import {
  Backpack,
  BookOpen,
  CloudSun,
  Coins,
  Fish,
  Hand,
  LockOpen,
  MessageSquare,
  Radio,
  RefreshCw,
  Satellite,
  ShieldCheck,
  ShoppingBasket,
  Sprout,
  Trophy,
  UserRound,
  Wheat,
  Wifi,
  WifiOff,
  X
} from "lucide-react";
import { VISUAL_REQUIREMENTS } from "@synergy/visual-spec";
import { DEFAULT_ATLAS, QUALITY_LABEL, getAffix, getAtlasItem, inventoryStackKey } from "@synergy/shared";
import type { AtlasItem, FeedMessage, FishingMode, FishingTask, InventoryStack, ItemType, MarketPrice, PlayerPublic, PlayerSnapshot, PlotState, Quality, WorldSnapshot } from "@synergy/shared";
import { useState, type ReactNode } from "react";
import type { SyncState, ToastState } from "../appState";

export type InventoryFilter = "all" | ItemType;

export interface VisualFeedbackEvent {
  id: string;
  kind: "coins" | "loot" | "crop" | "steal" | "system";
  text: string;
}

export interface GameScreenProps {
  player: PlayerSnapshot;
  world: WorldSnapshot;
  sync: SyncState;
  toast: ToastState;
  now: number;
  useBait: boolean;
  fishingMode: FishingMode;
  selectedBait: string;
  selectedSeed: string;
  selectedSell: string;
  selectedRodPurchase: string;
  selectedRodEquip: string;
  selectedConsumablePurchase: string;
  selectedCharm: string;
  seedPickerPlotId?: string;
  inventoryFilter: InventoryFilter;
  seedOptions: InventoryStack[];
  sellOptions: InventoryStack[];
  ownedRodOptions: InventoryStack[];
  baitOptions: InventoryStack[];
  charmOptions: InventoryStack[];
  rodShopOptions: AtlasItem[];
  consumableShopOptions: AtlasItem[];
  marketPrice: Map<string, number>;
  assetValue: number;
  fishingProgress: number;
  fishingTasks: FishingTask[];
  currentTip: string;
  avatarDirection: "left" | "right" | "down";
  personalFeed: FeedMessage[];
  worldFeed: FeedMessage[];
  feedbackEvents: VisualFeedbackEvent[];
  guideCompleted: string[];
  onUseBaitChange(value: boolean): void;
  onFishingModeChange(value: FishingMode): void;
  onSelectedBaitChange(value: string): void;
  onSelectedSeedChange(value: string): void;
  onSelectedSellChange(value: string): void;
  onSelectedRodPurchaseChange(value: string): void;
  onSelectedRodEquipChange(value: string): void;
  onSelectedConsumablePurchaseChange(value: string): void;
  onSelectedCharmChange(value: string): void;
  onInventoryFilterChange(value: InventoryFilter): void;
  onStartFishing(slotId: string): void;
  onClaimFishing(taskId: string): void;
  onPurchaseRod(): void;
  onPurchaseConsumable(): void;
  onCraftSpicyBait(): void;
  onEquipRod(): void;
  onUnlockFishingSlot(): void;
  onUseCharm(): void;
  onOpenSeedPicker(plotId: string): void;
  onCloseSeedPicker(): void;
  onPlant(plotId: string, seedKey: string): void;
  onHarvest(plotId: string): void;
  onUnlock(plotId: string): void;
  onSellSelected(): void;
  onSteal(friend: PlayerPublic): void;
  onFeedbackDone(id: string): void;
}

export function GameScreen(props: GameScreenProps) {
  const {
    player,
    world,
    sync,
    toast,
    now,
    useBait,
    fishingMode,
    selectedBait,
    selectedSeed,
    selectedSell,
    selectedRodPurchase,
    selectedRodEquip,
    selectedConsumablePurchase,
    selectedCharm,
    seedPickerPlotId,
    inventoryFilter,
    seedOptions,
    sellOptions,
    ownedRodOptions,
    baitOptions,
    charmOptions,
    rodShopOptions,
    consumableShopOptions,
    marketPrice,
    assetValue,
    fishingProgress,
    fishingTasks,
    currentTip,
    avatarDirection,
    personalFeed,
    worldFeed,
    feedbackEvents,
    guideCompleted,
    onUseBaitChange,
    onFishingModeChange,
    onSelectedBaitChange,
    onSelectedSeedChange,
    onSelectedSellChange,
    onSelectedRodPurchaseChange,
    onSelectedRodEquipChange,
    onSelectedConsumablePurchaseChange,
    onSelectedCharmChange,
    onInventoryFilterChange,
    onStartFishing,
    onClaimFishing,
    onPurchaseRod,
    onPurchaseConsumable,
    onCraftSpicyBait,
    onEquipRod,
    onUnlockFishingSlot,
    onUseCharm,
    onOpenSeedPicker,
    onCloseSeedPicker,
    onPlant,
    onHarvest,
    onUnlock,
    onSellSelected,
    onSteal,
    onFeedbackDone
  } = props;

  const [openPanel, setOpenPanel] = useState<"atlas" | "leaderboard">();
  const visibleInventory = player.inventory.filter((stack) => inventoryFilter === "all" || getAtlasItem(stack.itemId)?.type === inventoryFilter);
  const activeGuideStep = nextGuideStep(guideCompleted);
  const rareBanner = worldFeed.find((message) => message.severity === "rare");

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
        <button className="top-action" type="button" onClick={() => setOpenPanel("atlas")}>
          <BookOpen size={18} /> 图鉴
        </button>
        <button className="top-action" type="button" onClick={() => setOpenPanel("leaderboard")}>
          <Trophy size={18} /> 排行
        </button>
      </section>

      {rareBanner && (
        <section className="world-banner" aria-live="polite">
          <Radio size={18} />
          <strong>{rareBanner.text}</strong>
        </section>
      )}

      <section className="layout-grid">
        <section className={`stage ${guideTargetClass(activeGuideStep, "stage")}`} aria-label="农场舞台">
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

        <section className={`action-panel ${guideTargetClass(activeGuideStep, "fishing")}`} aria-labelledby="actions-title">
          <h2 id="actions-title">
            <Fish size={20} /> 行动
          </h2>
          <div className="fishing-box">
            <div>
              <strong>鱼竿槽位</strong>
              <p>Lv.{player.progression.fishingLevel} / 鱼竿 Lv.{player.progression.rodLevel} / {player.progression.unlockedRodSlots} 槽</p>
            </div>
            <div className="segmented-control" role="group" aria-label="钓鱼模式">
              <button type="button" aria-pressed={fishingMode === "quick"} onClick={() => onFishingModeChange("quick")}>
                快钓
              </button>
              <button type="button" aria-pressed={fishingMode === "deep"} onClick={() => onFishingModeChange("deep")}>
                深钓
              </button>
            </div>
            <label className="check-row">
              <input type="checkbox" checked={useBait} onChange={(event) => onUseBaitChange(event.target.checked)} disabled={baitOptions.length === 0} />
              <span>使用鱼饵</span>
            </label>
            <select value={selectedBait} onChange={(event) => onSelectedBaitChange(event.target.value)} disabled={!useBait || baitOptions.length === 0} aria-label="选择鱼饵">
              {baitOptions.length === 0 ? (
                <option value="">暂无鱼饵</option>
              ) : (
                baitOptions.map((stack) => (
                  <option key={stackKey(stack)} value={stack.itemId}>
                    {itemName(stack.itemId)} x{stack.quantity}
                  </option>
                ))
              )}
            </select>
            <div className="slot-list">
              {Array.from({ length: player.progression.unlockedRodSlots }, (_, index) => {
                const slotId = `slot_${index + 1}`;
                const task = fishingTasks.find((entry) => entry.slotId === slotId);
                const progress = task ? progressBetween(task.startsAt, task.endsAt, now) : 0;
                return (
                  <article key={slotId} className="slot-card">
                    <div>
                      <strong>{slotId.replace("_", " ")}</strong>
                      <p>{task ? `${task.mode === "deep" ? "深钓" : "快钓"} ${formatRemaining(task.endsAt, now)} 后可结算` : index === 0 ? "首次 30 秒" : "空闲"}</p>
                    </div>
                    <Progress value={progress} label={`${slotId} 钓鱼进度`} />
                    {task ? (
                      <button className="primary" type="button" onClick={() => onClaimFishing(task.id)} disabled={progress < 1}>
                        <RefreshCw size={16} /> 结算
                      </button>
                    ) : (
                      <button className="primary" type="button" onClick={() => onStartFishing(slotId)}>
                        <Fish size={16} /> 下竿
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </div>

          <GearPanel
            player={player}
            selectedRodPurchase={selectedRodPurchase}
            selectedRodEquip={selectedRodEquip}
            selectedConsumablePurchase={selectedConsumablePurchase}
            selectedCharm={selectedCharm}
            ownedRodOptions={ownedRodOptions}
            charmOptions={charmOptions}
            rodShopOptions={rodShopOptions}
            consumableShopOptions={consumableShopOptions}
            onSelectedRodPurchaseChange={onSelectedRodPurchaseChange}
            onSelectedRodEquipChange={onSelectedRodEquipChange}
            onSelectedConsumablePurchaseChange={onSelectedConsumablePurchaseChange}
            onSelectedCharmChange={onSelectedCharmChange}
            onPurchaseRod={onPurchaseRod}
            onPurchaseConsumable={onPurchaseConsumable}
            onCraftSpicyBait={onCraftSpicyBait}
            onEquipRod={onEquipRod}
            onUnlockFishingSlot={onUnlockFishingSlot}
            onUseCharm={onUseCharm}
          />

          <label>
            <span>默认种子</span>
            <select value={selectedSeed} onChange={(event) => onSelectedSeedChange(event.target.value)}>
              {seedOptions.map((stack) => (
                <option key={stackKey(stack)} value={stackKey(stack)}>
                  {stackLabel(stack)}
                </option>
              ))}
            </select>
          </label>
        </section>

        <section className={`trade-panel ${guideTargetClass(activeGuideStep, "selling")}`} aria-labelledby="trade-title">
          <h2 id="trade-title">
            <ShoppingBasket size={20} /> 交易区
          </h2>
          <MarketTable world={world} marketPrice={marketPrice} selectedSell={selectedSell} onSelectedSellChange={onSelectedSellChange} onSellSelected={onSellSelected} sellOptions={sellOptions} />
          <InventoryGrid stacks={visibleInventory} filter={inventoryFilter} onFilterChange={onInventoryFilterChange} />
        </section>

        <section className={`friends-panel ${guideTargetClass(activeGuideStep, "stealing")}`} aria-labelledby="friends-title">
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
        <TaskItem icon={<Fish size={18} />} label="钓鱼" value={fishingTasks.length ? `${fishingTasks.length} 槽 / ${Math.round(fishingProgress * 100)}%` : "空闲"} />
        <TaskItem icon={<Satellite size={18} />} label="时钟" value={formatClock(world.now)} />
        <TaskItem icon={<Sprout size={18} />} label="提示" value={currentTip} />
      </section>

      <div className={`toast ${toast.kind}`} role="status" aria-live="polite">
        {toast.message}
      </div>
      <FeedbackLayer events={feedbackEvents} onDone={onFeedbackDone} />
      <GuideOverlay step={activeGuideStep} />
      <GuideProgress completed={guideCompleted} />

      {openPanel === "atlas" && <AtlasPanel player={player} onClose={() => setOpenPanel(undefined)} />}
      {openPanel === "leaderboard" && <LeaderboardPanel world={world} onClose={() => setOpenPanel(undefined)} />}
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
              {stackLabel(stack)}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

function GearPanel({
  player,
  selectedRodPurchase,
  selectedRodEquip,
  selectedConsumablePurchase,
  selectedCharm,
  ownedRodOptions,
  charmOptions,
  rodShopOptions,
  consumableShopOptions,
  onSelectedRodPurchaseChange,
  onSelectedRodEquipChange,
  onSelectedConsumablePurchaseChange,
  onSelectedCharmChange,
  onPurchaseRod,
  onPurchaseConsumable,
  onCraftSpicyBait,
  onEquipRod,
  onUnlockFishingSlot,
  onUseCharm
}: {
  player: PlayerSnapshot;
  selectedRodPurchase: string;
  selectedRodEquip: string;
  selectedConsumablePurchase: string;
  selectedCharm: string;
  ownedRodOptions: InventoryStack[];
  charmOptions: InventoryStack[];
  rodShopOptions: AtlasItem[];
  consumableShopOptions: AtlasItem[];
  onSelectedRodPurchaseChange: (value: string) => void;
  onSelectedRodEquipChange: (value: string) => void;
  onSelectedConsumablePurchaseChange: (value: string) => void;
  onSelectedCharmChange: (value: string) => void;
  onPurchaseRod: () => void;
  onPurchaseConsumable: () => void;
  onCraftSpicyBait: () => void;
  onEquipRod: () => void;
  onUnlockFishingSlot: () => void;
  onUseCharm: () => void;
}) {
  const selectedOwnedRod = ownedRodOptions.some((stack) => stack.itemId === selectedRodEquip) ? selectedRodEquip : "";
  const selectedOwnedCharm = charmOptions.some((stack) => stack.itemId === selectedCharm) ? selectedCharm : "";
  return (
    <div className="gear-box">
      <h3>
        <ShieldCheck size={18} /> 装备与道具
      </h3>
      <label>
        <span>购买鱼竿</span>
        <select value={selectedRodPurchase} onChange={(event) => onSelectedRodPurchaseChange(event.target.value)}>
          {rodShopOptions.map((rod) => (
            <option key={rod.id} value={rod.id}>
              {rod.name} / {rod.basePrice} 金 / Lv.{rod.unlockLevel ?? 1}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={onPurchaseRod} disabled={!selectedRodPurchase}>
        <Fish size={16} /> 购买并装备
      </button>

      <label>
        <span>装备鱼竿</span>
        <select value={selectedOwnedRod} onChange={(event) => onSelectedRodEquipChange(event.target.value)}>
          <option value="">竹竿 / 默认</option>
          {ownedRodOptions.map((stack) => (
            <option key={stackKey(stack)} value={stack.itemId}>
              {itemName(stack.itemId)} x{stack.quantity}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={onEquipRod}>
        <RefreshCw size={16} /> 装备
      </button>

      <button type="button" onClick={onUnlockFishingSlot} disabled={player.progression.unlockedRodSlots >= 3}>
        <LockOpen size={16} /> 解锁竿位 {Math.min(3, player.progression.unlockedRodSlots + 1)}
      </button>

      <label>
        <span>购买鱼饵/护符</span>
        <select value={selectedConsumablePurchase} onChange={(event) => onSelectedConsumablePurchaseChange(event.target.value)}>
          {consumableShopOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} / {item.basePrice} 金
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={onPurchaseConsumable} disabled={!selectedConsumablePurchase}>
        <ShoppingBasket size={16} /> 购买消耗品
      </button>
      <button type="button" onClick={onCraftSpicyBait}>
        <Sprout size={16} /> 火椒 x2 合成辛辣鱼饵
      </button>

      <label>
        <span>使用护符</span>
        <select value={selectedOwnedCharm} onChange={(event) => onSelectedCharmChange(event.target.value)} disabled={charmOptions.length === 0}>
          <option value="">暂无护符</option>
          {charmOptions.map((stack) => (
            <option key={stackKey(stack)} value={stack.itemId}>
              {itemName(stack.itemId)} x{stack.quantity}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={onUseCharm} disabled={!selectedOwnedCharm}>
        <ShieldCheck size={16} /> 使用
      </button>
    </div>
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
  const rows = getVisibleMarketRows(world.market, sellOptions);
  return (
    <div className="market-table">
      <label>
        <span>出售</span>
        <select value={selectedSell} onChange={(event) => onSelectedSellChange(event.target.value)}>
          {sellOptions.map((stack) => (
            <option key={stackKey(stack)} value={stackKey(stack)}>
              {stackLabel(stack)} / {marketPrice.get(`${stack.itemId}:${stack.quality}`) ?? 0} 金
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
        {rows.map((price) => {
          const item = getAtlasItem(price.itemId);
          const selectableStack = sellOptions.find((stack) => stack.itemId === price.itemId);
          return (
            <button
              className={`price-row ${price.trend}`}
              role="row"
              type="button"
              key={`${price.itemId}:${price.quality}`}
              onClick={() => selectableStack && onSelectedSellChange(stackKey(selectableStack))}
              onDoubleClick={() => selectableStack && onSellSelected()}
              title={priceHistoryTitle(price)}
              aria-label={`${item?.name ?? price.itemId} ${QUALITY_LABEL[price.quality]} 现价 ${price.price} 金，${price.deltaPercent >= 0 ? "上涨" : "下跌"} ${Math.abs(price.deltaPercent)}%`}
            >
              <span role="cell">{itemName(price.itemId)} {QUALITY_LABEL[price.quality]}</span>
              <span role="cell">{price.basePrice}</span>
              <span role="cell">{price.price}</span>
              <span role="cell">{price.deltaPercent >= 0 ? "+" : ""}{price.deltaPercent}%</span>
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
        {stacks.map((stack) => {
          const item = getAtlasItem(stack.itemId);
          const affix = getAffix(stack.affixId);
          return (
            <article key={stackKey(stack)} className={`inventory-card quality-${stack.quality}`} tabIndex={0}>
              <span className={`item-sprite type-${item?.type ?? "crop"}`} aria-hidden="true" />
              <div>
                <h4>{itemName(stack.itemId)}</h4>
                <p>{itemDescription(stack.itemId)}</p>
              </div>
              <strong>{stackLabel(stack)}</strong>
              <div className="inventory-detail" role="tooltip">
                <b>{itemName(stack.itemId)}</b>
                <span>类型：{itemTypeLabel(item?.type)}</span>
                <span>品质：{QUALITY_LABEL[stack.quality]}{stack.qualityScore ? ` ${stack.qualityScore}` : ""}</span>
                {affix && <span>词缀：{affix.name} x{affix.valueMultiplier}</span>}
                <span>数量：{stack.quantity}</span>
                <span>基准价：{item?.basePrice ?? 0} 金</span>
              </div>
            </article>
          );
        })}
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

function FeedbackLayer({ events, onDone }: { events: VisualFeedbackEvent[]; onDone: (id: string) => void }) {
  if (events.length === 0) return null;
  return (
    <div className="feedback-layer" aria-live="polite">
      {events.map((event) => (
        <div key={event.id} className={`feedback-float ${event.kind}`} onAnimationEnd={() => onDone(event.id)}>
          {event.text}
        </div>
      ))}
    </div>
  );
}

function AtlasPanel({ player, onClose }: { player: PlayerSnapshot; onClose: () => void }) {
  const [filter, setFilter] = useState<"all" | "fish" | "crop">("all");
  const owned = new Set(player.inventory.map((stack) => stack.itemId));
  for (const plot of player.plots) {
    if (plot.cropId) owned.add(plot.cropId);
  }
  const entries = DEFAULT_ATLAS.filter((item) => (filter === "all" ? item.type === "fish" || item.type === "crop" : item.type === filter));
  const totalEntries = DEFAULT_ATLAS.filter((item) => item.type === "fish" || item.type === "crop");
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="atlas-panel-title">
      <section className="modal-panel atlas-panel">
        <div className="modal-head">
          <h2 id="atlas-panel-title">
            <BookOpen size={20} /> 图鉴 {totalEntries.filter((item) => owned.has(item.id)).length}/{totalEntries.length}
          </h2>
          <button type="button" onClick={onClose} aria-label="关闭图鉴">
            <X size={18} />
          </button>
        </div>
        <div className="filter-tabs" role="group" aria-label="图鉴分类">
          {[
            ["all", "全部"],
            ["fish", "鱼"],
            ["crop", "作物"]
          ].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value as "all" | "fish" | "crop")}>
              {label}
            </button>
          ))}
        </div>
        <div className="atlas-grid">
          {entries.map((item) => {
            const seen = owned.has(item.id);
            const stack = bestOwnedStack(player.inventory, item.id);
            const affix = getAffix(stack?.affixId);
            return (
              <article key={item.id} className={`atlas-card ${seen ? "seen" : "hidden-entry"} ${stack?.quality === "legendary" ? "legendary-entry" : ""}`}>
                <span className={`item-sprite type-${item.type}`} aria-hidden="true" />
                <div>
                  <h3>{seen ? item.name : "???"}</h3>
                  <p>{seen ? item.description : item.type === "fish" ? "未知鱼种" : "未知作物"}</p>
                </div>
                <div className="atlas-tags">
                  <strong>{item.type === "fish" ? "鱼" : "作物"}</strong>
                  {stack && <strong>{QUALITY_LABEL[stack.quality]} {stack.qualityScore || ""}</strong>}
                  {affix && <strong>{affix.name}</strong>}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function LeaderboardPanel({ world, onClose }: { world: WorldSnapshot; onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="leaderboard-panel-title">
      <section className="modal-panel leaderboard-panel">
        <div className="modal-head">
          <h2 id="leaderboard-panel-title">
            <Trophy size={20} /> 资产排行
          </h2>
          <button type="button" onClick={onClose} aria-label="关闭排行">
            <X size={18} />
          </button>
        </div>
        <div className="leaderboard-list">
          {world.players.slice(0, 20).map((player, index) => (
            <article key={player.id} className="leaderboard-row">
              <strong>#{index + 1}</strong>
              <span className="avatar-dot" style={{ backgroundColor: player.color }} aria-hidden="true" />
              <div>
                <h3>{player.nickname}</h3>
                <p>{player.online ? "在线" : "离线"} / 钓鱼 {player.stats.fishCaught} / 收获 {player.stats.cropsHarvested}</p>
              </div>
              <b>{player.assetValue} 金</b>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function GuideProgress({ completed }: { completed: string[] }) {
  const next = GUIDE_STEPS.find((step) => !completed.includes(step.id));
  if (!next) return null;
  return (
    <section className="guide-progress" aria-label="新手引导">
      <strong>{next.label}</strong>
      <p>{next.hint}</p>
      <div className="guide-dots" aria-hidden="true">
        {GUIDE_STEPS.map((step) => (
          <span key={step.id} className={completed.includes(step.id) ? "done" : step.id === next.id ? "current" : ""} />
        ))}
      </div>
    </section>
  );
}

function GuideOverlay({ step }: { step?: GuideStep }) {
  if (!step) return null;
  return (
    <div className="guide-mask" aria-hidden="true">
      <span>{step.hint}</span>
    </div>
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

function stackKey(stack: Pick<InventoryStack, "itemId" | "quality" | "qualityScore" | "affixId">) {
  return inventoryStackKey(stack);
}

function bestOwnedStack(stacks: InventoryStack[], itemId: string): InventoryStack | undefined {
  return stacks.filter((stack) => stack.itemId === itemId).sort((a, b) => b.qualityScore - a.qualityScore)[0];
}

const GUIDE_STEPS = [
  { id: "fishing", label: "钓鱼", hint: "先在行动面板下竿", target: "fishing" },
  { id: "planting", label: "播种", hint: "点击空地打开种子浮窗", target: "stage" },
  { id: "harvesting", label: "收获", hint: "成熟后点击作物收割", target: "stage" },
  { id: "selling", label: "卖菜", hint: "在交易区出售背包物品", target: "selling" },
  { id: "stealing", label: "偷菜", hint: "从群友卡片进入偷菜", target: "stealing" }
] as const;

type GuideStep = (typeof GUIDE_STEPS)[number];
type GuideTarget = GuideStep["target"];

export function nextGuideStep(completed: string[]): GuideStep | undefined {
  return GUIDE_STEPS.find((step) => !completed.includes(step.id));
}

function guideTargetClass(step: GuideStep | undefined, target: GuideTarget) {
  return step?.target === target ? "guide-highlight" : "";
}

export function getVisibleMarketRows(market: MarketPrice[], sellOptions: InventoryStack[], highlightLimit = 10): MarketPrice[] {
  const sellableItemIds = new Set(sellOptions.map((stack) => stack.itemId));
  const seen = new Set<string>();
  const rows: MarketPrice[] = [];
  for (const price of market) {
    if (sellableItemIds.has(price.itemId)) {
      seen.add(price.itemId);
      rows.push(price);
    }
  }
  for (const price of market) {
    if (seen.has(price.itemId)) continue;
    rows.push(price);
    seen.add(price.itemId);
    if (rows.length >= highlightLimit + sellableItemIds.size) break;
  }
  return rows;
}

export function priceHistoryTitle(price: MarketPrice) {
  const history = price.recentPrices.length > 0 ? price.recentPrices.join(" -> ") : price.price.toString();
  return `近 3 次价格：${history}；供需 EMA ${price.supplyDemandEMA.toFixed(2)}`;
}

export function parseStackKey(value: string): { itemId: string; quality: Quality; qualityScore: number; affixId?: string } | undefined {
  const [itemId, quality, score, affix] = value.split(":");
  if (!itemId || !quality) return undefined;
  return {
    itemId,
    quality: quality as Quality,
    qualityScore: Number.parseInt(score ?? "0", 10) || 0,
    affixId: affix && affix !== "none" ? affix : undefined
  };
}

function itemName(itemId: string) {
  return getAtlasItem(itemId)?.name ?? itemId;
}

function itemDescription(itemId: string) {
  return getAtlasItem(itemId)?.description ?? "图鉴缺失";
}

function itemTypeLabel(type: ItemType | undefined) {
  if (type === "fish") return "鱼获";
  if (type === "seed") return "种子";
  if (type === "crop") return "作物";
  if (type === "bait") return "鱼饵";
  if (type === "tool") return "鱼竿";
  if (type === "charm") return "护符";
  return "未知";
}

function stackLabel(stack: Pick<InventoryStack, "itemId" | "quality" | "qualityScore" | "affixId" | "quantity">) {
  const affix = getAffix(stack.affixId);
  const score = stack.qualityScore > 0 ? ` ${stack.qualityScore}` : "";
  const prefix = affix ? `${affix.name} ` : "";
  return `${prefix}${itemName(stack.itemId)} / ${QUALITY_LABEL[stack.quality]}${score} x${stack.quantity}`;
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
