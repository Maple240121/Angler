import { z } from "zod";
import { GAME_VERSION } from "./constants.js";
import { QUALITIES } from "./types.js";

export const qualitySchema = z.enum(QUALITIES);
export const qualityScoreSchema = z.number().int().min(0).max(100).default(0);
export const affixIdSchema = z.string().min(2).max(64).optional();
export const fishingModeSchema = z.enum(["quick", "deep"]).default("quick");

export const baseActionSchema = z.object({
  clientActionId: z.string().min(8).max(120),
  version: z.string().default(GAME_VERSION),
  atlasHash: z.string().min(10).optional()
});

export const fishingStartSchema = baseActionSchema.extend({
  slotId: z.string().min(3).optional(),
  mode: fishingModeSchema,
  baitItemId: z.string().optional()
});

export const fishingClaimSchema = baseActionSchema.extend({
  taskId: z.string().min(3)
});

export const plotPlantSchema = baseActionSchema.extend({
  plotId: z.string().min(2),
  seedItemId: z.string().min(3),
  quality: qualitySchema,
  qualityScore: qualityScoreSchema,
  affixId: affixIdSchema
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
  qualityScore: qualityScoreSchema,
  affixId: affixIdSchema,
  quantity: z.number().int().positive().max(999)
});

export const rodPurchaseSchema = baseActionSchema.extend({
  itemId: z.string().min(3)
});

export const rodEquipSchema = baseActionSchema.extend({
  itemId: z.string().min(3).optional()
});

export const rodSlotUnlockSchema = baseActionSchema.extend({
  slotId: z.string().min(3).optional()
});

export const charmUseSchema = baseActionSchema.extend({
  itemId: z.string().min(3)
});

export const itemPurchaseSchema = baseActionSchema.extend({
  itemId: z.string().min(3),
  quantity: z.number().int().positive().max(99).default(1)
});

export const itemCraftSchema = baseActionSchema.extend({
  recipeId: z.enum(["spicy_bait_from_fire_pepper"])
});

export const guideProgressSchema = z.object({
  step: z.enum(["fishing", "planting", "harvesting", "selling", "stealing"])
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
export type RodPurchaseInput = z.infer<typeof rodPurchaseSchema>;
export type RodEquipInput = z.infer<typeof rodEquipSchema>;
export type RodSlotUnlockInput = z.infer<typeof rodSlotUnlockSchema>;
export type CharmUseInput = z.infer<typeof charmUseSchema>;
export type ItemPurchaseInput = z.infer<typeof itemPurchaseSchema>;
export type ItemCraftInput = z.infer<typeof itemCraftSchema>;
export type GuideProgressInput = z.infer<typeof guideProgressSchema>;
