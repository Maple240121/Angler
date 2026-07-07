import { DEFAULT_ATLAS, QUALITIES, QUALITY_COEFF, getAtlasItem, inventoryStackKey } from "@synergy/shared";
import type { ActionResponse, AtlasItem, BootstrapResponse, FeedMessage, FishingMode, InventoryStack, PlayerPublic, PlayerSnapshot, WorldSnapshot } from "@synergy/shared";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import type { Dispatch } from "react";
import { bootstrap, createSyncClient, getPlayerId, getPublicFarm, makeActionPayload, postAction } from "./api";
import type { PublicFarmResponse } from "./api";
import { appReducer, initialAppState, makeFeedMessage } from "./appState";
import type { AppAction } from "./appState";
import { addPendingAction, listPendingActions, loadGuideProgress, loadSnapshot, removePendingAction, saveGuideProgress, saveSnapshot } from "./storage";
import { GameScreen, parseStackKey, progressBetween, progressForPlot } from "./visual/GameScreen";
import type { InventoryFilter } from "./visual/GameScreen";

export interface FeedbackEvent {
  id: string;
  kind: "coins" | "loot" | "crop" | "steal" | "system";
  text: string;
}

export function App() {
  const [state, dispatch] = useReducer(appReducer, initialAppState);
  const [now, setNow] = useState(() => Date.now());
  const [useBait, setUseBait] = useState(false);
  const [fishingMode, setFishingMode] = useState<FishingMode>("quick");
  const [selectedBait, setSelectedBait] = useState("");
  const [selectedSeed, setSelectedSeed] = useState("");
  const [selectedSell, setSelectedSell] = useState("");
  const [selectedRodPurchase, setSelectedRodPurchase] = useState("copper_rod");
  const [selectedRodEquip, setSelectedRodEquip] = useState("");
  const [selectedConsumablePurchase, setSelectedConsumablePurchase] = useState("spicy_bait");
  const [selectedCharm, setSelectedCharm] = useState("");
  const [seedPickerPlotId, setSeedPickerPlotId] = useState<string>();
  const [inventoryFilter, setInventoryFilter] = useState<InventoryFilter>("all");
  const [friendFarm, setFriendFarm] = useState<PublicFarmResponse>();
  const [tipsIndex, setTipsIndex] = useState(0);
  const [guideCompleted, setGuideCompleted] = useState<string[]>([]);
  const [feedbackEvents, setFeedbackEvents] = useState<FeedbackEvent[]>([]);

  const pushFeedback = useCallback((event: Omit<FeedbackEvent, "id">) => {
    setFeedbackEvents((current) => [...current.slice(-3), { ...event, id: `feedback-${Date.now()}-${Math.random().toString(36).slice(2)}` }]);
  }, []);

  const dismissFeedback = useCallback((id: string) => {
    setFeedbackEvents((current) => current.filter((event) => event.id !== id));
  }, []);

  const refresh = useCallback(async () => {
    dispatch({ type: "SYNC", sync: "syncing", message: "同步中" });
    try {
      const snapshot = await bootstrap();
      await saveSnapshot(snapshot);
      dispatch({ type: "SNAPSHOT", snapshot, message: "同步完成" });
      await flushPending(snapshot.world, dispatch);
    } catch {
      dispatch({ type: "SYNC", sync: "offline", message: "网络不可用，显示最近缓存" });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadSnapshot().then((cached) => {
      if (cached && !cancelled) {
        dispatch({ type: "SNAPSHOT", snapshot: cached, message: "已载入本地备份" });
      }
    });
    void refresh();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const syncTimer = window.setInterval(refresh, 60_000);
    const focus = () => void refresh();
    window.addEventListener("focus", focus);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(syncTimer);
      window.removeEventListener("focus", focus);
    };
  }, [refresh]);

  useEffect(() => {
    const client = createSyncClient(getPlayerId(), {
      onOpen: () => dispatch({ type: "SYNC", sync: "online", message: "实时连接已恢复" }),
      onClose: () => dispatch({ type: "SYNC", sync: "offline", message: "实时连接断开" }),
      onError: () => dispatch({ type: "SYNC", sync: "offline", message: "实时连接异常" }),
      onReconnectScheduled: (delayMs) => dispatch({ type: "SYNC", sync: "syncing", message: `${Math.round(delayMs / 1000)} 秒后重连` }),
      onMessage: (event) => {
        const message = JSON.parse(event.data) as { type: string; payload: BootstrapResponse | { player?: PlayerSnapshot; world: WorldSnapshot } | FeedMessage | { playerId: string; online: boolean } };
        if (message.type === "bootstrap") {
          const payload = message.payload as BootstrapResponse;
          dispatch({ type: "SNAPSHOT", snapshot: payload });
          void saveSnapshot(payload);
          return;
        }
        if (message.type === "tick") {
          const payload = message.payload as { player?: PlayerSnapshot; world: WorldSnapshot };
          dispatch({ type: "TICK", player: payload.player, world: payload.world });
          return;
        }
        if (message.type === "world_event") {
          dispatch({ type: "WORLD_FEED", message: message.payload as FeedMessage });
          return;
        }
        if (message.type === "personal_event") {
          dispatch({ type: "PERSONAL_FEED", message: message.payload as FeedMessage });
          return;
        }
        if (message.type === "presence") {
          const payload = message.payload as { playerId: string; online: boolean };
          dispatch({
            type: "WORLD_FEED",
            message: makeFeedMessage({
              scope: "world",
              kind: "presence",
              text: `${payload.playerId} ${payload.online ? "上线了" : "离线了"}`,
              actorId: payload.playerId,
              severity: "info"
            })
          });
        }
      }
    });
    return () => client.close();
  }, []);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLButtonElement) return;
      if (event.key.toLowerCase() === "f") {
        void startFishing();
      }
      if (event.key.toLowerCase() === "h") {
        const plot = state.player?.plots.find((entry) => progressForPlot(entry, now) >= 1);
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

  useEffect(() => {
    let cancelled = false;
    loadGuideProgress().then((completed) => {
      if (!cancelled) setGuideCompleted(completed);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const seedOptions = useMemo(() => {
    return (state.player?.inventory ?? []).filter((stack) => getAtlasItem(stack.itemId)?.type === "seed" && stack.quantity > 0);
  }, [state.player]);

  const sellOptions = useMemo(() => {
    return (state.player?.inventory ?? []).filter((stack) => {
      const item = getAtlasItem(stack.itemId);
      return stack.quantity > 0 && (item?.type === "fish" || item?.type === "crop");
    });
  }, [state.player]);

  const ownedRodOptions = useMemo(() => {
    return (state.player?.inventory ?? []).filter((stack) => getAtlasItem(stack.itemId)?.type === "tool" && stack.quantity > 0);
  }, [state.player]);

  const baitOptions = useMemo(() => {
    return (state.player?.inventory ?? []).filter((stack) => getAtlasItem(stack.itemId)?.type === "bait" && stack.quantity > 0);
  }, [state.player]);

  const charmOptions = useMemo(() => {
    return (state.player?.inventory ?? []).filter((stack) => getAtlasItem(stack.itemId)?.type === "charm" && stack.quantity > 0);
  }, [state.player]);

  const rodShopOptions = useMemo(() => {
    return DEFAULT_ATLAS.filter((item): item is AtlasItem => item.type === "tool" && typeof item.effects?.rodLevel === "number");
  }, []);

  const consumableShopOptions = useMemo(() => {
    return DEFAULT_ATLAS.filter((item): item is AtlasItem => item.type === "bait" || item.type === "charm");
  }, []);

  useEffect(() => {
    if (baitOptions.length > 0 && (!selectedBait || !baitOptions.some((stack) => stack.itemId === selectedBait))) {
      setSelectedBait(baitOptions[0].itemId);
    }
    if (baitOptions.length === 0 && selectedBait) {
      setSelectedBait("");
      setUseBait(false);
    }
    if (seedOptions.length > 0 && (!selectedSeed || !seedOptions.some((stack) => stackKey(stack) === selectedSeed))) {
      setSelectedSeed(stackKey(seedOptions[0]));
    }
    if (seedOptions.length === 0 && selectedSeed) {
      setSelectedSeed("");
    }
    if (sellOptions.length > 0 && (!selectedSell || !sellOptions.some((stack) => stackKey(stack) === selectedSell))) {
      setSelectedSell(stackKey(sellOptions[0]));
    }
    if (sellOptions.length === 0 && selectedSell) {
      setSelectedSell("");
    }
    if (selectedRodEquip && !ownedRodOptions.some((stack) => stack.itemId === selectedRodEquip)) {
      setSelectedRodEquip("");
    } else if (!selectedRodEquip && ownedRodOptions[0]) {
      setSelectedRodEquip(ownedRodOptions[0].itemId);
    }
    if (charmOptions.length > 0 && (!selectedCharm || !charmOptions.some((stack) => stack.itemId === selectedCharm))) {
      setSelectedCharm(charmOptions[0].itemId);
    }
    if (charmOptions.length === 0 && selectedCharm) {
      setSelectedCharm("");
    }
  }, [baitOptions, charmOptions, ownedRodOptions, seedOptions, selectedBait, selectedCharm, selectedRodEquip, selectedSeed, selectedSell, sellOptions]);

  const marketPrice = useMemo(() => {
    const prices = new Map<string, number>();
    for (const entry of state.world?.market ?? []) {
      prices.set(`${entry.itemId}:${entry.quality}`, entry.price);
      const item = getAtlasItem(entry.itemId);
      if (!item?.qualityEnabled) continue;
      for (const quality of QUALITIES) {
        prices.set(`${entry.itemId}:${quality}`, Math.round(entry.price * QUALITY_COEFF[quality]));
      }
    }
    return prices;
  }, [state.world]);
  const assetValue = state.player?.public.assetValue ?? 0;
  const fishingTasks = state.player?.fishingTasks ?? (state.player?.fishingTask ? [state.player.fishingTask] : []);
  const primaryFishingTask = fishingTasks[0];
  const fishingProgress = primaryFishingTask ? progressBetween(primaryFishingTask.startsAt, primaryFishingTask.endsAt, now) : 0;
  const currentTip = state.world ? tips(state.world)[tipsIndex % tips(state.world).length] : "正在读取图鉴";
  const avatarDirection = fishingTasks.length > 0 ? "left" : state.player?.plots.some((plot) => progressForPlot(plot, now) >= 1) ? "down" : "right";

  async function startFishing(slotId = "slot_1") {
    const baitAvailable = selectedBait ? (state.player?.inventory ?? []).some((stack) => stack.itemId === selectedBait && stack.quantity > 0) : false;
    const result = await action<{ player: PlayerSnapshot }>("/actions/fishing/start", {
      slotId,
      mode: fishingMode,
      baitItemId: useBait && baitAvailable ? selectedBait : undefined
    });
    if (result?.ok) await completeGuideStep("fishing");
  }

  async function claimFishing(taskId?: string) {
    const task = taskId ? fishingTasks.find((entry) => entry.id === taskId) : fishingTasks.find((entry) => progressBetween(entry.startsAt, entry.endsAt, now) >= 1) ?? fishingTasks[0];
    if (!task) return;
    await action<{ player: PlayerSnapshot; loot: InventoryStack[] }>("/actions/fishing/claim", { taskId: task.id });
  }

  async function plant(plotId: string, seedKey = selectedSeed) {
    const stack = parseStackKey(seedKey);
    if (!stack) return;
    const result = await action<{ player: PlayerSnapshot }>("/plots/plant", {
      plotId,
      seedItemId: stack.itemId,
      quality: stack.quality,
      qualityScore: stack.qualityScore,
      affixId: stack.affixId
    });
    setSeedPickerPlotId(undefined);
    if (result?.ok) await completeGuideStep("planting");
  }

  async function harvest(plotId: string) {
    const result = await action<{ player: PlayerSnapshot }>("/plots/harvest", { plotId });
    if (result?.ok) await completeGuideStep("harvesting");
  }

  async function unlock(plotId: string) {
    if (!window.confirm("确认花费金币解锁这块地？")) return;
    await action<{ player: PlayerSnapshot }>("/plots/unlock", { plotId });
  }

  async function sellSelected() {
    const stack = parseStackKey(selectedSell);
    if (!stack) return;
    const result = await action<{ player: PlayerSnapshot; gain: number }>("/market/sell", {
      itemId: stack.itemId,
      quality: stack.quality,
      qualityScore: stack.qualityScore,
      affixId: stack.affixId,
      quantity: 1
    });
    if (result?.ok) await completeGuideStep("selling");
  }

  async function purchaseRod() {
    if (!selectedRodPurchase) return;
    await action<{ player: PlayerSnapshot }>("/rods/purchase", { itemId: selectedRodPurchase });
  }

  async function purchaseConsumable() {
    if (!selectedConsumablePurchase) return;
    await action<{ player: PlayerSnapshot }>("/items/purchase", { itemId: selectedConsumablePurchase, quantity: 1 });
  }

  async function craftSpicyBait() {
    await action<{ player: PlayerSnapshot }>("/items/craft", { recipeId: "spicy_bait_from_fire_pepper" });
  }

  async function equipRod() {
    await action<{ player: PlayerSnapshot }>("/rods/equip", { itemId: selectedRodEquip || undefined });
  }

  async function unlockFishingSlot() {
    const nextSlot = `slot_${(state.player?.progression.unlockedRodSlots ?? 1) + 1}`;
    await action<{ player: PlayerSnapshot }>("/rods/unlock-slot", { slotId: nextSlot });
  }

  async function useCharmItem() {
    if (!selectedCharm) return;
    await action<{ player: PlayerSnapshot }>("/charms/use", { itemId: selectedCharm });
  }

  async function steal(friend: PlayerPublic) {
    try {
      const farm = friendFarm?.public.id === friend.id ? friendFarm : await getPublicFarm(friend.id);
      setFriendFarm(farm);
      const target = farm.plots.find((plot) => plot.stealableQty > 0) ?? farm.plots.find((plot) => plot.status === "ready");
      if (!target) {
        dispatch({ type: "TOAST", toast: { kind: "warn", message: "这位群友暂无可偷作物" } });
        return;
      }
      const result = await action<{ player: PlayerSnapshot }>("/plots/steal", {
        targetPlayerId: friend.id,
        plotId: target.id
      });
      if (result?.ok) await completeGuideStep("stealing");
    } catch {
      dispatch({ type: "TOAST", toast: { kind: "warn", message: "群友农场读取失败" } });
    }
  }

  async function completeGuideStep(step: string) {
    if (guideCompleted.includes(step)) return;
    const next = [...guideCompleted, step];
    setGuideCompleted(next);
    await saveGuideProgress(next);
  }

  async function action<T>(path: string, extra: Record<string, unknown>) {
    if (!state.world) return;
    const payload = makeActionPayload(extra, state.world);
    dispatch({ type: "SYNC", sync: "syncing", message: "提交操作中" });
    try {
      const result = await postAction<T>(path, payload);
      const feed = makePersonalFeed(path, result);
      dispatch({ type: "ACTION_RESULT", result, message: feed });
      const feedback = makeActionFeedback(path, result);
      if (feedback) {
        pushFeedback(feedback);
      }
      await saveResultSnapshot(state, result);
      dispatch({ type: "SYNC", sync: "online", pendingActions: (await listPendingActions()).length });
      return result;
    } catch {
      await addPendingAction(path, payload);
      const pendingActions = await listPendingActions();
      dispatch({ type: "SYNC", sync: "offline", message: "操作已缓存，恢复连接后重试", pendingActions: pendingActions.length });
      dispatch({
        type: "PERSONAL_FEED",
        message: makeFeedMessage({
          scope: "personal",
          kind: "error",
          text: "操作已缓存，等待重连后重试",
          severity: "warning"
        })
      });
      return undefined;
    }
  }

  if (!state.player || !state.world) {
    return (
      <main className="boot-screen">
        <div className="pixel-loader" aria-hidden="true" />
        <h1>Synergy</h1>
        <p>连接服务端权威世界...</p>
      </main>
    );
  }

  return (
    <GameScreen
      player={state.player}
      world={state.world}
      sync={state.sync}
      toast={state.toast}
      now={now}
      useBait={useBait}
      fishingMode={fishingMode}
      selectedBait={selectedBait}
      selectedSeed={selectedSeed}
      selectedSell={selectedSell}
      selectedRodPurchase={selectedRodPurchase}
      selectedRodEquip={selectedRodEquip}
      selectedConsumablePurchase={selectedConsumablePurchase}
      selectedCharm={selectedCharm}
      seedPickerPlotId={seedPickerPlotId}
      inventoryFilter={inventoryFilter}
      seedOptions={seedOptions}
      sellOptions={sellOptions}
      ownedRodOptions={ownedRodOptions}
      baitOptions={baitOptions}
      charmOptions={charmOptions}
      rodShopOptions={rodShopOptions}
      consumableShopOptions={consumableShopOptions}
      marketPrice={marketPrice}
      assetValue={assetValue}
      fishingProgress={fishingProgress}
      fishingTasks={fishingTasks}
      currentTip={currentTip}
      avatarDirection={avatarDirection}
      personalFeed={state.personalFeed}
      worldFeed={state.worldFeed}
      feedbackEvents={feedbackEvents}
      guideCompleted={guideCompleted}
      onUseBaitChange={setUseBait}
      onFishingModeChange={setFishingMode}
      onSelectedBaitChange={setSelectedBait}
      onSelectedSeedChange={setSelectedSeed}
      onSelectedSellChange={setSelectedSell}
      onSelectedRodPurchaseChange={setSelectedRodPurchase}
      onSelectedRodEquipChange={setSelectedRodEquip}
      onSelectedConsumablePurchaseChange={setSelectedConsumablePurchase}
      onSelectedCharmChange={setSelectedCharm}
      onInventoryFilterChange={setInventoryFilter}
      onStartFishing={(slotId) => void startFishing(slotId)}
      onClaimFishing={(taskId) => void claimFishing(taskId)}
      onPurchaseRod={() => void purchaseRod()}
      onPurchaseConsumable={() => void purchaseConsumable()}
      onCraftSpicyBait={() => void craftSpicyBait()}
      onEquipRod={() => void equipRod()}
      onUnlockFishingSlot={() => void unlockFishingSlot()}
      onUseCharm={() => void useCharmItem()}
      onOpenSeedPicker={setSeedPickerPlotId}
      onCloseSeedPicker={() => setSeedPickerPlotId(undefined)}
      onPlant={(plotId, seedKey) => void plant(plotId, seedKey)}
      onHarvest={(plotId) => void harvest(plotId)}
      onUnlock={(plotId) => void unlock(plotId)}
      onSellSelected={() => void sellSelected()}
      onSteal={(friend) => void steal(friend)}
      onFeedbackDone={dismissFeedback}
    />
  );
}

export async function flushPending(world: WorldSnapshot, dispatch: Dispatch<AppAction>) {
  const pending = await listPendingActions();
  for (const pendingAction of pending.slice(0, 5)) {
    try {
      const result = await postAction(pendingAction.path, { ...pendingAction.payload, atlasHash: world.atlasHash });
      dispatch({ type: "ACTION_RESULT", result, message: makePersonalFeed(pendingAction.path, result) });
      await removePendingAction(pendingAction.id);
    } catch {
      dispatch({ type: "SYNC", sync: "syncing", message: "仍有操作等待重试", pendingActions: pending.length });
      return;
    }
  }
  dispatch({ type: "SYNC", sync: "online", pendingActions: (await listPendingActions()).length });
}

async function saveResultSnapshot(state: { player?: PlayerSnapshot; world?: WorldSnapshot }, result: ActionResponse<unknown>) {
  if (!result.ok || !result.data || typeof result.data !== "object") return;
  const data = result.data as { player?: PlayerSnapshot; world?: WorldSnapshot; market?: WorldSnapshot["market"] };
  const player = data.player ?? state.player;
  const world = data.world ?? (data.market && state.world ? { ...state.world, market: data.market } : state.world);
  if (player && world) {
    await saveSnapshot({ player, world });
  }
}

function makePersonalFeed(path: string, result: ActionResponse<unknown>): FeedMessage {
  if (!result.ok) {
    return makeFeedMessage({
      scope: "personal",
      kind: "error",
      text: result.message,
      severity: "warning"
    });
  }
  const data = result.data && typeof result.data === "object" ? (result.data as { gain?: number }) : {};
  const text = path.includes("/market/sell") && data.gain ? `${result.message}，获得 ${data.gain} 金` : result.message;
  return makeFeedMessage({
    scope: "personal",
    kind: path.includes("fishing") ? "fishing" : path.includes("market") ? "market" : path.includes("steal") ? "steal" : path.includes("plot") || path.includes("plots") ? "farming" : "system",
    text,
    severity: "success"
  });
}

export function makeActionFeedback(path: string, result: ActionResponse<unknown>): Omit<FeedbackEvent, "id"> | undefined {
  if (!result.ok || !result.data || typeof result.data !== "object") return undefined;
  const data = result.data as {
    gain?: number;
    harvested?: InventoryStack;
    loot?: InventoryStack[];
    stolen?: InventoryStack;
  };
  if (path.includes("/market/sell") && data.gain) {
    return { kind: "coins", text: `+${data.gain} 金` };
  }
  if (path.includes("/plots/harvest") && data.harvested) {
    return { kind: "crop", text: `+${describeStack(data.harvested)}` };
  }
  if (path.includes("/actions/fishing/claim") && data.loot?.length) {
    return { kind: "loot", text: data.loot.slice(0, 2).map(describeStack).join(" / ") };
  }
  if (path.includes("/plots/steal") && data.stolen) {
    return { kind: "steal", text: `+${describeStack(data.stolen)}` };
  }
  return undefined;
}

function describeStack(stack: Pick<InventoryStack, "itemId" | "quantity">) {
  const item = getAtlasItem(stack.itemId);
  return `${item?.name ?? stack.itemId} x${stack.quantity}`;
}

function stackKey(stack: Pick<InventoryStack, "itemId" | "quality" | "qualityScore" | "affixId">) {
  return inventoryStackKey(stack);
}

function tips(world: WorldSnapshot) {
  return [
    `${world.weather.label}天会改变鱼群倾向`,
    `${world.season.trait}影响市场估值`,
    "钓鱼固定带种子，品质由服务端结算",
    "排行榜只认服务端资产"
  ];
}
