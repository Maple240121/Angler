import type { AtlasItem, WeatherKind } from "./types.js";

type Bias = Partial<Record<WeatherKind, number>>;

interface FishData {
  id: string;
  name: string;
  description: string;
  basePrice: number;
  tags: string[];
  minRodLevel: number;
  weatherBias?: Bias;
  seasonBias?: Record<string, number>;
}

interface CropData {
  id: string;
  seedId: string;
  seedName: string;
  cropName: string;
  description: string;
  basePrice: number;
  growSeconds: number;
  tags: string[];
  unlockLevel?: number;
  weatherBias?: Bias;
  seasonBias?: Record<string, number>;
}

const FISH_DATA: FishData[] = [
  { id: "river_sardine", name: "溪银鱼", description: "成群出没的小鱼，适合卖掉换第一批种子。", basePrice: 14, tags: ["river", "small"], minRodLevel: 0, weatherBias: { sunny: 1.1 } },
  { id: "moon_carp", name: "月鲤", description: "雨夜更容易上钩，鳞片能提高莲类作物的收购价。", basePrice: 42, tags: ["river", "night", "rain"], minRodLevel: 0, weatherBias: { rain: 1.35 }, seasonBias: { rain_lotus: 1.35 } },
  { id: "iron_catfish", name: "铁须鲶", description: "沉在深水的重鱼，常被用来换鱼竿零件。", basePrice: 64, tags: ["deep", "storm"], minRodLevel: 0, weatherBias: { frost: 1.25, storm: 1.1 } },
  { id: "glass_eel", name: "玻璃鳗", description: "透明的稀有鱼，风天会沿着浅滩移动。", basePrice: 96, tags: ["rare", "wind"], minRodLevel: 1, weatherBias: { wind: 1.45 } },
  { id: "thunder_trout", name: "雷纹鳟", description: "风暴季的高价值鱼，出售时会推高当日鱼市波动。", basePrice: 138, tags: ["rare", "storm"], minRodLevel: 1, weatherBias: { storm: 1.75 } },
  { id: "rain_swallow_carp", name: "雨燕鲤", description: "雨莲季限定鱼，游速像贴水飞燕。", basePrice: 86, tags: ["rain", "seasonal"], minRodLevel: 1, weatherBias: { rain: 1.5 }, seasonBias: { rain_lotus: 1.8 } },
  { id: "ice_scale_salmon", name: "冰鳞鲑", description: "霜线试炼里浮出冰面的冷水鱼。", basePrice: 160, tags: ["frost", "seasonal"], minRodLevel: 2, weatherBias: { frost: 1.8 }, seasonBias: { frost_trial: 1.9 } },
  { id: "ember_perch", name: "余烬鲈", description: "鳍边发烫的小型掠食鱼。", basePrice: 74, tags: ["fire", "spice"], minRodLevel: 1, weatherBias: { sunny: 1.25 }, seasonBias: { fire_pepper_tide: 1.4 } },
  { id: "willow_minnow", name: "柳叶鲦", description: "贴着河柳游动，适合新手练竿。", basePrice: 18, tags: ["river", "starter"], minRodLevel: 0, weatherBias: { wind: 1.15 } },
  { id: "jade_loach", name: "青玉泥鳅", description: "身上带着细碎玉色斑点。", basePrice: 28, tags: ["mud", "common"], minRodLevel: 0, weatherBias: { rain: 1.1 } },
  { id: "silver_shrimp", name: "银针虾", description: "不是鱼却常被钓手算入鱼获。", basePrice: 20, tags: ["small", "river"], minRodLevel: 0, weatherBias: { neutral: 1.1 } },
  { id: "reed_pike", name: "芦苇梭鱼", description: "伏在芦苇阴影里突袭浮漂。", basePrice: 58, tags: ["reed", "predator"], minRodLevel: 1, weatherBias: { wind: 1.2 } },
  { id: "mist_goby", name: "雾吻虾虎", description: "晨雾越厚越容易露头。", basePrice: 36, tags: ["mist", "river"], minRodLevel: 0, weatherBias: { neutral: 1.15, rain: 1.1 } },
  { id: "copper_koi", name: "铜背锦鲤", description: "背鳞像旧铜币，传说能招财。", basePrice: 120, tags: ["lucky", "rare"], minRodLevel: 2, seasonBias: { harvest_plenty: 1.25 } },
  { id: "night_bass", name: "夜行鲈", description: "夜钓时会追着月影游动。", basePrice: 92, tags: ["night", "deep"], minRodLevel: 1, seasonBias: { star_night_festival: 1.35 } },
  { id: "sunscale_bream", name: "日鳞鲷", description: "晴天鳞片会反出刺眼金光。", basePrice: 68, tags: ["sunny", "market"], minRodLevel: 1, weatherBias: { sunny: 1.4 } },
  { id: "frost_herring", name: "霜尾鲱", description: "尾巴凝着霜粒，冬季身价稳定。", basePrice: 82, tags: ["frost"], minRodLevel: 1, weatherBias: { frost: 1.4 }, seasonBias: { frost_trial: 1.3 } },
  { id: "storm_mackerel", name: "暴雨鲭", description: "只在雨幕和乱流里成群。", basePrice: 112, tags: ["storm", "rain"], minRodLevel: 2, weatherBias: { storm: 1.55, rain: 1.25 } },
  { id: "lotus_fin", name: "莲鳍鱼", description: "鱼鳍像刚展开的莲瓣。", basePrice: 54, tags: ["lotus", "rain"], minRodLevel: 0, weatherBias: { rain: 1.25 }, seasonBias: { rain_lotus: 1.4 } },
  { id: "mud_snapper", name: "泥冠鲷", description: "雨后会钻出泥滩觅食。", basePrice: 48, tags: ["mud"], minRodLevel: 0, weatherBias: { rain: 1.15 } },
  { id: "pearl_eel", name: "珠腹鳗", description: "腹部有一串珍珠状光斑。", basePrice: 180, tags: ["epic", "night"], minRodLevel: 3, seasonBias: { star_night_festival: 1.25 } },
  { id: "redfin_dace", name: "赤鳍雅罗", description: "火椒潮里最受餐馆欢迎的鱼。", basePrice: 62, tags: ["fire", "market"], minRodLevel: 1, seasonBias: { fire_pepper_tide: 1.45 } },
  { id: "cave_sturgeon", name: "岩洞鲟", description: "沉重古老，只有好竿能拖上岸。", basePrice: 260, tags: ["deep", "epic"], minRodLevel: 3, weatherBias: { neutral: 1.1 } },
  { id: "cloud_ray", name: "云影鳐", description: "阴影像云，游过时水面会变亮。", basePrice: 210, tags: ["sky", "rare"], minRodLevel: 3, weatherBias: { wind: 1.25 } },
  { id: "mirror_carp", name: "镜面鲤", description: "能映出钓手下一杆的运气。", basePrice: 188, tags: ["mystic"], minRodLevel: 2, seasonBias: { star_night_festival: 1.25 } },
  { id: "ghost_tuna", name: "幽游金枪", description: "鱼影总比鱼身慢半拍。", basePrice: 320, tags: ["legend", "night"], minRodLevel: 4, seasonBias: { frost_trial: 1.2 } },
  { id: "basalt_grouper", name: "玄武石斑", description: "鳞片坚硬得像黑色火山岩。", basePrice: 240, tags: ["deep", "stone"], minRodLevel: 3, weatherBias: { storm: 1.2 } },
  { id: "snow_cod", name: "雪绒鳕", description: "霜天会从冷水边缘浮起。", basePrice: 118, tags: ["frost"], minRodLevel: 2, weatherBias: { frost: 1.55 } },
  { id: "dragon_whisker", name: "龙须鱼", description: "须丝会缠住星光，价值极高。", basePrice: 520, tags: ["legend", "mystic"], minRodLevel: 4, seasonBias: { star_night_festival: 1.35 } },
  { id: "starwhale_fry", name: "星鲸幼体", description: "像星点一样小，却被收藏家追捧。", basePrice: 820, tags: ["legend", "seasonal"], minRodLevel: 5, seasonBias: { star_night_festival: 1.6 } }
];

const CROP_DATA: CropData[] = [
  { id: "pixel_turnip", seedId: "turnip_seed", seedName: "白萝卜种子", cropName: "像素萝卜", description: "方正得像格子的萝卜，便宜但稳定。", basePrice: 20, growSeconds: 600, tags: ["crop", "starter"], weatherBias: { sunny: 1.1 } },
  { id: "moon_lotus", seedId: "lotus_seed", seedName: "月莲种子", cropName: "月莲", description: "夜里会发出微光，雨季市场需求稳定。", basePrice: 52, growSeconds: 1200, tags: ["crop", "rain"], weatherBias: { rain: 1.25 }, seasonBias: { rain_lotus: 1.35 } },
  { id: "fire_pepper", seedId: "pepper_seed", seedName: "火椒种子", cropName: "火椒", description: "可以磨成辛辣鱼饵，风暴天特别抢手。", basePrice: 78, growSeconds: 1800, tags: ["crop", "spice"], weatherBias: { storm: 1.25 }, seasonBias: { fire_pepper_tide: 1.45 } },
  { id: "starfruit", seedId: "starfruit_seed", seedName: "星果种子", cropName: "星果", description: "赛季限定高价作物，成熟后会吸引群友来偷。", basePrice: 150, growSeconds: 2400, tags: ["crop", "rare"], unlockLevel: 3, seasonBias: { star_night_festival: 1.5 } },
  { id: "spring_radish", seedId: "spring_radish_seed", seedName: "春樱萝卜种子", cropName: "春樱萝卜", description: "春芽季会开出粉色小花的萝卜。", basePrice: 46, growSeconds: 900, tags: ["crop", "spring"], seasonBias: { spring_sprout: 1.6 } },
  { id: "rainbean", seedId: "rainbean_seed", seedName: "雨豆种子", cropName: "雨豆", description: "雨声越密，豆荚越饱满。", basePrice: 34, growSeconds: 840, tags: ["crop", "rain"], weatherBias: { rain: 1.3 } },
  { id: "ember_wheat", seedId: "ember_wheat_seed", seedName: "余烬麦种", cropName: "余烬麦", description: "麦穗尖带着温热红光。", basePrice: 58, growSeconds: 1320, tags: ["crop", "fire"], seasonBias: { fire_pepper_tide: 1.25 } },
  { id: "jade_cucumber", seedId: "jade_cucumber_seed", seedName: "青玉瓜种", cropName: "青玉瓜", description: "清脆通透，适合稳定出货。", basePrice: 38, growSeconds: 960, tags: ["crop", "starter"] },
  { id: "dusk_tomato", seedId: "dusk_tomato_seed", seedName: "暮色番茄种", cropName: "暮色番茄", description: "傍晚颜色最深，市场喜欢它的酸甜。", basePrice: 64, growSeconds: 1440, tags: ["crop", "market"] },
  { id: "cloud_cotton", seedId: "cloud_cotton_seed", seedName: "云棉种子", cropName: "云棉", description: "会随着风轻轻浮动的棉朵。", basePrice: 72, growSeconds: 1680, tags: ["crop", "wind"], weatherBias: { wind: 1.35 } },
  { id: "frost_melon", seedId: "frost_melon_seed", seedName: "霜纹瓜种", cropName: "霜纹瓜", description: "外皮结霜，切开却是甜的。", basePrice: 88, growSeconds: 2100, tags: ["crop", "frost"], weatherBias: { frost: 1.3 }, seasonBias: { frost_trial: 1.25 } },
  { id: "storm_garlic", seedId: "storm_garlic_seed", seedName: "雷蒜种子", cropName: "雷蒜", description: "风暴天会发出噼啪声。", basePrice: 96, growSeconds: 2100, tags: ["crop", "storm"], weatherBias: { storm: 1.5 } },
  { id: "pearl_rice", seedId: "pearl_rice_seed", seedName: "珠米种子", cropName: "珠米", description: "米粒圆润，雨季产量最稳。", basePrice: 44, growSeconds: 1080, tags: ["crop", "rain"], weatherBias: { rain: 1.2 } },
  { id: "mirror_pumpkin", seedId: "mirror_pumpkin_seed", seedName: "镜南瓜种", cropName: "镜南瓜", description: "瓜面能映出世界频道的热闹。", basePrice: 130, growSeconds: 3000, tags: ["crop", "mystic"], unlockLevel: 4 },
  { id: "glass_onion", seedId: "glass_onion_seed", seedName: "玻璃洋葱种", cropName: "玻璃洋葱", description: "透明薄皮，切开不会流泪。", basePrice: 50, growSeconds: 1260, tags: ["crop", "wind"], weatherBias: { wind: 1.2 } },
  { id: "reed_cabbage", seedId: "reed_cabbage_seed", seedName: "芦叶甘蓝种", cropName: "芦叶甘蓝", description: "叶片窄长，抗风。", basePrice: 32, growSeconds: 720, tags: ["crop", "starter"] },
  { id: "silver_mushroom", seedId: "silver_mushroom_seed", seedName: "银伞菇孢子", cropName: "银伞菇", description: "湿润夜晚会铺开银色菌伞。", basePrice: 84, growSeconds: 1980, tags: ["crop", "night"], weatherBias: { rain: 1.25 } },
  { id: "basalt_potato", seedId: "basalt_potato_seed", seedName: "玄岩薯种", cropName: "玄岩薯", description: "外壳硬，煮熟后很香。", basePrice: 70, growSeconds: 1800, tags: ["crop", "stone"] },
  { id: "honey_carrot", seedId: "honey_carrot_seed", seedName: "蜜胡萝卜种", cropName: "蜜胡萝卜", description: "丰饶季最受欢迎的甜根菜。", basePrice: 54, growSeconds: 1200, tags: ["crop", "sweet"], seasonBias: { harvest_plenty: 1.25 } },
  { id: "moon_tea", seedId: "moon_tea_seed", seedName: "月茶苗", cropName: "月茶", description: "叶片入水后像月影散开。", basePrice: 112, growSeconds: 2700, tags: ["crop", "night"], seasonBias: { star_night_festival: 1.25 } },
  { id: "sun_corn", seedId: "sun_corn_seed", seedName: "日穗玉米种", cropName: "日穗玉米", description: "晴天甜度会增加。", basePrice: 60, growSeconds: 1500, tags: ["crop", "sunny"], weatherBias: { sunny: 1.35 } },
  { id: "spirit_bean", seedId: "spirit_bean_seed", seedName: "灵豆种子", cropName: "灵豆", description: "成熟时会自己轻轻晃动。", basePrice: 124, growSeconds: 2880, tags: ["crop", "mystic"], unlockLevel: 5 },
  { id: "dragon_gourd", seedId: "dragon_gourd_seed", seedName: "龙葫种子", cropName: "龙葫", description: "藤蔓像龙须一样缠绕。", basePrice: 210, growSeconds: 7200, tags: ["crop", "legend"], unlockLevel: 8 },
  { id: "snow_pea", seedId: "snow_pea_seed", seedName: "雪豆种子", cropName: "雪豆", description: "霜天品质特别稳定。", basePrice: 66, growSeconds: 1680, tags: ["crop", "frost"], weatherBias: { frost: 1.35 } },
  { id: "lava_bean", seedId: "lava_bean_seed", seedName: "熔豆种子", cropName: "熔豆", description: "豆荚微烫，是火椒潮的替代香料。", basePrice: 98, growSeconds: 2400, tags: ["crop", "fire"], seasonBias: { fire_pepper_tide: 1.35 } },
  { id: "tide_kelp", seedId: "tide_kelp_seed", seedName: "潮汐海带苗", cropName: "潮汐海带", description: "雨季市场会把它当鲜货抢购。", basePrice: 76, growSeconds: 1800, tags: ["crop", "rain"], weatherBias: { rain: 1.3 } },
  { id: "aurora_berry", seedId: "aurora_berry_seed", seedName: "极光莓种", cropName: "极光莓", description: "夜晚会闪出淡色光带。", basePrice: 186, growSeconds: 5400, tags: ["crop", "rare"], unlockLevel: 7, seasonBias: { frost_trial: 1.2, star_night_festival: 1.2 } },
  { id: "time_barley", seedId: "time_barley_seed", seedName: "时麦种子", cropName: "时麦", description: "不同地块成熟时间会微妙错位。", basePrice: 118, growSeconds: 3300, tags: ["crop", "time"], unlockLevel: 4 },
  { id: "mist_herb", seedId: "mist_herb_seed", seedName: "雾草种子", cropName: "雾草", description: "适合合成护符的基础药草。", basePrice: 40, growSeconds: 1020, tags: ["crop", "herb"], weatherBias: { neutral: 1.15, rain: 1.1 } },
  { id: "thunder_yam", seedId: "thunder_yam_seed", seedName: "雷薯种子", cropName: "雷薯", description: "风暴天会在土里轻微震动。", basePrice: 104, growSeconds: 2520, tags: ["crop", "storm"], weatherBias: { storm: 1.45 } }
];

const ITEM_DATA: AtlasItem[] = [
  { id: "driftwood_bait", type: "bait", name: "漂木鱼饵", description: "从河岸杂物做成的鱼饵，小幅提高钓鱼品质。", basePrice: 12, qualityEnabled: false, marketTags: ["bait"], effects: { baitQualityBonus: 3 } },
  { id: "spicy_bait", type: "bait", name: "辛辣鱼饵", description: "用火椒磨成的鱼饵，提高稀有鱼权重。", basePrice: 60, qualityEnabled: false, marketTags: ["bait", "spice"], effects: { baitQualityBonus: 8, rareWeightMultiplier: 1.2 } },
  { id: "moon_bait", type: "bait", name: "月华鱼饵", description: "赛季奖励鱼饵，夜钓传闻很多。", basePrice: 150, qualityEnabled: false, marketTags: ["bait", "night"], effects: { baitQualityBonus: 15, rareWeightMultiplier: 1.35 } },
  { id: "copper_rod", type: "tool", name: "铜制鱼竿", description: "第一根可靠鱼竿，解锁更多常见鱼。", basePrice: 500, qualityEnabled: false, marketTags: ["rod"], unlockLevel: 3, effects: { rodLevel: 1, qualityBonus: 5 } },
  { id: "iron_rod", type: "tool", name: "铁制鱼竿", description: "更沉稳的鱼竿，适合深水鱼。", basePrice: 2000, qualityEnabled: false, marketTags: ["rod"], unlockLevel: 6, effects: { rodLevel: 2, qualityBonus: 10 } },
  { id: "silver_rod", type: "tool", name: "银制鱼竿", description: "能进入完整物种池的进阶鱼竿。", basePrice: 5200, qualityEnabled: false, marketTags: ["rod"], unlockLevel: 10, effects: { rodLevel: 3, qualityBonus: 15 } },
  { id: "gold_rod", type: "tool", name: "金制鱼竿", description: "对史诗和传说品质有明显偏移。", basePrice: 12000, qualityEnabled: false, marketTags: ["rod"], unlockLevel: 15, effects: { rodLevel: 4, qualityBonus: 22 } },
  { id: "taixuan_rod", type: "tool", name: "太玄竿", description: "终极鱼竿，传说只认耐心和运气。", basePrice: 30000, qualityEnabled: false, marketTags: ["rod"], unlockLevel: 20, effects: { rodLevel: 5, qualityBonus: 30, rareWeightMultiplier: 2 } },
  { id: "rain_charm", type: "charm", name: "雨符", description: "一次性缩短下一次种植生长时间。", basePrice: 80, qualityEnabled: false, marketTags: ["event"], effects: { growTimeMultiplier: 0.8 } },
  { id: "harvest_charm", type: "charm", name: "丰收符", description: "下一次收获数量翻倍。", basePrice: 180, qualityEnabled: false, marketTags: ["event"], effects: { harvestMultiplier: 2 } },
  { id: "field_guard_charm", type: "charm", name: "护田符", description: "24 小时内免疫偷菜。", basePrice: 220, qualityEnabled: false, marketTags: ["event"], effects: { protectHours: 24 } },
  { id: "luck_charm", type: "charm", name: "幸运符", description: "下一次钓鱼品质分 +20。", basePrice: 360, qualityEnabled: false, marketTags: ["event"], effects: { baitQualityBonus: 20 } }
];

const FISH_ITEMS: AtlasItem[] = FISH_DATA.map((fish) => ({
  id: fish.id,
  type: "fish",
  name: fish.name,
  description: fish.description,
  basePrice: fish.basePrice,
  qualityEnabled: true,
  marketTags: fish.tags,
  minRodLevel: fish.minRodLevel,
  weatherBias: fish.weatherBias,
  seasonBias: fish.seasonBias
}));

const CROP_ITEMS: AtlasItem[] = CROP_DATA.flatMap((crop) => [
  {
    id: crop.seedId,
    type: "seed" as const,
    name: crop.seedName,
    description: `${crop.cropName}的种子。${crop.description}`,
    basePrice: Math.max(3, Math.round(crop.basePrice * 0.45)),
    qualityEnabled: true,
    marketTags: ["seed", ...crop.tags.filter((tag) => tag !== "crop")],
    growSeconds: crop.growSeconds,
    cropId: crop.id,
    unlockLevel: crop.unlockLevel,
    weatherBias: crop.weatherBias,
    seasonBias: crop.seasonBias
  },
  {
    id: crop.id,
    type: "crop" as const,
    name: crop.cropName,
    description: crop.description,
    basePrice: crop.basePrice,
    qualityEnabled: true,
    marketTags: crop.tags,
    seedId: crop.seedId,
    unlockLevel: crop.unlockLevel,
    weatherBias: crop.weatherBias,
    seasonBias: crop.seasonBias
  }
]);

export const DEFAULT_ATLAS: AtlasItem[] = [...FISH_ITEMS, ...CROP_ITEMS, ...ITEM_DATA];

export function getAtlasItem(itemId: string, atlas = DEFAULT_ATLAS): AtlasItem | undefined {
  return atlas.find((item) => item.id === itemId);
}

export function getCropForSeed(seedId: string, atlas = DEFAULT_ATLAS): AtlasItem | undefined {
  const seed = getAtlasItem(seedId, atlas);
  return seed?.cropId ? getAtlasItem(seed.cropId, atlas) : undefined;
}

export function validateAtlas(atlas = DEFAULT_ATLAS): string[] {
  const issues: string[] = [];
  const ids = new Set<string>();
  for (const item of atlas) {
    if (ids.has(item.id)) issues.push(`duplicate item id: ${item.id}`);
    ids.add(item.id);
    if (item.basePrice <= 0) issues.push(`${item.id} has non-positive basePrice`);
    if (item.type === "seed" && (!item.cropId || !getAtlasItem(item.cropId, atlas))) {
      issues.push(`${item.id} seed crop link is missing`);
    }
    if (item.type === "crop" && (!item.seedId || !getAtlasItem(item.seedId, atlas))) {
      issues.push(`${item.id} crop seed link is missing`);
    }
    if (item.type === "fish" && typeof item.minRodLevel !== "number") {
      issues.push(`${item.id} fish minRodLevel is missing`);
    }
  }
  const fishCount = atlas.filter((item) => item.type === "fish").length;
  const cropCount = atlas.filter((item) => item.type === "crop").length;
  const seedCount = atlas.filter((item) => item.type === "seed").length;
  if (fishCount < 30) issues.push(`expected at least 30 fish, got ${fishCount}`);
  if (cropCount < 30) issues.push(`expected at least 30 crops, got ${cropCount}`);
  if (seedCount < 30) issues.push(`expected at least 30 seeds, got ${seedCount}`);
  return issues;
}
