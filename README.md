# TestPilot AI 多端 AI 质量测试平台

[English](README.en.md) | 简体中文 | [Gitee 镜像](https://gitee.com/yrCode/testpilot-ai)

[![CI](https://github.com/changxuelee-gif/testpilot-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/changxuelee-gif/testpilot-ai/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/changxuelee-gif/testpilot-ai?style=social)](https://github.com/changxuelee-gif/testpilot-ai/stargazers)
[![Contributions welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![官网与在线体验](https://img.shields.io/badge/官网-test.tengxiangtech.com-2563eb)](https://test.tengxiangtech.com)

**AI 用例生成 · 多端测试执行 · 质量门禁 · 报告分享 · 缺陷闭环 · 多租户 RBAC**

[![TestPilot AI 官网首页](docs/screenshots/homepage.png)](https://test.tengxiangtech.com)

> TestPilot AI 是面向研发与测试团队的开源多端 AI 质量平台，统一生成用例、执行功能/性能/兼容性/接口/安全巡检，并将结果转化为可追踪的质量报告与缺陷。

当前版本：**v1.0.0 开源版**。在「AI 生成用例 → 人工审核 → 创建任务 → 执行与实时进度 → 质量报告 → 缺陷闭环 → CI/CD 集成」核心闭环之上，完整提供计费套餐与配额、订单发票、邮件服务、隐私合规、客服工单与 SLA、公开状态页、独立任务 Worker，以及可配置全部平台运营项的管理后台。

- 技术栈：Next.js 14 App Router + React 18 + TypeScript 严格模式 + Tailwind CSS + Prisma 6（MySQL）+ Redis / BullMQ + Nodemailer + Zod + Recharts + Lucide + Vitest + Playwright。
- 站点域名：`https://test.tengxiangtech.com`（已备案；ICP 备案号、公安备案号等请在管理后台「站点与备案信息」中填写真实内容）。
- 单体仓库：页面与 REST API 位于同一个 Next.js 应用，测试任务由 Redis + BullMQ 独立 Worker 消费；未配置 Redis 时自动回退进程内队列。

## 在线体验

- **官网与在线使用：** <https://test.tengxiangtech.com>
- **产品文档：** <https://test.tengxiangtech.com/docs>
- **服务状态：** <https://test.tengxiangtech.com/status>
- **Gitee 镜像：** <https://gitee.com/yrCode/testpilot-ai>

现网支持注册并创建独立团队。以下控制台截图来自本地演示数据库，仅包含虚构示例数据；官网截图截自实际运行站点。

## 界面预览

| 质量看板 | 测试用例管理 |
| :---: | :---: |
| ![AI 测试质量看板](docs/screenshots/dashboard.png) | ![测试用例管理](docs/screenshots/cases.png) |
| **质量报告与门禁** | **平台管理后台** |
| ![质量报告与质量门禁](docs/screenshots/report-detail.png) | ![平台管理后台](docs/screenshots/admin.png) |
| **AI 用例生成方案** | **套餐与定价** |
| ![AI 用例生成](docs/screenshots/ai-cases-feature.png) | ![套餐与定价](docs/screenshots/pricing.png) |

## 快速开始（本地开发）

前置：Node.js ≥ 18.18、MySQL 8.0+（utf8mb4）、Redis 7（可选但推荐）。

```bash
git clone https://github.com/changxuelee-gif/testpilot-ai.git
# 国内网络也可使用 Gitee 镜像：git clone https://gitee.com/yrCode/testpilot-ai.git
cd testpilot-ai
npm install
cp .env.example .env        # 填写 DATABASE_URL、REDIS_URL、AUTH_SECRET、APP_URL
npx prisma migrate deploy   # 初始化 MySQL 表结构
npx prisma db seed          # 仅演示/测试环境；生产改用 npm run admin:create
npm run dev                 # 终端 1：Web
npm run worker              # 终端 2：BullMQ 任务 Worker
```

首次使用也可运行 `npm run setup` 一步完成生成客户端、迁移与演示数据初始化（保留已有 `.env`）。访问 `http://localhost:3000`；E2E 默认独立使用 3100 端口。

> 重置本地演示数据库并重新填充种子数据：`npm run db:reset`（会重建 MySQL 库表与演示数据）。种子脚本带生产保护：`NODE_ENV=production` 时默认拒绝执行，除非显式设置 `ALLOW_PRODUCTION_SEED=true`。

生产构建与测试：

```bash
npm run build
npm start
npm test            # Vitest 单元测试与 API 路由权限/隔离测试
npm run test:e2e    # Playwright E2E（使用本机 Chrome，自动启动测试服务）
```

## 演示账号与平台管理员

以下账号由 `prisma/seed.ts` 创建，密码均为 `Demo12345!`，**仅适用于本地演示/测试数据库，不能用于未初始化这些种子数据的现网环境**。生产环境请使用管理命令创建管理员，并删除或停用演示账号：

| 账号 | 角色 / 团队 | 用途 |
| --- | --- | --- |
| `demo@aitest.local` | OWNER · 「云享质量团队」· 平台管理员 | 主演示账号，可访问控制台与 `/admin` 管理后台 |
| `admin@aitest.local` | ADMIN · 同一团队 · 平台管理员 | 团队成员管理演示 + 管理后台 |
| `tester@aitest.local` | TESTER · 同一团队 | 可编写用例、创建任务、提交缺陷，不能管理成员与集成 |
| `viewer@aitest.local` | VIEWER · 同一团队 | 只读成员，写操作返回 403 |
| `other@aitest.local` | OWNER · 「星河质量团队」 | 用于验证多租户隔离 |

生产环境创建平台管理员：

```bash
npm run admin:create -- --email admin@yourcompany.com --password "StrongPass123!" --name "平台管理员"
```

也可以将邮箱加入环境变量 `PLATFORM_ADMIN_EMAILS`（注册时自动授予平台管理员），或登录后在「管理后台 → 客户与团队」中把已有用户设为平台管理员。

## 环境变量

`.env.example` 提供完整示例；邮件 SMTP/Resend、AI 模型密钥、计费与备案信息等运营配置均存于数据库并由管理后台加密维护。

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | 是 | MySQL 8.0+ 连接串，如 `mysql://user:pass@host:3306/testpilot?connection_limit=10`；部署时由运维提供 |
| `REDIS_URL` | 推荐 | Redis 7 连接串；启用 BullMQ 队列与分布式限流，部署时由运维提供；留空回退单机内存 |
| `AUTH_SECRET` | 是 | 会话 JWT 签名密钥（≥32 字符），同时用于后台密钥 AES-256-GCM 加密派生；生成：`openssl rand -base64 48` |
| `APP_URL` | 是 | 站点公开地址，生产固定 `https://test.tengxiangtech.com`；用于邮件链接、Webhook、SEO 与同源校验 |
| `PLATFORM_ADMIN_EMAILS` | 否 | 平台管理员邮箱，逗号分隔 |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL` | 否 | OpenAI 兼容模型；亦可在后台配置，缺失或失败时回退规则生成器并标注来源 |
| `CHROME_PATH` | 否 | Web 执行器使用的 Chrome/Chromium 路径；未安装时回退 HTTP 探测并标注来源 |

所有服务端密钥只存在于服务端环境变量或加密存储中，接口不会返回明文；集成凭据与后台密钥字段均加密保存，后台只展示掩码与是否已配置。

## 商业交付能力

### 1. 管理后台（`/admin`，仅平台管理员可访问）

| 菜单 | 能力 |
| --- | --- |
| 平台总览 | 用户/团队/项目/工单/订单/发票/数据请求/事件统计、系统健康、商业化配置检查、最近订单/工单/审计 |
| 计费套餐 | 套餐增删改：编码、价格（月/年）、试用天数、排序、高亮、上下架、公开、特性清单、7 项配额（项目/成员/应用/用例/月任务/月 AI/日 API，-1 不限） |
| 客户与团队 | 用户启用/停用、设为平台管理员、标记邮箱已验证；团队改名、调整套餐 |
| 订单与发票 | 订单搜索/筛选、确认收款（流水号）、取消、退款；发票开具（发票链接/备注）与驳回 |
| 客服工单 | 工单筛选、状态/优先级/分类/处理人调整、SLA 逾期查看、对话回复与内部备注 |
| 内容合规 | 法务文档（条款/隐私/DPA/Cookie/退款）版本与发布管理、服务事件（状态页）、隐私数据请求处理（含注销匿名化） |
| 系统设置 | 8 类配置全部可视化维护：站点与备案、计费与支付、邮件服务（含测试发信）、统计代码、SLA、注册与登录、AI 模型、运维与安全 |
| 监控与日志 | 系统健康（MySQL/Redis/队列/邮件/AI）、邮件发送日志、管理员操作审计（含 IP 与元数据） |

### 2. 计费、套餐与配额

- 套餐/订阅/订单/发票模型：`Plan`、`Subscription`、`BillingOrder`、`Invoice`；默认种子包含 FREE / PRO / TEAM / ENTERPRISE 四档，可完全在后台调整。
- 用户端 `/billing`：查看当前套餐与 7 项配额用量、月/年周期切换、下单、提交对公转账流水号、申请发票、查看订单与发票记录。
- 后台确认收款后自动生成/续期订阅并发送 `order_paid` 邮件；发票开具后发送 `invoice_issued` 邮件。
- 配额在创建项目、应用、用例、导入、批量、任务、AI 生成、成员等接口强制校验，超限返回 `402 QUOTA_EXCEEDED`。
- 在线支付：当前以「对公转账 + 管理员确认收款」为可用主流程；支付宝/微信/Stripe 为预留通道（配置项可切换，需接入对应支付密钥后启用）。

### 3. 邮件服务

- 支持 SMTP、Resend 与日志模式（默认日志模式，开发环境验证/重置链接会在接口返回 `devResetUrl`/`devVerifyUrl`，生产不返回）。
- 邮件模板：邮箱验证、密码重置、团队邀请、任务完成、缺陷指派、工单创建/回复、订单支付、发票开具、数据请求进度、测试邮件。
- 所有发信均写入 `EmailLog`，发送失败不阻塞主流程；后台可筛选状态/模板/关键词，并可发送测试邮件验证通道。

### 4. 隐私合规

- 公开法务页面 `/legal/[slug]`（terms / privacy / dpa / cookies / refund），内容与版本由后台维护。
- Cookie 同意横幅：必要 Cookie 默认启用，分析类 Cookie（GA4 / 百度统计 / 自定义代码）仅在开启且用户同意后加载；用户可在 `/settings/privacy` 随时撤回。
- 个人数据导出 `/api/privacy/export`、数据更正/删除/账号注销申请 `/api/privacy/requests`；后台处理完成后自动发信通知，注销请求会停用账号并匿名化个人身份信息。
- 注册/登录记录同意版本与时间，用于合规留痕。

### 5. 客服工单与 SLA

- 用户端 `/support` 提交工单（分类、优先级、描述、附件元信息），`/support/[id]` 对话、关闭、评价。
- 按优先级计算首次响应与解决时限（后台可配），工单列表与管理员视图标记逾期；公开 `/sla` 展示服务等级与适用范围。
- 公开 `/status` 展示系统健康与服务事件；管理员在后台发布/更新事件状态。

### 6. 运维与部署

- 健康检查：`GET /api/health` 返回 MySQL 延迟、Redis 状态、队列模式与积压、邮件与 AI 配置状态。
- 安全头：全局 `X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`、`Content-Security-Policy: frame-ancestors 'self'`，关闭 `X-Powered-By`。
- 队列：`REDIS_URL` 配置后自动启用 BullMQ；`npm run worker` 启动独立 Worker，并发数可在后台「运维与安全」调整（重启 Worker 生效）；并支持维护模式提示。
- 部署文件：`Dockerfile`、`docker-compose.yml`、`deploy/nginx/test.tengxiangtech.com.conf`、`scripts/backup-mysql.sh`。

## 生产部署（test.tengxiangtech.com）

### 方式 A：Docker Compose

1. 在服务器准备项目目录与 `.env`，至少填写：

```bash
MYSQL_ROOT_PASSWORD=...         # 仅 compose 容器使用
MYSQL_DATABASE=testpilot
MYSQL_USER=testpilot
MYSQL_PASSWORD=...
REDIS_PASSWORD=...
AUTH_SECRET=...                 # openssl rand -base64 48
APP_URL=https://test.tengxiangtech.com
PLATFORM_ADMIN_EMAILS=admin@yourcompany.com
```

2. 启动服务：

```bash
docker compose up -d --build
docker compose logs -f app      # 启动时会自动执行 prisma migrate deploy
```

3. 初始化管理员（容器内）：

```bash
docker compose exec app npx tsx scripts/create-admin.ts --email admin@yourcompany.com --password "StrongPass123!" --name "平台管理员"
```

4. 宿主机 Nginx：复制 `deploy/nginx/test.tengxiangtech.com.conf` 到 `/etc/nginx/conf.d/`，用 certbot 签发证书后 `nginx -t && systemctl reload nginx`。域名解析 A 记录指向服务器公网 IP。

5. 备份：在宿主机配置 cron 每日执行（脚本解析 `DATABASE_URL` 或使用容器 mysqldump），默认保留 14 天：

```bash
5 3 * * * cd /opt/testpilot && DATABASE_URL="mysql://user:pass@127.0.0.1:3306/testpilot" BACKUP_DIR=/var/backups/testpilot bash scripts/backup-mysql.sh >> /var/log/testpilot-backup.log 2>&1
```

### 方式 B：宿主机直接运行

```bash
npm ci
npx prisma generate && npm run build
npx prisma migrate deploy
npm run admin:create -- --email admin@yourcompany.com --password "StrongPass123!" --name "平台管理员"
# 使用 pm2 / systemd 常驻：
npm start              # Web（3000 端口，由 Nginx 反代）
npm run worker         # BullMQ Worker（独立进程）
```

首次登录 `https://test.tengxiangtech.com/admin` 后，请依次检查并在后台补齐：站点与备案信息（真实 ICP/公安备案号、公司主体、客服邮箱电话）、计费与支付（对公账户、发票说明）、邮件服务（SMTP/Resend 并发送测试邮件）、SLA 时限、注册登录策略（生产建议关闭演示账号）、统计代码（GA4/百度统计或自定义代码）、AI 模型、法务文档。

## 架构与目录

```text
app/
  (auth)/                 登录、注册、找回密码、重置密码、邮箱验证
  (console)/              受保护控制台：看板、项目、应用、用例、任务、报告、缺陷、设备、集成、团队/审计、计费 /billing、支持 /support、隐私 /settings/privacy
  admin/                  平台管理后台（总览、套餐、客户、订单、工单、内容、设置、监控）
  share/report/[token]/   公开只读报告页
  pricing/ sla/ status/ legal/[slug]/ docs/ faq/ blog/   官网与公开合规/服务页面
  api/                    REST API：认证、业务、计费、客服、隐私、管理后台、健康检查
components/
  ui/                     Card、Button、Input、Dialog、Table、Badge、Skeleton、Toast 等基础组件
  domain/                 看板图表、用例工作台、任务向导、报告视图、缺陷视图、集成中心、营销/控制台/管理后台外壳、Cookie 同意与统计脚本等
lib/
  auth/                   会话 JWT、Cookie、RBAC、密码哈希、邮箱验证/重置 Token
  billing/                套餐默认值、配额上限、订阅/订单/发票序列化与访问控制
  email/                  邮件服务（SMTP/Resend/日志）与模板
  executors/               Web（Playwright/HTTP 回退）、API、模拟适配器、评分与门禁、BullMQ/进程内队列
  integrations/           Webhook / Jira / Linear 配置校验、通知与缺陷同步
  privacy/                数据请求状态与序列化
  security/               URL 安全校验、AES 加密、限流（Redis/内存）、CSRF 校验
  db/                     Prisma Client 单例
  settings.ts             8 类平台配置 schema、加密存储、后台脱敏视图
  platform-admin.ts       平台管理员鉴权与审计写入
  sla.ts / incidents.ts / health.ts / legal-defaults.ts / markdown.ts / redis.ts
prisma/                   schema.prisma（MySQL）、migrations、seed.ts
public/                   图标、OG 封面、llms.txt 与静态资源
scripts/                  worker.ts、create-admin.ts、backup-mysql.sh、generate-assets.mjs
deploy/nginx/             test.tengxiangtech.com 反向代理配置
tests/                    Vitest 单元/API 测试与 Playwright E2E
```

### 请求与数据约定

- 列表接口统一返回 `{ data, total, page, pageSize }`；详情与写操作返回 `{ data }`。
- 错误统一返回 `{ error: { code, message, details? } }`，例如 `UNAUTHORIZED`、`FORBIDDEN`、`CSRF_BLOCKED`、`INVALID_CREDENTIALS`、`NOT_FOUND`、`CONFLICT`、`QUOTA_EXCEEDED`。
- 时间统一为 UTC ISO 字符串，金额以元为单位的数字返回，评分保留一位小数。
- 多租户：团队级数据隔离，所有业务查询由服务端根据会话用户与团队成员关系推导 `teamId / projectId`；跨团队资源统一返回 404。
- 角色权限（`OWNER / ADMIN / TESTER / VIEWER`）：成员与集成/Token 管理仅 OWNER/ADMIN，写测试资产/任务/缺陷为 OWNER/ADMIN/TESTER，删除项目与团队仅 OWNER，VIEWER 只读。
- 平台管理员：`User.isPlatformAdmin` 或 `PLATFORM_ADMIN_EMAILS`；`/api/admin/*` 写操作需要平台管理员并写入 `AdminAuditLog`。
- 写请求校验同源（`Origin` / `Sec-Fetch-Site`）；登录、注册、找回密码与 Webhook/分享限流；密码使用 bcrypt 哈希；会话使用 HttpOnly、SameSite=Lax Cookie。
- 账号停用后无法登录；会话 TTL 与密码最小长度可由后台调整。

## 真实边界与注意事项

| 能力 | 当前真实状态 | 生产建议 |
| --- | --- | --- |
| 数据库 / 缓存 / 队列 | MySQL + Prisma 迁移；Redis + BullMQ 可运行；未配置 Redis 回退进程内队列与内存限流 | 提供生产 `DATABASE_URL` 与 `REDIS_URL`，常驻 `npm run worker` |
| 计费支付 | 套餐/订阅/配额/订单/发票与人工确认收款可用 | 如需支付宝/微信/Stripe 自动支付，需接入对应商户密钥与回调后启用 |
| 发票 | 记录申请、后台开具并登记发票链接/备注（不自动对接税控） | 由财务在税控系统开票后将链接回填后台 |
| 邮件 | SMTP / Resend 真实投递与日志模式；无真实配置时不外发 | 后台配置 SMTP/Resend 后先发送测试邮件验证 |
| 隐私合规 | 法务文档、Cookie 同意、数据导出/删除请求与注销匿名化可用 | 按实际业务与法务意见完善文档正文；备案号请填写真实值 |
| 工单 SLA | 时限计算、逾期标记、公开 SLA/状态页可用 | 按团队服务能力在后台调整响应/解决时限 |
| 执行器 | Web（Playwright/HTTP 回退）与 API 为真实检查器；APP、小程序、快应用为明确标注的模拟适配器 | 在 `lib/executors` 扩展 Appium/真机/云真机适配器 |
| 外部缺陷同步 | Jira / Linear / 通用 Webhook 配置校验与同步实现 | 按实际第三方 API 版本验证字段映射 |
| 统计代码 | GA4、百度统计与自定义 head/body 代码由后台配置，支持 Consent 门控 | 上线后在浏览器实测脚本加载与同意逻辑 |

## 测试与质量

- `npm test`：Vitest 覆盖认证、RBAC/多租户隔离、配额、设置脱敏、工单 SLA、计费订单、管理后台鉴权、健康检查等；Node 环境 + jsdom 组件测试，串行执行。
- `npm run test:e2e`：Playwright 覆盖登录、项目/应用/用例、任务、报告、缺陷、集成与关键页面，默认使用 3100 端口与本机 Chrome。
- `npm run lint` 与 `npx tsc --noEmit` 用于静态检查；`npm run build` 验证生产构建。

## 开源社区

- [更新日志](CHANGELOG.md)：查看各版本功能与修复。
- [贡献指南](CONTRIBUTING.md)：本地开发、代码约定、测试与 PR 流程。
- [安全政策](SECURITY.md)：私密报告漏洞及生产部署建议。
- [行为准则](CODE_OF_CONDUCT.md)：参与社区需遵守的行为规范。
- [Issue 反馈](https://github.com/changxuelee-gif/testpilot-ai/issues)：报告缺陷或提出功能建议。

如果这个项目对你有帮助，欢迎点亮 **Star**、提交 **Issue / PR**，或分享给更多正在建设测试体系的团队。

## 许可证

本项目基于 [Apache License 2.0](LICENSE) 开源，版权与第三方声明见 [NOTICE](NOTICE)。
