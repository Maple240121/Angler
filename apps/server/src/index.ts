import { buildApp } from "./app.js";
import { log, warn } from "./logging.js";

const port = Number.parseInt(process.env.PORT ?? "8787", 10);
const host = process.env.HOST ?? "0.0.0.0";
const app = buildApp();

const shutdown = async (signal: string) => {
  warn("server", "shutdown", { signal });
  await app.close();
  process.exit(0);
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

await app.listen({ port, host });
log("server", "listening", { port, host });
