import type { SeasonState } from "./types.js";

interface SeasonTheme {
  themeId: string;
  label: string;
  months: number[];
  trait: string;
  growTimeMultiplier: number;
  fishMultiplier: number;
  marketMultiplier: number;
  seedDropMultiplier: number;
  harvestBonus: number;
  stealMultiplier: number;
  qualityBonus: number;
  supplyVolatility: number;
  unlockedItemIds: string[];
  affixBias?: string;
}

export const SEASON_THEMES: SeasonTheme[] = [
  {
    themeId: "star_night_festival",
    label: "星夜祭",
    months: [1, 2],
    trait: "年度盛典",
    growTimeMultiplier: 1,
    fishMultiplier: 1.05,
    marketMultiplier: 1.25,
    seedDropMultiplier: 1,
    harvestBonus: 0,
    stealMultiplier: 2,
    qualityBonus: 4,
    supplyVolatility: 1.15,
    unlockedItemIds: ["starfruit_seed", "starfruit"],
    affixBias: "mystic"
  },
  {
    themeId: "spring_sprout",
    label: "春芽季",
    months: [3, 4],
    trait: "万物萌发",
    growTimeMultiplier: 0.85,
    fishMultiplier: 1,
    marketMultiplier: 1,
    seedDropMultiplier: 2,
    harvestBonus: 0,
    stealMultiplier: 1,
    qualityBonus: 1,
    supplyVolatility: 0.9,
    unlockedItemIds: ["spring_radish_seed", "spring_radish"],
    affixBias: "nature"
  },
  {
    themeId: "rain_lotus",
    label: "雨莲季",
    months: [5, 6],
    trait: "雨季丰收",
    growTimeMultiplier: 0.92,
    fishMultiplier: 1.12,
    marketMultiplier: 1.08,
    seedDropMultiplier: 1.15,
    harvestBonus: 0,
    stealMultiplier: 1,
    qualityBonus: 2,
    supplyVolatility: 1,
    unlockedItemIds: ["rain_swallow_carp"],
    affixBias: "nature"
  },
  {
    themeId: "fire_pepper_tide",
    label: "火椒潮",
    months: [7, 8],
    trait: "高温市集",
    growTimeMultiplier: 1.03,
    fishMultiplier: 1.08,
    marketMultiplier: 1.15,
    seedDropMultiplier: 1,
    harvestBonus: 0,
    stealMultiplier: 1,
    qualityBonus: 1,
    supplyVolatility: 1.25,
    unlockedItemIds: ["spicy_bait"],
    affixBias: "mutation"
  },
  {
    themeId: "harvest_plenty",
    label: "丰饶季",
    months: [9, 10],
    trait: "秋收庆典",
    growTimeMultiplier: 0.96,
    fishMultiplier: 1,
    marketMultiplier: 1.2,
    seedDropMultiplier: 1,
    harvestBonus: 1,
    stealMultiplier: 1.1,
    qualityBonus: 1,
    supplyVolatility: 2,
    unlockedItemIds: [],
    affixBias: "fate"
  },
  {
    themeId: "frost_trial",
    label: "霜线试炼",
    months: [11, 12],
    trait: "寒冬挑战",
    growTimeMultiplier: 1.3,
    fishMultiplier: 1.1,
    marketMultiplier: 1.1,
    seedDropMultiplier: 0.9,
    harvestBonus: 0,
    stealMultiplier: 0.85,
    qualityBonus: 10,
    supplyVolatility: 1.1,
    unlockedItemIds: ["ice_scale_salmon"],
    affixBias: "time"
  }
];

export function getSeasonTheme(month: number): SeasonTheme {
  return SEASON_THEMES.find((season) => season.months.includes(month)) ?? SEASON_THEMES[0];
}

export function seasonForDate(date = new Date()): SeasonState {
  const month = date.getUTCMonth() + 1;
  const theme = getSeasonTheme(month);
  const startsMonth = Math.min(...theme.months) - 1;
  const endsMonth = Math.max(...theme.months);
  const starts = new Date(Date.UTC(date.getUTCFullYear(), startsMonth, 1, -4, 0, 0));
  const ends = new Date(Date.UTC(date.getUTCFullYear(), endsMonth, 1, -4, 0, 0));
  return {
    id: `${date.getUTCFullYear()}-${theme.themeId}`,
    label: theme.label,
    trait: theme.trait,
    themeId: theme.themeId,
    growTimeMultiplier: theme.growTimeMultiplier,
    fishMultiplier: theme.fishMultiplier,
    marketMultiplier: theme.marketMultiplier,
    seedDropMultiplier: theme.seedDropMultiplier,
    harvestBonus: theme.harvestBonus,
    stealMultiplier: theme.stealMultiplier,
    qualityBonus: theme.qualityBonus,
    supplyVolatility: theme.supplyVolatility,
    unlockedItemIds: theme.unlockedItemIds,
    affixBias: theme.affixBias,
    startsAt: starts.toISOString(),
    endsAt: ends.toISOString()
  };
}
