import type { FeedKind, FeedMessage, FeedSeverity, PlayerPublic, Quality } from "@synergy/shared";
import { QUALITY_LABEL } from "@synergy/shared";

interface WorldEventInput {
  kind: FeedKind;
  actor: PlayerPublic;
  text: string;
  severity?: FeedSeverity;
}

export function makeWorldEvent(input: WorldEventInput): FeedMessage {
  return {
    id: `world-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    scope: "world",
    kind: input.kind,
    text: input.text,
    createdAt: new Date().toISOString(),
    actorId: input.actor.id,
    severity: input.severity ?? "info"
  };
}

export function stealEvent(actor: PlayerPublic, target: PlayerPublic, itemName: string, quality: Quality): FeedMessage {
  return makeWorldEvent({
    kind: "steal",
    actor,
    text: `「${actor.nickname}」顺走了「${target.nickname}」的${QUALITY_LABEL[quality]}${itemName}`,
    severity: quality === "epic" || quality === "legendary" ? "rare" : "success"
  });
}

export function rareFishingEvent(actor: PlayerPublic, itemName: string, quality: Quality): FeedMessage | undefined {
  if (quality !== "rare" && quality !== "epic" && quality !== "legendary") {
    return undefined;
  }
  return makeWorldEvent({
    kind: "fishing",
    actor,
    text: `「${actor.nickname}」钓到了${QUALITY_LABEL[quality]}${itemName}`,
    severity: quality === "rare" ? "success" : "rare"
  });
}

export function largeSaleEvent(actor: PlayerPublic, gain: number): FeedMessage | undefined {
  if (gain < 300) {
    return undefined;
  }
  return makeWorldEvent({
    kind: "market",
    actor,
    text: `「${actor.nickname}」完成一笔 ${gain} 金的大额交易`,
    severity: "rare"
  });
}

export function presenceEvent(actor: PlayerPublic, online: boolean): FeedMessage {
  return makeWorldEvent({
    kind: "presence",
    actor,
    text: `「${actor.nickname}」${online ? "上线了" : "离线了"}`,
    severity: "info"
  });
}

export interface BroadcastTextAdapter {
  render(event: FeedMessage): Promise<FeedMessage>;
}

export const templateBroadcastAdapter: BroadcastTextAdapter = {
  async render(event) {
    return event;
  }
};
