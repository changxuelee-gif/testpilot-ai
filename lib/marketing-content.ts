export interface BlogSection {
  heading?: string;
  paragraphs?: string[];
  bullets?: string[];
  code?: { language: string; content: string };
}

export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  datePublished: string;
  dateModified: string;
  readingMinutes: number;
  tags: string[];
  sections: BlogSection[];
  related: string[];
}

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'quality-report-template-guide',
    title: '测试报告模板指南：五类测试结果如何组织成可读的质量报告',
    description:
      '从质量总分、通过率、性能 P95、兼容性矩阵到安全隐私风险，拆解一份可直接用于交付与复盘的多端测试报告结构，并给出 TestPilot AI 报告导出与分享的实践方式。',
    datePublished: '2026-12-10',
    dateModified: '2026-12-30',
    readingMinutes: 6,
    tags: ['测试报告', '质量度量', '缺陷管理'],
    related: ['api-testing-checklist', 'ci-cd-integration-guide'],
    sections: [
      {
        paragraphs: [
          '一份真正可用的测试报告，不是把执行日志堆在一起，而是让读者在 30 秒内回答三个问题：这次测试整体是否达标？哪些模块风险最高？下一步谁需要做什么？',
          'TestPilot AI 的报告以任务结果数据为唯一来源，避免“手工美化”导致报告与执行事实脱节。下面是一个适合多端项目的报告模板结构。',
        ],
      },
      {
        heading: '1. 结论先行：质量分与门禁结果',
        paragraphs: [
          '报告首屏应突出质量总分、门禁阈值与是否通过。质量分由五类测试结果加权计算，通过率、失败数与关键失败单独呈现，便于质量负责人快速判断是否阻断发布。',
        ],
        bullets: [
          '质量总分：保留一位小数，附门禁阈值（如 80）与阻断原因。',
          '用例概览：通过 / 失败 / 跳过数量与通过率。',
          '关键失败：P0 用例失败、安全隐私风险与高严重级别问题优先展示。',
        ],
      },
      {
        heading: '2. 五类测试结果：分开看，也要合起来看',
        bullets: [
          '功能测试：核心流程、异常与边界场景的通过情况。',
          '性能稳定性：P95 响应时间、崩溃与 ANR 计数，并明确区分真实执行与模拟执行。',
          'UI 兼容性：不同视口/浏览器的布局与可访问性问题。',
          '接口测试：状态码、响应时间与 JSON 断言结果。',
          '安全隐私：敏感信息暴露、权限校验与传输安全风险。',
        ],
        paragraphs: ['每个分类都应保留失败详情，包括步骤、请求/日志、指标、截图或附件占位，以便研发复现。'],
      },
      {
        heading: '3. 趋势、分布与失败聚类',
        paragraphs: [
          '单次报告回答“现在怎么样”，趋势回答“是否在变好”。将最近多次任务的质量分与通过率画成折线，再按平台分布与失败分类聚合，可以快速识别系统性问题。',
        ],
        bullets: ['趋势图：只使用已完成任务的历史报告，避免未完成数据造成误判。', '平台分布：Web、APP、小程序、快应用与 API 的执行占比。', '失败聚类：按测试类型与错误信息聚合，作为缺陷创建的输入。'],
      },
      {
        heading: '4. 报告交付：导出、分享与权限边界',
        paragraphs: [
          '报告需要能离开平台独立阅读。TestPilot AI 支持导出 HTML 与 JSON：HTML 适合打印与邮件交付，JSON 适合归档或二次分析。通过随机 shareToken 生成的只读分享链接无需登录，但不能访问其他项目数据，并可随时在平台内重新获取。',
        ],
      },
      {
        heading: '5. 从报告到缺陷闭环',
        paragraphs: [
          '失败结果应能一键转为缺陷，自动带入标题、复现步骤、期望/实际结果、环境与附件链接。缺陷在平台内完成状态流转与指派，并可同步到 Jira、Linear 或通用 Webhook。同步失败不会影响平台内缺陷保存，避免外部系统故障阻断测试流程。',
        ],
      },
    ],
  },
  {
    slug: 'api-testing-checklist',
    title: '接口测试清单：状态码、响应时间与 JSON 断言的 12 项检查',
    description:
      '一份可直接用于 REST API 测试的检查清单，覆盖认证鉴权、状态码语义、JSON 字段断言、性能基线与安全隐私边界，并说明如何在 TestPilot AI 中配置 API 测试任务。',
    datePublished: '2026-12-14',
    dateModified: '2026-12-30',
    readingMinutes: 7,
    tags: ['接口测试', '安全测试', 'OpenAPI'],
    related: ['ci-cd-integration-guide', 'quality-report-template-guide'],
    sections: [
      {
        paragraphs: [
          '接口测试最容易犯的错误，是只检查“返回 200”。一个可靠的接口测试清单，既要验证契约与数据语义，也要覆盖性能与安全边界。以下 12 项可作为设计用例时的基础检查表。',
        ],
      },
      {
        heading: '一、请求与状态码检查',
        bullets: [
          '1. 正常请求返回预期的 2xx 状态码，响应体结构稳定。',
          '2. 缺少必填参数或字段类型错误时返回 4xx，并给出可理解的错误信息。',
          '3. 未认证请求返回 401，低权限角色访问返回 403，而不是 200 或 500。',
          '4. 跨租户或访问其他项目的资源时返回 404 或 403，不泄漏资源是否存在。',
        ],
      },
      {
        heading: '二、响应时间与稳定性',
        bullets: [
          '5. 核心接口响应时间有基线，报告中以 P95 聚合，而非只看平均值。',
          '6. 连续请求下无偶发 5xx，超时时间明确且可观测。',
          '7. 错误场景响应时间也在合理范围内，避免异常路径造成线程阻塞。',
        ],
      },
      {
        heading: '三、JSON 断言与数据契约',
        bullets: [
          '8. 列表接口返回统一分页结构（data、total、page、pageSize），错误统一为 error.code / error.message。',
          '9. 关键字段类型与枚举值符合 OpenAPI 契约，数值保留合理精度。',
          '10. 敏感字段（密码、Token、密钥）不出现在响应中。',
        ],
      },
      {
        heading: '四、OpenAPI 驱动与用例生成',
        paragraphs: [
          '如果团队已有 OpenAPI 文档，可将其 URL 或文本导入应用配置。TestPilot AI 会解析路径、方法与摘要，并结合需求文本生成结构化用例草案，由测试人员勾选采纳与编辑后再入库。规则生成器在未配置 LLM 时可稳定产出不少于 5 条草案；配置 OPENAI_API_KEY 后调用兼容接口，失败自动回退本地生成器并标明来源。',
        ],
        code: {
          language: 'bash',
          content: `# API 测试可在任务中直接选择 API 应用与“接口”测试类型
# 执行器会对选定请求发起 HTTP 检查：状态码、响应时间与 JSON 断言
# 本地示例接口可用于验证执行器：
curl -s http://localhost:3000/api/demo/echo`,
        },
      },
      {
        heading: '五、安全隐私边界',
        bullets: [
          '11. 默认仅允许 HTTP/HTTPS 目标，阻止云元数据地址与内网扫描目标。',
          '12. 本地或内网目标必须由用户显式授权（如示例项目中的本地演示目标），且只扫描已配置或已验证归属的地址。',
        ],
      },
      {
        heading: '把清单固化到平台',
        paragraphs: [
          '在 TestPilot AI 中创建 API 应用后，可为接口测试单独建立模块与标签；任务执行完成后，接口分类结果会连同日志、状态码与耗时进入报告与质量趋势。将同一任务接入 CI 流水线，即可在每次提交时自动运行这份清单。',
        ],
      },
    ],
  },
  {
    slug: 'ci-cd-integration-guide',
    title: 'CI/CD 接入指南：用项目 Token 触发测试并基于质量门禁阻断发布',
    description:
      '介绍如何在 GitHub Actions、GitLab CI 或 Jenkins 中通过项目 Token 调用 TestPilot AI 的 CI API，轮询任务状态，解读退出码并用质量门禁决定流水线是否继续。',
    datePublished: '2026-12-18',
    dateModified: '2026-12-30',
    readingMinutes: 8,
    tags: ['CI/CD', '质量门禁', 'API 集成'],
    related: ['api-testing-checklist', 'quality-report-template-guide'],
    sections: [
      {
        paragraphs: [
          '测试只有进入研发流水线，才能真正阻止问题流入生产。TestPilot AI 提供项目级 CI Token、任务触发接口与状态查询接口，流水线无需登录控制台即可创建测试任务并获取门禁结果。',
        ],
      },
      {
        heading: '1. 获取项目 Token',
        paragraphs: [
          '在控制台进入「集成中心」，选择目标项目。OWNER 或 ADMIN 可查看或轮换项目 Token。Token 以 tp_live_ 开头，请放入流水线的加密变量，不要提交到代码仓库；轮换后旧 Token 立即失效。',
        ],
      },
      {
        heading: '2. 触发测试任务',
        paragraphs: [
          'CI 接口使用 Authorization: Bearer 项目 Token 认证，创建任务时指定应用、测试类型与用例。下方为可直接复制的 curl 示例（{{APP_URL}} 替换为实际部署地址）：',
        ],
        code: {
          language: 'bash',
          content: `curl -X POST "{{APP_URL}}/api/ci/tasks" \\
  -H "Authorization: Bearer $TESTPILOT_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "applicationId": "<应用 ID>",
    "name": "CI 回归 · main",
    "types": ["FUNCTIONAL", "API", "SECURITY_PRIVACY"],
    "caseIds": ["<用例 ID>"],
    "executionMode": "HYBRID",
    "environment": "Staging / 预发环境"
  }'`,
        },
      },
      {
        heading: '3. 轮询结果与退出码',
        paragraphs: [
          '触发接口返回 taskId、pollUrl 与退出码约定。流水线可轮询 GET /api/ci/tasks/{taskId}，根据 exitCode 决定是否阻断：0 表示任务完成且质量门禁通过；1 表示门禁阻断（例如质量分低于项目阈值或存在关键失败）；2 表示任务失败/取消；3 表示等待超时。',
        ],
        code: {
          language: 'javascript',
          content: `const base = process.env.TESTPILOT_URL;
const token = process.env.TESTPILOT_TOKEN;
const headers = { Authorization: \`Bearer \${token}\`, 'Content-Type': 'application/json' };

async function runGate(payload) {
  const created = await fetch(\`\${base}/api/ci/tasks\`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  }).then((r) => r.json());
  const taskId = created.data.taskId;

  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const poll = await fetch(\`\${base}/api/ci/tasks/\${taskId}\`, { headers }).then((r) => r.json());
    const { status, exitCode, summary } = poll.data;
    if (status === 'COMPLETED' || status === 'FAILED' || status === 'CANCELLED') {
      console.log('质量分', summary.score, '门禁通过', summary.gatePassed);
      process.exit(exitCode);
    }
  }
}`,
        },
      },
      {
        heading: '4. 通知与缺陷同步',
        paragraphs: [
          '在集成中心配置飞书、钉钉、企业微信、Slack 机器人或通用 Webhook，可选择任务完成、任务失败、报告生成、缺陷创建与缺陷指派等通知事件。通用 Webhook 还可配置缺陷同步，外部单号与链接会回写到平台缺陷详情中。',
        ],
      },
      {
        heading: '5. 质量门禁建议',
        bullets: [
          '在 staging 流水线运行功能、接口与安全隐私检查，阈值可先设为 80 分。',
          '将性能稳定性检查放到 nightly 或发布前流水线，避免每次提交耗时过长。',
          '门禁失败时通过 Webhook 通知测试负责人，并在平台内为失败结果创建缺陷追踪闭环。',
        ],
      },
    ],
  },
];

export function getBlogPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}
