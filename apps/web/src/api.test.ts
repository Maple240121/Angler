import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSyncClient } from "./api";

type Listener = (event: Event) => void;

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  readonly listeners = new Map<string, Listener[]>();

  constructor(readonly url: string) {
    FakeWebSocket.instances.push(this);
  }

  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  close() {
    this.dispatch("close");
  }

  dispatch(type: string) {
    for (const listener of this.listeners.get(type) ?? []) {
      listener({ type } as Event);
    }
  }
}

describe("createSyncClient", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeWebSocket.instances = [];
    vi.stubGlobal("window", {
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout
    });
    vi.stubGlobal("WebSocket", FakeWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("schedules exponential reconnect after a socket close", () => {
    const scheduled: number[] = [];
    createSyncClient("player-test", {
      onMessage: vi.fn(),
      onReconnectScheduled: (delayMs) => scheduled.push(delayMs)
    });

    FakeWebSocket.instances[0].dispatch("close");
    expect(scheduled).toEqual([1000]);
    vi.advanceTimersByTime(999);
    expect(FakeWebSocket.instances).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeWebSocket.instances).toHaveLength(2);

    FakeWebSocket.instances[1].dispatch("close");
    expect(scheduled).toEqual([1000, 2000]);
  });

  it("does not reconnect after manual close", () => {
    const client = createSyncClient("player-test", {
      onMessage: vi.fn()
    });

    client.close();
    vi.advanceTimersByTime(30_000);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("ignores close events from stale sockets after an immediate reconnect", () => {
    const scheduled: number[] = [];
    const client = createSyncClient("player-test", {
      onMessage: vi.fn(),
      onReconnectScheduled: (delayMs) => scheduled.push(delayMs)
    });
    const staleSocket = FakeWebSocket.instances[0];

    client.reconnectNow();
    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(scheduled).toEqual([]);

    staleSocket.dispatch("close");
    vi.advanceTimersByTime(30_000);

    expect(scheduled).toEqual([]);
    expect(FakeWebSocket.instances).toHaveLength(2);
  });
});
