import { getAtlasItem } from "@synergy/shared";
import type { ActionResponse, BootstrapResponse, FeedMessage, InventoryStack, PlayerPublic, PlayerSnapshot, WorldSnapshot } from "@synergy/shared";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import type { Dispatch } from "react";
import { bootstrap, createSyncClient, getPlayerId, getPublicFarm, makeActionPayload, postAction } from "./api";
import type { PublicFarmResponse } from "./api";
import { appReducer, initialAppState, makeFeedMessage } from "./appState";
import type { AppAction } from "./appState";
import { addPendingAction, listPendingActions, loadSnapshot, removePendingAction, saveSnapshot } from "./storage";
import { GameScreen, parseStackKey, progressBetween, progressForPlot } from "./visual/GameScreen";
import type { InventoryFilter } from "./visual/GameScreen";

export function App() {
  const [state, dispatch] = useReducer(appReducer, initialAppState);
  const [now, setNow] = useState(() => Date.now());
  const [useBait, setUseBait] = useState(false);
  const [selectedSeed, setSelectedSeed] = useState("");
  const [selectedSell, setSelectedSell] = useState("");
  const [seedPickerPlotId, setSeedPickerPlotId] = useState<string>();
  const [inventoryFilter, setInventoryFilter] = useState<InventoryFilter>("all");
  const [friendFarm, setFriendFarm] = useState<PublicFarmResponse>();
  const [tipsIndex, setTipsIndex] = useState(0);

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

  const seedOptions = useMemo(() => {
    return (state.player?.inventory ?? []).filter((stack) => getAtlasItem(stack.itemId)?.type === "seed" && stack.quantity > 0);
  }, [state.player]);

  const sellOptions = useMemo(() => {
    return (state.player?.inventory ?? []).filter((stack) => stack.quantity > 0);
  }, [state.player]);

  useEffect(() => {
    if (!selectedSeed && seedOptions[0]) {
      setSelectedSeed(stackKey(seedOptions[0]));
    }
    if (!selectedSell && sellOptions[0]) {
      setSelectedSell(stackKey(sellOptions[0]));
    }
  }, [seedOptions, selectedSeed, selectedSell, sellOptions]);

  const marketPrice = useMemo(() => new Map((state.world?.market ?? []).map((entry) => [`${entry.itemId}:${entry.quality}`, entry.price])), [state.world]);
  const assetValue = state.player?.public.assetValue ?? 0;
  const fishingProgress = state.player?.fishingTask ? progressBetween(state.player.fishingTask.startsAt, state.player.fishingTask.endsAt, now) : 0;
  const currentTip = state.world ? tips(state.world)[tipsIndex % tips(state.world).length] : "正在读取图鉴";
  const avatarDirection = state.player?.fishingTask ? "left" : state.player?.plots.some((plot) => progressForPlot(plot, now) >= 1) ? "down" : "right";
  const readyFishing = state.player?.fishingTask && fishingProgress >= 1;

  async function startFishing() {
    const baitAvailable = (state.player?.inventory ?? []).some((stack) => stack.itemId === "driftwood_bait" && stack.quantity > 0);
    await action<{ player: PlayerSnapshot }>("/actions/fishing/start", {
      baitItemId: useBait && baitAvailable ? "driftwood_bait" : undefined
    });
  }

  async function claimFishing() {
    if (!state.player?.fishingTask) return;
    await action<{ player: PlayerSnapshot; loot: InventoryStack[] }>("/actions/fishing/claim", { taskId: state.player.fishingTask.id });
  }

  async function plant(plotId: string, seedKey = selectedSeed) {
    const stack = parseStackKey(seedKey);
    if (!stack) return;
    await action<{ player: PlayerSnapshot }>("/plots/plant", {
      plotId,
      seedItemId: stack.itemId,
      quality: stack.quality
    });
    setSeedPickerPlotId(undefined);
  }

  async function harvest(plotId: string) {
    await action<{ player: PlayerSnapshot }>("/plots/harvest", { plotId });
  }

  async function unlock(plotId: string) {
    if (!window.confirm("确认花费金币解锁这块地？")) return;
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
        dispatch({ type: "TOAST", toast: { kind: "warn", message: "这位群友暂无可偷作物" } });
        return;
      }
      await action<{ player: PlayerSnapshot }>("/plots/steal", {
        targetPlayerId: friend.id,
        plotId: target.id
      });
    } catch {
      dispatch({ type: "TOAST", toast: { kind: "warn", message: "群友农场读取失败" } });
    }
  }

  async function action<T>(path: string, extra: Record<string, unknown>) {
    if (!state.world) return;
    const payload = makeActionPayload(extra, state.world);
    dispatch({ type: "SYNC", sync: "syncing", message: "提交操作中" });
    try {
      const result = await postAction<T>(path, payload);
      const feed = makePersonalFeed(path, result);
      dispatch({ type: "ACTION_RESULT", result, message: feed });
      await saveResultSnapshot(state, result);
      dispatch({ type: "SYNC", sync: "online", pendingActions: (await listPendingActions()).length });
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
      selectedSeed={selectedSeed}
      selectedSell={selectedSell}
      seedPickerPlotId={seedPickerPlotId}
      inventoryFilter={inventoryFilter}
      seedOptions={seedOptions}
      sellOptions={sellOptions}
      marketPrice={marketPrice}
      assetValue={assetValue}
      fishingProgress={fishingProgress}
      currentTip={currentTip}
      avatarDirection={avatarDirection}
      readyFishing={readyFishing}
      personalFeed={state.personalFeed}
      worldFeed={state.worldFeed}
      onUseBaitChange={setUseBait}
      onSelectedSeedChange={setSelectedSeed}
      onSelectedSellChange={setSelectedSell}
      onInventoryFilterChange={setInventoryFilter}
      onStartFishing={() => void startFishing()}
      onClaimFishing={() => void claimFishing()}
      onOpenSeedPicker={setSeedPickerPlotId}
      onCloseSeedPicker={() => setSeedPickerPlotId(undefined)}
      onPlant={(plotId, seedKey) => void plant(plotId, seedKey)}
      onHarvest={(plotId) => void harvest(plotId)}
      onUnlock={(plotId) => void unlock(plotId)}
      onSellSelected={() => void sellSelected()}
      onSteal={(friend) => void steal(friend)}
    />
  );
}

async function flushPending(world: WorldSnapshot, dispatch: Dispatch<AppAction>) {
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

function stackKey(stack: Pick<InventoryStack, "itemId" | "quality">) {
  return `${stack.itemId}:${stack.quality}`;
}

function tips(world: WorldSnapshot) {
  return [
    `${world.weather.label}天会改变鱼群倾向`,
    `${world.season.trait}影响市场估值`,
    "钓鱼固定带种子，品质由服务端结算",
    "排行榜只认服务端资产"
  ];
}
