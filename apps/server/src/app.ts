import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import {
  bootstrapQuerySchema,
  fishingClaimSchema,
  fishingStartSchema,
  marketSellSchema,
  plotIdActionSchema,
  plotPlantSchema,
  publicProfileSchema,
  stealPlotSchema
} from "@synergy/shared";
import Fastify from "fastify";
import { ZodError, type ZodSchema } from "zod";
import { createDatabase, createRedis } from "./db/client.js";
import { log, warn } from "./logging.js";
import { GameService } from "./service.js";

export function buildApp() {
  createDatabase();
  createRedis();
  const game = new GameService();
  game.start();

  const app = Fastify({ logger: false });
  app.decorate("game", game);

  app.register(cors, {
    origin: process.env.WEB_ORIGIN ?? true,
    credentials: true
  });
  app.register(websocket, { options: { maxPayload: 64 * 1024 } });

  app.get("/health", async () => ({ ok: true, at: new Date().toISOString() }));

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

  app.get("/leaderboard/assets", async () => game.leaderboard());

  app.get<{ Params: { playerId: string } }>("/players/:playerId/farm", async (request, reply) => {
    const farm = game.publicFarm(request.params.playerId);
    if (!farm) {
      return reply.status(404).send({ ok: false, message: "群友不存在" });
    }
    return farm;
  });

  app.get("/sync", { websocket: true }, (socket, request) => {
    const queryPlayerId = new URL(request.url ?? "/sync", "http://localhost").searchParams.get("playerId");
    const playerId = queryPlayerId ?? getPlayerId(request.headers);
    game.connect(playerId, socket);
    socket.on("close", () => game.disconnect(playerId, socket));
    socket.on("error", (error: Error) => warn("sync", "socket_error", { playerId, message: error.message }));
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
