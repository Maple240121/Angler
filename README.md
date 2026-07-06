# Synergy Web MVP

服务端权威的公网联机 Web 小游戏原型。首版循环是钓鱼产出鱼和带品质种子，种子进入种植，作物再影响市场资产和群友偷菜。

## Stack

- `apps/web`: React + Vite 浏览器 Web 端，像素面板 UI，IndexedDB 本地备份和待重试操作队列。
- `apps/server`: Fastify 权威服务，REST + WebSocket 轻同步，内存运行态默认可直接本地启动。
- `packages/shared`: 默认图鉴、概率公式、市场价格、Zod schema、canonical JSON + SHA-256 哈希、模拟验证器。
- `docker-compose.yml`: PostgreSQL + Redis 本地依赖；服务端已包含 Drizzle schema 和 Redis 接入点。

## Run

```bash
npm install
npm run dev
```

Web: `http://localhost:5173`

API: `http://localhost:8787`

可选持久化依赖：

```bash
docker compose up -d
cp .env.example .env
npm run db:generate -w @synergy/server
```

当前 MVP 默认使用内存权威状态，方便本地试玩；配置 `DATABASE_URL` 和 `REDIS_URL` 后可接入 Postgres/Redis 持久化与跨进程广播适配。

## Verification

```bash
npm run test
npm run build
npm run verify
```

验证覆盖：

- 钓鱼时长范围、钓鱼必带种子、品质与市场价格边界。
- 服务端 atlasHash 校验、saveHash/resultHash 响应、幂等重放。
- 经济模拟器检查鱼、种子和资产价值不会断流。

## Team Workflow

- 部署引导：[docs/TEAM_DEPLOYMENT.md](docs/TEAM_DEPLOYMENT.md)
- Git 规则：[docs/GIT_RULES.md](docs/GIT_RULES.md)
- 模块边界：[docs/MODULE_BOUNDARIES.md](docs/MODULE_BOUNDARIES.md)
- 画面清单：[docs/VISUAL_REQUIREMENTS.md](docs/VISUAL_REQUIREMENTS.md)

内核公式统一通过 `GameFormulaKernel` 暴露；画面制作只修改 `apps/web/src/visual` 和 `packages/visual-spec`，不得直接修改 `packages/shared`。

## Public API

- `GET /bootstrap`
- `GET /version/manifest`
- `POST /actions/fishing/start`
- `POST /actions/fishing/claim`
- `POST /plots/plant`
- `POST /plots/harvest`
- `POST /plots/steal`
- `POST /plots/unlock`
- `GET /market/prices`
- `POST /market/sell`
- `GET /leaderboard/assets`
- `GET /players/:playerId/farm`
- `GET /sync` WebSocket

所有经济变更请求都带 `clientActionId`、`version`、`atlasHash`；服务端返回 `serverRevision`、`atlasHash`、`resultHash`，涉及玩家快照时返回 `saveHash`。
