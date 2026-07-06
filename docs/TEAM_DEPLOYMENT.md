# 团队部署引导

## 角色分工

- 内核组：维护 `packages/shared`，负责图鉴、公式接口、哈希、Zod schema、经济模拟器。
- 服务端组：维护 `apps/server`，负责 Fastify API、WebSocket 同步、权威校验、日志、数据库和广播适配。
- 画面组：维护 `apps/web/src/visual` 和 `packages/visual-spec`，负责像素界面、布局、动效、可访问性和清单验收。
- 集成组：维护 `apps/web/src/App.tsx`、`apps/web/src/api.ts`、`apps/web/src/storage.ts`，负责把服务端状态接入画面模块。

画面组不得修改 `packages/shared` 内核代码；需要新增展示字段时，先提交接口需求，由内核组或集成组提供 view model。

## 本地启动

```bash
npm install
npm run dev
```

- Web: `http://localhost:5173`
- API: `http://localhost:8787`

可选依赖：

```bash
docker compose up -d
cp .env.example .env
npm run db:generate -w @synergy/server
```

当前 MVP 默认用内存权威状态，本地试玩不要求 Postgres/Redis。公网部署前必须启用 `DATABASE_URL` 和 `REDIS_URL`。

## 验收命令

每个 PR 合并前至少运行：

```bash
npm run test
npm run build
npm run verify
npm audit --omit=dev
```

画面 PR 还需人工检查 `docs/VISUAL_REQUIREMENTS.md`，确认每项状态为完成或明确标注不适用。

## 部署建议

1. `apps/server` 部署为长期运行服务，开放 `PORT`，设置 `WEB_ORIGIN`、`DATABASE_URL`、`REDIS_URL`、`SERVER_REGION`。
2. `apps/web` 通过 `npm run build -w @synergy/web` 生成静态资源，将 `dist` 部署到 CDN 或静态站点服务。
3. 生产环境前端设置 `VITE_API_URL=https://api.example.com`。
4. 部署后检查：
   - `GET /health` 返回 `ok: true`。
   - `GET /version/manifest` 的 `atlasHash` 与 Web 请求中的 `atlasHash` 一致。
   - WebSocket `/sync` 能收到 `bootstrap` 和 `tick`。
   - 经济操作会返回 `resultHash`，玩家快照会返回 `saveHash`。

## 回滚

- 服务端回滚：回滚镜像或进程版本，保留数据库；若 schema 变更不可逆，必须先写迁移回滚脚本。
- Web 回滚：恢复上一版静态资源；服务端 `minSupportedVersion` 不得高于回滚版本。
- 图鉴回滚：只有内核组可以改 `DEFAULT_ATLAS`；变更必须记录 `atlasHash`，并在发布说明中写明是否兼容旧存档。
