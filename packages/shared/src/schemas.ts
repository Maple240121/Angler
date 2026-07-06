import { z } from "zod";
import { GAME_VERSION } from "./constants.js";
import { QUALITIES } from "./types.js";

export const qualitySchema = z.enum(QUALITIES);

export const baseActionSchema = z.object({
  clientActionId: z.string().min(8).max(120),
  version: z.string().default(GAME_VERSION),
  atlasHash: z.string().min(10).optional()
});

export const fishingStartSchema = baseActionSchema.extend({
  baitItemId: z.string().optional()
});

export const fishingClaimSchema = baseActionSchema.extend({
  taskId: z.string().min(3)
});

export const plotPlantSchema = baseActionSchema.extend({
  plotId: z.string().min(2),
  seedItemId: z.string().min(3),
  quality: qualitySchema
});

export const plotIdActionSchema = baseActionSchema.extend({
  plotId: z.string().min(2)
});

export const stealPlotSchema = baseActionSchema.extend({
  targetPlayerId: z.string().min(3),
  plotId: z.string().min(2)
});

export const marketSellSchema = baseActionSchema.extend({
  itemId: z.string().min(3),
  quality: qualitySchema,
  quantity: z.number().int().positive().max(999)
});

export const bootstrapQuerySchema = z.object({
  nickname: z.string().min(1).max(20).optional()
});

export const publicProfileSchema = z.object({
  nickname: z.string().min(1).max(20),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  tags: z.array(z.string().min(1).max(12)).max(4)
});

export type FishingStartInput = z.infer<typeof fishingStartSchema>;
export type FishingClaimInput = z.infer<typeof fishingClaimSchema>;
export type PlotPlantInput = z.infer<typeof plotPlantSchema>;
export type PlotIdActionInput = z.infer<typeof plotIdActionSchema>;
export type StealPlotInput = z.infer<typeof stealPlotSchema>;
export type MarketSellInput = z.infer<typeof marketSellSchema>;
