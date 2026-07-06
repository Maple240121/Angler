export type VisualRequirementStatus = "required" | "optional";

export interface VisualRequirement {
  id: string;
  title: string;
  status: VisualRequirementStatus;
  owner: "visual";
  acceptance: string;
}

export const VISUAL_REQUIREMENTS: readonly VisualRequirement[] = [
  { id: "VIS-001", title: "首屏直接进入可玩界面", status: "required", owner: "visual", acceptance: "打开 Web 后直接看到鱼塘、菜地和任务栏，不出现营销页。" },
  { id: "VIS-002", title: "极简像素风", status: "required", owner: "visual", acceptance: "使用硬边像素元素、网格和低负载动效。" },
  { id: "VIS-003", title: "三块稳定区域", status: "required", owner: "visual", acceptance: "主画面包含鱼塘、菜地、任务栏，布局不随内容跳动。" },
  { id: "VIS-004", title: "矩形菜地在任务栏上方", status: "required", owner: "visual", acceptance: "菜地以矩形网格呈现，并在底部任务栏上方。" },
  { id: "VIS-005", title: "16x16 像素人物和方向", status: "required", owner: "visual", acceptance: "角色为像素元素，并能根据钓鱼、收获或空闲显示方向。" },
  { id: "VIS-006", title: "响应式无遮挡", status: "required", owner: "visual", acceptance: "桌面和手机视口中文字、按钮、面板不重叠、不溢出。" },
  { id: "VIS-101", title: "任务栏状态", status: "required", owner: "visual", acceptance: "任务栏显示天气、赛季、作物、钓鱼、世界时钟和提示。" },
  { id: "VIS-102", title: "钓鱼进度", status: "required", owner: "visual", acceptance: "钓鱼显示任务状态、倒计时、进度条、开始和结算按钮。" },
  { id: "VIS-103", title: "种植状态", status: "required", owner: "visual", acceptance: "地块显示空地、成长、成熟、锁定、播种、收获和解锁。" },
  { id: "VIS-104", title: "群友偷菜入口", status: "required", owner: "visual", acceptance: "偷菜只能从群友角色卡触发，不显示对方私有资产明细。" },
  { id: "VIS-105", title: "动态 NPC 市场", status: "required", owner: "visual", acceptance: "市场显示收购价，出售控件只能选择背包已有物品。" },
  { id: "VIS-106", title: "产物介绍", status: "required", owner: "visual", acceptance: "背包每个产物显示名称、品质、数量和介绍。" },
  { id: "VIS-107", title: "同步状态", status: "required", owner: "visual", acceptance: "显示在线、同步中、离线、加载状态。" },
  { id: "VIS-108", title: "错误提示", status: "required", owner: "visual", acceptance: "操作失败必须显示明确提示。" },
  { id: "VIS-109", title: "五区一栏布局", status: "required", owner: "visual", acceptance: "顶栏、农场舞台、行动面板、交易区、群友横排、消息区和底栏结构完整。" },
  { id: "VIS-110", title: "双消息面板", status: "required", owner: "visual", acceptance: "个人消息和世界频道分开展示，个人消息可自动播报本地操作结果。" },
  { id: "VIS-201", title: "只展示快照", status: "required", owner: "visual", acceptance: "画面只消费服务端快照、缓存快照或集成层 view model。" },
  { id: "VIS-202", title: "不算权威经济", status: "required", owner: "visual", acceptance: "画面不计算掉落、产量、权威价格或排行榜资产。" },
  { id: "VIS-203", title: "不改内核", status: "required", owner: "visual", acceptance: "画面 PR 不修改 packages/shared。" },
  { id: "VIS-204", title: "字段先入接口", status: "required", owner: "visual", acceptance: "新增展示字段先通过接口或 view model 提供。" },
  { id: "VIS-301", title: "原生按钮", status: "required", owner: "visual", acceptance: "所有动作使用原生 button。" },
  { id: "VIS-302", title: "原生表单", status: "required", owner: "visual", acceptance: "选择、输入和开关使用 select、input、checkbox。" },
  { id: "VIS-303", title: "焦点和名称", status: "required", owner: "visual", acceptance: "所有控件有可见焦点和可访问名称。" },
  { id: "VIS-304", title: "进度条语义", status: "required", owner: "visual", acceptance: "进度条暴露 progressbar 语义和值。" },
  { id: "VIS-305", title: "状态播报", status: "required", owner: "visual", acceptance: "同步和提示使用 aria-live 或等效状态区域。" },
  { id: "VIS-306", title: "减少动效", status: "required", owner: "visual", acceptance: "CSS 尊重 prefers-reduced-motion。" },
  { id: "VIS-307", title: "快捷键不截断表单", status: "required", owner: "visual", acceptance: "快捷键不影响表单和按钮的键盘操作。" }
];

export function getVisualRequirement(id: string): VisualRequirement | undefined {
  return VISUAL_REQUIREMENTS.find((requirement) => requirement.id === id);
}
