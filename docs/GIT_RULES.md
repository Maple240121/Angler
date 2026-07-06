# Git 规则

## 分支模型

- `main`：可部署主干，任何时候都应通过 `npm run test`、`npm run build`、`npm run verify`。
- `feature/<scope>-<short-name>`：功能分支，例如 `feature/visual-farm-grid`。
- `fix/<scope>-<short-name>`：缺陷修复分支，例如 `fix/server-idempotency`。
- `docs/<short-name>`：文档和流程改动。

## 提交规范

使用简短英文类型 + 影响范围：

```text
feat(shared): add formula kernel interface
fix(server): reject stale atlas hash
docs(team): add deployment guide
style(visual): adjust farm panel spacing
test(shared): cover market price bounds
```

允许类型：`feat`、`fix`、`docs`、`style`、`refactor`、`test`、`build`、`chore`。

## PR 规则

- 每个 PR 只做一个目标，不混合画面、内核和部署改动。
- 内核 PR 必须说明公式变更、兼容性、概率或资产影响，并更新测试。
- 画面 PR 必须引用 `docs/VISUAL_REQUIREMENTS.md` 中受影响的清单编号。
- 服务端 PR 必须说明新增或修改的 API、校验规则、日志模块和失败行为。
- 合并前必须至少一名对应 CODEOWNER 审核。

## 禁止事项

- 画面组不得直接修改 `packages/shared` 的公式、图鉴、哈希和 schema。
- 不允许在客户端计算权威资产、掉落、收获、偷菜或排行榜结果。
- 不允许提交 `.env`、数据库 dump、生产密钥或个人本地路径。
- 不允许绕过 `clientActionId`、`atlasHash`、`serverRevision`、`saveHash/resultHash`。

## 推荐合并方式

- 小 PR 使用 Squash merge，提交信息采用规范格式。
- 多提交调试过程在合并前压缩。
- 重大 schema 或公式变更保留清晰独立提交，便于回滚和审计。
