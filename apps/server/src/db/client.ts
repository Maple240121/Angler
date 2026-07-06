import { drizzle } from "drizzle-orm/node-postgres";
import Redis from "ioredis";
import pg from "pg";
import * as schema from "./schema.js";
import { log, warn } from "../logging.js";

export function createDatabase() {
  if (!process.env.DATABASE_URL) {
    warn("server", "postgres_disabled", { reason: "DATABASE_URL not set; memory store remains authoritative for this run" });
    return undefined;
  }
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  log("server", "postgres_configured");
  return drizzle(pool, { schema });
}

export function createRedis() {
  if (!process.env.REDIS_URL) {
    warn("server", "redis_disabled", { reason: "REDIS_URL not set; in-process websocket broadcast is active" });
    return undefined;
  }
  const redis = new Redis(process.env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 2 });
  redis.on("error", (error) => warn("broadcast", "redis_error", { message: error.message }));
  void redis.connect().then(() => log("broadcast", "redis_connected"));
  return redis;
}
