import type { AtlasItem } from "./types.js";

export const DEFAULT_ATLAS: AtlasItem[] = [
  {
    id: "river_sardine",
    type: "fish",
    name: "溪银鱼",
    description: "成群出没的小鱼，适合卖掉换第一批种子。",
    basePrice: 14,
    qualityEnabled: true,
    marketTags: ["river", "small"]
  },
  {
    id: "moon_carp",
    type: "fish",
    name: "月鲤",
    description: "雨夜更容易上钩，鳞片能提高莲类作物的收购价。",
    basePrice: 42,
    qualityEnabled: true,
    marketTags: ["river", "night", "rain"]
  },
  {
    id: "iron_catfish",
    type: "fish",
    name: "铁须鲶",
    description: "沉在深水的重鱼，常被用来换鱼竿零件。",
    basePrice: 64,
    qualityEnabled: true,
    marketTags: ["deep", "storm"]
  },
  {
    id: "glass_eel",
    type: "fish",
    name: "玻璃鳗",
    description: "透明的稀有鱼，风天会沿着浅滩移动。",
    basePrice: 96,
    qualityEnabled: true,
    marketTags: ["rare", "wind"]
  },
  {
    id: "thunder_trout",
    type: "fish",
    name: "雷纹鳟",
    description: "风暴季的高价值鱼，出售时会推高当日鱼市波动。",
    basePrice: 138,
    qualityEnabled: true,
    marketTags: ["rare", "storm"]
  },
  {
    id: "turnip_seed",
    type: "seed",
    name: "白萝卜种子",
    description: "最稳定的入门种子，晴天成长更快。",
    basePrice: 9,
    qualityEnabled: true,
    marketTags: ["seed", "starter"],
    growSeconds: 900,
    cropId: "pixel_turnip"
  },
  {
    id: "lotus_seed",
    type: "seed",
    name: "月莲种子",
    description: "钓到月鲤后常见的副产物，雨天产量更高。",
    basePrice: 18,
    qualityEnabled: true,
    marketTags: ["seed", "rain"],
    growSeconds: 1800,
    cropId: "moon_lotus"
  },
  {
    id: "pepper_seed",
    type: "seed",
    name: "火椒种子",
    description: "适合做强力鱼饵，风暴天价格会抬升。",
    basePrice: 28,
    qualityEnabled: true,
    marketTags: ["seed", "spice"],
    growSeconds: 2700,
    cropId: "fire_pepper"
  },
  {
    id: "starfruit_seed",
    type: "seed",
    name: "星果种子",
    description: "月度赛季的稀有种子，成熟后资产榜估值很高。",
    basePrice: 55,
    qualityEnabled: true,
    marketTags: ["seed", "rare"],
    growSeconds: 3600,
    cropId: "starfruit"
  },
  {
    id: "pixel_turnip",
    type: "crop",
    name: "像素萝卜",
    description: "方正得像格子的萝卜，便宜但稳定。",
    basePrice: 20,
    qualityEnabled: true,
    marketTags: ["crop", "starter"],
    seedId: "turnip_seed"
  },
  {
    id: "moon_lotus",
    type: "crop",
    name: "月莲",
    description: "夜里会发出微光，雨季市场需求稳定。",
    basePrice: 52,
    qualityEnabled: true,
    marketTags: ["crop", "rain"],
    seedId: "lotus_seed"
  },
  {
    id: "fire_pepper",
    type: "crop",
    name: "火椒",
    description: "可以磨成辛辣鱼饵，风暴天特别抢手。",
    basePrice: 78,
    qualityEnabled: true,
    marketTags: ["crop", "spice"],
    seedId: "pepper_seed"
  },
  {
    id: "starfruit",
    type: "crop",
    name: "星果",
    description: "赛季限定高价作物，成熟后会吸引群友来偷。",
    basePrice: 150,
    qualityEnabled: true,
    marketTags: ["crop", "rare"],
    seedId: "starfruit_seed"
  },
  {
    id: "driftwood_bait",
    type: "bait",
    name: "漂木鱼饵",
    description: "从农作物和河岸杂物做成的鱼饵，小幅提高钓鱼品质。",
    basePrice: 12,
    qualityEnabled: false,
    marketTags: ["bait"]
  },
  {
    id: "copper_rod",
    type: "tool",
    name: "铜制鱼竿",
    description: "第一根可靠鱼竿，让长时钓鱼更容易出高品质产物。",
    basePrice: 120,
    qualityEnabled: false,
    marketTags: ["rod"]
  },
  {
    id: "rain_charm",
    type: "charm",
    name: "雨符",
    description: "服务端广播下发的临时道具，雨天种植收益更稳定。",
    basePrice: 80,
    qualityEnabled: false,
    marketTags: ["event"]
  }
];

export function getAtlasItem(itemId: string, atlas = DEFAULT_ATLAS): AtlasItem | undefined {
  return atlas.find((item) => item.id === itemId);
}

export function getCropForSeed(seedId: string, atlas = DEFAULT_ATLAS): AtlasItem | undefined {
  const seed = getAtlasItem(seedId, atlas);
  return seed?.cropId ? getAtlasItem(seed.cropId, atlas) : undefined;
}
