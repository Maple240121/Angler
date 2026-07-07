import type { AffixDefinition, Quality } from "./types.js";

export const AFFIXES: AffixDefinition[] = [
  { id: "dew_touched", family: "nature", name: "沾露", minQuality: "fine", valueMultiplier: 1.08 },
  { id: "thunder_marked", family: "nature", name: "雷击纹", minQuality: "rare", valueMultiplier: 1.22 },
  { id: "moonlit", family: "nature", name: "月华浸染", minQuality: "epic", valueMultiplier: 1.5 },
  { id: "ancient_breath", family: "nature", name: "太古龙息", minQuality: "legendary", valueMultiplier: 2.1 },
  { id: "plump", family: "mutation", name: "肥美", minQuality: "fine", valueMultiplier: 1.06 },
  { id: "twin_headed", family: "mutation", name: "双头", minQuality: "rare", valueMultiplier: 1.2 },
  { id: "reverse_scale", family: "mutation", name: "逆鳞生长", minQuality: "epic", valueMultiplier: 1.48 },
  { id: "void_tendril", family: "mutation", name: "虚空触须", minQuality: "legendary", valueMultiplier: 2.05 },
  { id: "moldy_luck", family: "fate", name: "发霉好运", minQuality: "fine", valueMultiplier: 1.04 },
  { id: "gambler_blessing", family: "fate", name: "赌徒之运", minQuality: "rare", valueMultiplier: 1.24 },
  { id: "chosen", family: "fate", name: "天选", minQuality: "epic", valueMultiplier: 1.56 },
  { id: "divine_wager", family: "fate", name: "神灵博弈", minQuality: "legendary", valueMultiplier: 2.2 },
  { id: "impatient", family: "time", name: "急性子", minQuality: "fine", valueMultiplier: 1.05 },
  { id: "time_crystal", family: "time", name: "时光凝滞", minQuality: "rare", valueMultiplier: 1.2 },
  { id: "ageless", family: "time", name: "不老", minQuality: "epic", valueMultiplier: 1.45 },
  { id: "eternal", family: "time", name: "永恒", minQuality: "legendary", valueMultiplier: 2 },
  { id: "dreamed", family: "mystic", name: "梦见", minQuality: "fine", valueMultiplier: 1.07 },
  { id: "spirit_tuned", family: "mystic", name: "通灵", minQuality: "rare", valueMultiplier: 1.25 },
  { id: "causal_loop", family: "mystic", name: "因果缠绕", minQuality: "epic", valueMultiplier: 1.6 },
  { id: "outside_rules", family: "mystic", name: "规则之外", minQuality: "legendary", valueMultiplier: 2.35 }
];

export function getAffix(affixId: string | undefined): AffixDefinition | undefined {
  return affixId ? AFFIXES.find((affix) => affix.id === affixId) : undefined;
}

export function affixesForQuality(quality: Quality): AffixDefinition[] {
  const order: Record<Quality, number> = { common: 0, fine: 1, rare: 2, epic: 3, legendary: 4 };
  return AFFIXES.filter((affix) => order[quality] >= order[affix.minQuality]);
}
