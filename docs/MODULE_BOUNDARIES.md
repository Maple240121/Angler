# 模块边界

## 内核模块

路径：`packages/shared`

职责：

- 默认图鉴、品质、天气、赛季、市场、钓鱼、种植公式。
- `GameFormulaKernel` 首位公式接口。
- Zod 请求 schema、canonical JSON、哈希、模拟验证。

约束：

- 不依赖 Web 或服务端实现。
- 不读取浏览器状态、DOM、网络或数据库。
- 公式改动必须更新测试和经济验证。

## 服务端模块

路径：`apps/server`

职责：

- 调用 `GameFormulaKernel` 结算权威结果。
- 校验版本、atlasHash、幂等、背包和资产。
- 提供 REST、WebSocket、日志、数据库和广播适配。

约束：

- 不实现画面展示逻辑。
- 不接受客户端上报的资产、掉落、成熟结果作为事实。

## 画面模块

路径：

- `apps/web/src/visual`
- `packages/visual-spec`

职责：

- 像素 UI、布局、动效、组件、视觉清单。
- 只消费集成层传入的 view model 和 action 回调。

约束：

- 不修改 `packages/shared`。
- 不调用公式生成权威结果。
- 不绕过 `apps/web/src/api.ts` 直接拼接经济请求。

## 集成模块

路径：

- `apps/web/src/App.tsx`
- `apps/web/src/api.ts`
- `apps/web/src/storage.ts`

职责：

- Web 状态管理、IndexedDB 缓存、服务端 API/WebSocket 接入。
- 把服务端快照转换为画面模块可消费的数据。

约束：

- 不在浏览器端重算权威经济结果。
- 离线操作只允许进入待重试队列，不能本地产生可排行资产。
