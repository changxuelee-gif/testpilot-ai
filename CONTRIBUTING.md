# 贡献指南

感谢你关注 TestPilot AI。无论是报告问题、提出功能建议、完善文档还是提交代码，都欢迎参与。

## 开始之前

- 先搜索 [Issues](https://github.com/changxuelee-gif/testpilot-ai/issues)，确认是否已有相同问题或建议。
- 较大的功能、架构调整或破坏性变更，请先创建 Issue 说明背景、方案与影响，再开始实现。
- 提交代码即表示你同意该贡献按项目的 [Apache-2.0](LICENSE) 许可证发布。

## 本地开发

环境要求：Node.js ≥ 18.18、MySQL 8.0+（utf8mb4）；Redis 7 可选，但建议安装。

```bash
npm install
cp .env.example .env
# 修改 .env 中的 DATABASE_URL、AUTH_SECRET；本地 APP_URL 可设为 http://localhost:3000
npx prisma migrate deploy
npx prisma db seed          # 仅限开发/测试数据库
npm run dev
```

如需验证队列与后台任务，另开终端运行 `npm run worker`。完整配置、演示账号和部署方式见 [README.md](README.md)。

> 请勿在生产数据库执行 `npm run db:reset` 或种子脚本。种子脚本默认禁止在 `NODE_ENV=production` 下运行。

## 开发约定

- 使用 TypeScript 严格模式，避免引入隐式 `any`；公共数据结构尽量复用现有 Zod schema 与 Prisma 类型。
- 服务端必须完成认证、团队/项目归属和角色权限校验；不要仅依赖前端隐藏按钮。
- 写操作保持现有同源校验、限流、审计与错误响应约定。
- 多租户查询必须根据当前会话推导团队范围，不接受由客户端直接指定越权的 `teamId`。
- 密钥、Token、连接串和真实用户数据不得写入代码、测试快照、日志或 Issue。
- 保持改动聚焦，不做与当前任务无关的大规模格式化或重构。
- 代码注释只用于解释不直观的逻辑；界面文案与注释优先使用中文。

## 测试与检查

提交前请按改动范围运行：

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```

涉及关键页面或交互时，建议运行：

```bash
npx playwright install chrome  # 如本机尚无 Chrome/Chromium
npm run test:e2e
```

修复缺陷时，请尽量补充能复现问题的测试；新增 API、权限、配额或计费逻辑时，应覆盖成功路径与越权/失败路径。

## 提交与 Pull Request

1. 从 `main` 创建分支，例如 `fix/task-status`、`feat/api-executor` 或 `docs/deployment`。
2. 提交信息建议采用 Conventional Commits：`feat:`、`fix:`、`docs:`、`test:`、`refactor:`、`chore:`。
3. 保持提交历史清晰；无需为了合并而特意压缩所有小提交。
4. PR 中说明：
   - 解决的问题或关联 Issue；
   - 主要改动与实现方式；
   - 已运行的检查及结果；
   - 数据库迁移、环境变量、兼容性或部署影响；
   - 界面改动的截图或录屏（如适用）。
5. 确保 CI 通过，并回应评审意见。

## 报告缺陷

请使用 Issue 模板提供复现步骤、期望结果、实际结果、版本/提交、部署方式与相关日志。报告前请移除密码、Token、Cookie、个人信息和业务数据。

安全漏洞请不要公开提交 Issue，详见 [SECURITY.md](SECURITY.md)。

## 行为准则

参与本项目即表示同意遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
