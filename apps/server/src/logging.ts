export type LogModule =
  | "auth"
  | "profile"
  | "inventory"
  | "fishing"
  | "farming"
  | "market"
  | "weather"
  | "leaderboard"
  | "sync"
  | "version"
  | "broadcast"
  | "validation"
  | "audit"
  | "server";

export function log(module: LogModule, event: string, data: Record<string, unknown> = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level: "info",
    module,
    event,
    ...data
  };
  console.log(JSON.stringify(entry));
}

export function warn(module: LogModule, event: string, data: Record<string, unknown> = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level: "warn",
    module,
    event,
    ...data
  };
  console.warn(JSON.stringify(entry));
}
