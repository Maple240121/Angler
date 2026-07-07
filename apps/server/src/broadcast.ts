import type { FeedKind, FeedMessage, FeedSeverity, PlayerPublic, Quality } from "@synergy/shared";
import { QUALITY_LABEL } from "@synergy/shared";

interface WorldEventInput {
  kind: FeedKind;
  actor: PlayerPublic;
  text: string;
  severity?: FeedSeverity;
}

interface PersonalEventInput {
  kind: FeedKind;
  actorId?: string;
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

export function makePersonalEvent(input: PersonalEventInput): FeedMessage {
  return {
    id: `personal-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    scope: "personal",
    kind: input.kind,
    text: input.text,
    createdAt: new Date().toISOString(),
    actorId: input.actorId,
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

export function seasonEvent(actor: PlayerPublic, seasonLabel: string, trait: string): FeedMessage {
  return makeWorldEvent({
    kind: "milestone",
    actor,
    text: `「${seasonLabel}」开始：${trait}`,
    severity: "rare"
  });
}

export function weatherEvent(actor: PlayerPublic, weatherLabel: string): FeedMessage {
  return makeWorldEvent({
    kind: "milestone",
    actor,
    text: `今日天气切换为「${weatherLabel}」，鱼汛与行情已更新`,
    severity: "info"
  });
}

export function rankMilestoneEvent(actor: PlayerPublic, assetValue: number): FeedMessage {
  return makeWorldEvent({
    kind: "milestone",
    actor,
    text: `「${actor.nickname}」登上资产榜首，身家 ${assetValue} 金`,
    severity: "rare"
  });
}

export function cropReadyEvent(cropName: string, quantity: number): FeedMessage {
  return makePersonalEvent({
    kind: "farming",
    text: `${cropName} 已成熟，可收获 ${quantity} 个`,
    severity: "success"
  });
}

export function stolenNoticeEvent(actor: PlayerPublic, itemName: string, quality: Quality, quantity: number): FeedMessage {
  return makePersonalEvent({
    kind: "steal",
    actorId: actor.id,
    text: `「${actor.nickname}」偷走了你的 ${QUALITY_LABEL[quality]}${itemName} x${quantity}`,
    severity: quality === "epic" || quality === "legendary" ? "rare" : "warning"
  });
}

export interface BroadcastTextAdapter {
  render(event: FeedMessage): Promise<FeedMessage>;
}

export const templateBroadcastAdapter: BroadcastTextAdapter = {
  async render(event) {
    if (!process.env.DEEPSEEK_API_KEY || event.severity !== "rare") {
      return event;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const response = await fetch(process.env.DEEPSEEK_API_URL ?? "https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`
        },
        body: JSON.stringify({
          model: process.env.DEEPSEEK_MODEL ?? "deepseek-v4-flash",
          messages: [
            { role: "system", content: "你是像素风挂机游戏 Angler 的世界频道播报员。只输出一句简短中文播报。" },
            { role: "user", content: event.text }
          ],
          temperature: 0.9,
          max_tokens: 80
        }),
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (!response.ok) return event;
      const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = body.choices?.[0]?.message?.content?.trim();
      return text ? { ...event, text } : event;
    } catch {
      return event;
    }
  }
};
