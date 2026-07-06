import { openDB } from "idb";
import type { BootstrapResponse } from "@synergy/shared";
import type { ActionPayload } from "./api";

const DB_NAME = "synergy-web-cache";
const SNAPSHOT_STORE = "snapshots";
const PENDING_STORE = "pendingActions";

interface PendingAction {
  id: string;
  path: string;
  payload: ActionPayload;
  createdAt: string;
}

async function db() {
  return openDB(DB_NAME, 1, {
    upgrade(database) {
      database.createObjectStore(SNAPSHOT_STORE);
      database.createObjectStore(PENDING_STORE, { keyPath: "id" });
    }
  });
}

export async function saveSnapshot(snapshot: BootstrapResponse) {
  const database = await db();
  await database.put(SNAPSHOT_STORE, snapshot, "latest");
}

export async function loadSnapshot(): Promise<BootstrapResponse | undefined> {
  const database = await db();
  return database.get(SNAPSHOT_STORE, "latest");
}

export async function addPendingAction(path: string, payload: ActionPayload) {
  const database = await db();
  const pending: PendingAction = {
    id: payload.clientActionId,
    path,
    payload,
    createdAt: new Date().toISOString()
  };
  await database.put(PENDING_STORE, pending);
}

export async function listPendingActions(): Promise<PendingAction[]> {
  const database = await db();
  return database.getAll(PENDING_STORE);
}

export async function removePendingAction(id: string) {
  const database = await db();
  await database.delete(PENDING_STORE, id);
}
