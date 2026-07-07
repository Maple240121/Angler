import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import {
  bootstrapQuerySchema,
  charmUseSchema,
  fishingClaimSchema,
  fishingStartSchema,
  guideProgressSchema,
  itemCraftSchema,
  itemPurchaseSchema,
  marketSellSchema,
  plotIdActionSchema,
  plotPlantSchema,
  publicProfileSchema,
  rodEquipSchema,
  rodPurchaseSchema,
  rodSlotUnlockSchema,
  stealPlotSchema
} from "@synergy/shared";
import Fastify from "fastify";
import { ZodError, type ZodSchema } from "zod";
import { createDatabase, createRedis } from "./db/client.js";
import { log, warn } from "./logging.js";
import { createGameRepository } from "./repository.js";
import { GameService } from "./service.js";

export function buildApp() {
  const database = createDatabase();
  createRedis();
  const game = new GameService(createGameRepository(database));
  game.start();

  const app = Fastify({ logger: false });
  app.decorate("game", game);

  app.register(cors, {
    origin: process.env.WEB_ORIGIN ?? true,
    credentials: true
  });
  app.register(websocket, { options: { maxPayload: 64 * 1024 } });

  app.get("/health", async () => ({ ok: true, at: new Date().toISOString(), storage: game.storageMode() }));

  app.get("/version/manifest", async () => game.versionManifest());

  app.get("/bootstrap", async (request) => {
    const playerId = getPlayerId(request.headers);
    const query = parseSchema(bootstrapQuerySchema, request.query);
    return game.bootstrap(playerId, query.nickname);
  });

  app.post("/profile", async (request) => {
    const playerId = getPlayerId(request.headers);
    const profile = parseSchema(publicProfileSchema, request.body);
    return game.updateProfile(playerId, profile);
  });

  app.post("/actions/fishing/start", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.startFishing(playerId, parseSchema(fishingStartSchema, request.body));
  });

  app.post("/actions/fishing/claim", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.claimFishing(playerId, parseSchema(fishingClaimSchema, request.body));
  });

  app.post("/plots/plant", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.plant(playerId, parseSchema(plotPlantSchema, request.body));
  });

  app.post("/plots/harvest", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.harvest(playerId, parseSchema(plotIdActionSchema, request.body));
  });

  app.post("/plots/steal", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.steal(playerId, parseSchema(stealPlotSchema, request.body));
  });

  app.post("/plots/unlock", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.unlockPlot(playerId, parseSchema(plotIdActionSchema, request.body));
  });

  app.get("/market/prices", async () => game.market());

  app.post("/market/sell", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.sell(playerId, parseSchema(marketSellSchema, request.body));
  });

  app.post("/rods/purchase", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.purchaseRod(playerId, parseSchema(rodPurchaseSchema, request.body));
  });

  app.post("/rods/equip", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.equipRod(playerId, parseSchema(rodEquipSchema, request.body));
  });

  app.post("/rods/unlock-slot", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.unlockFishingSlot(playerId, parseSchema(rodSlotUnlockSchema, request.body));
  });

  app.post("/charms/use", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.useCharm(playerId, parseSchema(charmUseSchema, request.body));
  });

  app.post("/items/purchase", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.purchaseItem(playerId, parseSchema(itemPurchaseSchema, request.body));
  });

  app.post("/items/craft", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.craftItem(playerId, parseSchema(itemCraftSchema, request.body));
  });

  app.post("/guide/progress", async (request) => {
    const playerId = getPlayerId(request.headers);
    const body = parseSchema(guideProgressSchema, request.body);
    return game.recordGuideProgress(playerId, body.step);
  });

  app.get("/leaderboard/assets", async () => game.leaderboard());

  app.get("/atlas/progress", async (request) => {
    const playerId = getPlayerId(request.headers);
    return game.atlasProgress(playerId);
  });

  app.get<{ Params: { playerId: string } }>("/players/:playerId/farm", async (request, reply) => {
    const farm = game.publicFarm(request.params.playerId);
    if (!farm) {
      return reply.status(404).send({ ok: false, message: "群友不存在" });
    }
    return farm;
  });

  app.after((error) => {
    if (error) throw error;
    app.get("/sync", { websocket: true }, (socket, request) => {
      const queryPlayerId = new URL(request.url ?? "/sync", "http://localhost").searchParams.get("playerId");
      const playerId = queryPlayerId ?? getPlayerId(request.headers);
      const peer = toSocketPeer(socket);
      void game.connect(playerId, peer).catch((error: unknown) => warn("sync", "connect_failed", { playerId, message: error instanceof Error ? error.message : "unknown websocket connect error" }));
      onSocketEvent(socket, "close", () => game.disconnect(playerId, peer));
      onSocketEvent(socket, "error", (socketError) => warn("sync", "socket_error", { playerId, message: socketError instanceof Error ? socketError.message : "unknown websocket error" }));
    });
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      log("validation", "bad_request", { issues: error.issues });
      return reply.status(400).send({ ok: false, message: "请求格式不合法", issues: error.issues });
    }
    warn("server", "unhandled_error", { message: error instanceof Error ? error.message : String(error) });
    return reply.status(500).send({ ok: false, message: "服务端错误" });
  });

  app.addHook("onClose", async () => {
    game.stop();
  });

  return app;
}

function getPlayerId(headers: Record<string, string | string[] | undefined>) {
  const raw = headers["x-player-id"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value?.trim() || "guest-dev";
}

function parseSchema<T>(schema: ZodSchema<T>, value: unknown): T {
  return schema.parse(value);
}

interface RawSocketLike {
  send?: (data: string) => void;
  close?: () => void;
  terminate?: () => void;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  socket?: RawSocketLike;
}

function toSocketPeer(socket: unknown) {
  const transport = resolveSocketTransport(socket);
  return {
    send(data: string) {
      transport.send?.(data);
    },
    close() {
      if (typeof transport.close === "function") {
        transport.close();
      } else {
        transport.terminate?.();
      }
    }
  };
}

function resolveSocketTransport(socket: unknown): RawSocketLike {
  const candidate = socket as RawSocketLike;
  const transport = typeof candidate.send === "function" ? candidate : candidate.socket;
  if (!transport || typeof transport.send !== "function") {
    throw new Error("WebSocket transport is missing send()");
  }
  return transport;
}

function onSocketEvent(socket: unknown, event: "close" | "error", listener: (...args: unknown[]) => void) {
  const candidate = socket as RawSocketLike;
  const emitter = typeof candidate.on === "function" ? candidate : candidate.socket;
  emitter?.on?.(event, listener);
}
