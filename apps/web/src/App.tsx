import { getAtlasItem } from "@synergy/shared";
import type { ActionResponse, BootstrapResponse, InventoryStack, PlayerPublic, PlayerSnapshot, WorldSnapshot } from "@synergy/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { bootstrap, getPlayerId, getPublicFarm, makeActionPayload, openSyncSocket, postAction } from "./api";
import type { PublicFarmResponse } from "./api";
import { addPendingAction, listPendingActions, loadSnapshot, removePendingAction, saveSnapshot } from "./storage";
import { GameScreen, parseStackKey, progressBetween, progressForPlot } from "./visual/GameScreen";
import type { SyncState, ToastState } from "./visual/GameScreen";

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
    } catch {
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
  const assetValue = player?.public.assetValue ?? 0;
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
    <GameScreen
      player={player}
      world={world}
      sync={sync}
      toast={toast}
      now={now}
      useBait={useBait}
      selectedSeed={selectedSeed}
      selectedSell={selectedSell}
      seedOptions={seedOptions}
      sellOptions={sellOptions}
      marketPrice={marketPrice}
      assetValue={assetValue}
      fishingProgress={fishingProgress}
      currentTip={currentTip}
      avatarDirection={avatarDirection}
      readyFishing={readyFishing}
      onUseBaitChange={setUseBait}
      onSelectedSeedChange={setSelectedSeed}
      onSelectedSellChange={setSelectedSell}
      onStartFishing={() => void startFishing()}
      onClaimFishing={() => void claimFishing()}
      onPlant={(plotId) => void plant(plotId)}
      onHarvest={(plotId) => void harvest(plotId)}
      onUnlock={(plotId) => void unlock(plotId)}
      onSellSelected={() => void sellSelected()}
      onSteal={(friend) => void steal(friend)}
    />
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
  for (const pendingAction of pending.slice(0, 5)) {
    try {
      const result = await postAction(pendingAction.path, { ...pendingAction.payload, atlasHash: world.atlasHash });
      applyActionResult(result, setPlayer, setWorld);
      await removePendingAction(pendingAction.id);
    } catch {
      setToast({ kind: "warn", message: "仍有操作等待重试" });
      return;
    }
  }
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
