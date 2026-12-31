# TestPilot AI

English | [简体中文](README.md) | [Gitee mirror](https://gitee.com/yrCode/testpilot-ai)

[![CI](https://github.com/changxuelee-gif/testpilot-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/changxuelee-gif/testpilot-ai/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/changxuelee-gif/testpilot-ai?style=social)](https://github.com/changxuelee-gif/testpilot-ai/stargazers)
[![Contributions welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Live website](https://img.shields.io/badge/website-test.tengxiangtech.com-2563eb)](https://test.tengxiangtech.com)

**AI test generation · multi-platform execution · quality gates · reports · defect workflows · multi-tenant RBAC**

[![TestPilot AI quality dashboard](docs/screenshots/dashboard.png)](https://test.tengxiangtech.com)

TestPilot AI is an open-source quality assurance platform for engineering and testing teams. It connects AI-assisted test cases, test execution, quality reports, defects, and CI/CD integration in one multi-tenant application.

> The Chinese [README](README.md) is the complete product and operations guide. This English page provides an overview and the fastest path to running the project locally.

## Live Website

- **Website and hosted app:** <https://test.tengxiangtech.com>
- **Documentation:** <https://test.tengxiangtech.com/docs>
- **System status:** <https://test.tengxiangtech.com/status>
- **Gitee mirror:** <https://gitee.com/yrCode/testpilot-ai>

The hosted site supports registration and team creation. The console screenshots below use the local demo database and fictional sample data; the website screenshot was captured from the live deployment.

## Screenshots

| Test case management | Report and quality gate |
| :---: | :---: |
| ![Test case management](docs/screenshots/cases.png) | ![Quality report](docs/screenshots/report-detail.png) |
| **AI case generation** | **Plans and pricing** |
| ![AI case generation](docs/screenshots/ai-cases-feature.png) | ![Plans and pricing](docs/screenshots/pricing.png) |

## Features

- **AI-assisted cases**: generate structured test cases with an OpenAI-compatible model, or use the built-in rule-based generator when AI is not configured.
- **Test execution**: Web and API inspectors, plus clearly labeled simulated adapters for APP, mini-programs, and quick apps.
- **Quality workflow**: projects, applications, cases, tasks, scoring and gates, report export, read-only shared reports, defects, and notifications.
- **Team and access control**: server-side tenant isolation, `OWNER / ADMIN / TESTER / VIEWER` roles, audit logs, API tokens, and CI endpoints.
- **Integrations**: generic webhooks, Jira and Linear configuration, and external defect synchronization.
- **Operations**: MySQL/Prisma migrations, Redis/BullMQ worker with in-process fallback, health checks, distributed rate limiting, encrypted integration secrets, and security headers.
- **Billing and support**: plans, quotas, subscriptions, orders, invoices, support tickets, SLA tracking, and a public status page.
- **Privacy and compliance**: versioned legal documents, cookie consent, personal data export/deletion requests, and account anonymization.
- **Admin console**: users and teams, plans, orders, invoices, tickets, legal content, incidents, email logs, system settings, and administrator audits.

## Tech Stack

Next.js 14 App Router, React 18, TypeScript, Tailwind CSS, Prisma 6, MySQL 8, Redis/BullMQ, Zod, Nodemailer, Recharts, Vitest, and Playwright.

## Quick Start

Requirements:

- Node.js 18.18 or newer
- MySQL 8.0+ with `utf8mb4`
- Redis 7 (recommended, optional for local development)

```bash
git clone https://github.com/changxuelee-gif/testpilot-ai.git
# Gitee mirror for mainland China: git clone https://gitee.com/yrCode/testpilot-ai.git
cd testpilot-ai
npm install
cp .env.example .env
```

Edit `.env` at minimum:

```dotenv
DATABASE_URL="mysql://testpilot:change-me@127.0.0.1:3306/testpilot?connection_limit=10"
AUTH_SECRET="replace-with-at-least-32-random-characters"
APP_URL="http://localhost:3000"
REDIS_URL="redis://127.0.0.1:6379"
```

Generate a suitable secret with:

```bash
openssl rand -base64 48
```

Initialize the database and start the web application:

```bash
npx prisma migrate deploy
npx prisma db seed
npm run dev
```

In another terminal, start the queue worker if Redis is available:

```bash
npm run worker
```

Open <http://localhost:3000>. `prisma db seed` is for demo/test databases only. To create a production administrator:

```bash
npm run admin:create -- --email admin@yourcompany.com --password "<strong-random-password>" --name "Platform Admin"
```

### Local Demo Roles

The seed script creates local roles for testing `OWNER / ADMIN / TESTER / VIEWER` permissions and tenant isolation. **Their default credentials are intended only for isolated local or test databases and must never be used on a public, shared, or production deployment. Account names and passwords are intentionally not listed in this README.** Remove or disable every seeded account before exposing the application, and create production administrators with unique strong passwords.

The seed script is blocked when `NODE_ENV=production` unless `ALLOW_PRODUCTION_SEED=true` is explicitly set. If a public or production deployment ever imported earlier seed data, run `npm run security:lock-exposed-demo-accounts` to audit exposed passwords, then append `-- --execute` to disable matching accounts and invalidate their active sessions. Accounts using other passwords are untouched.

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | MySQL connection string |
| `AUTH_SECRET` | Yes | Session signing and secret-encryption key, at least 32 characters |
| `APP_URL` | Yes | Public application URL used by emails, webhooks, SEO, and same-origin checks |
| `REDIS_URL` | Recommended | Redis connection for BullMQ and distributed rate limiting; falls back to local memory/queue when omitted |
| `PLATFORM_ADMIN_EMAILS` | No | Comma-separated emails granted platform administrator access |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL` | No | OpenAI-compatible AI provider; can also be configured in the admin console |
| `CHROME_PATH` | No | Chrome/Chromium executable used by the Web executor |

SMTP/Resend credentials, AI settings, billing details, legal content, analytics, and registration policy are managed in the admin console and stored encrypted where applicable.

## Verification

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
npm run test:e2e
```

The Playwright suite uses local Chrome and starts its test server on port 3100 by default.

## Production Notes

- Use a dedicated least-privilege MySQL user and a strong Redis password; never expose either service directly to the public internet.
- Run both `npm start` and `npm run worker` when Redis/BullMQ is enabled.
- Put the application behind HTTPS via Nginx or another reverse proxy.
- Replace demo content, legal documents, support contacts, and ICP registration placeholders with real information.
- Online payments are currently designed around bank transfer and administrator confirmation. Alipay, WeChat Pay, and Stripe require merchant credentials and callback integration before use.
- APP, mini-program, and quick-app execution currently uses labeled simulated adapters. Extend `lib/executors` with Appium, device-cloud, or platform-specific runners for real-device testing.
- Invoice handling records requests and externally issued invoice links; it does not connect to a tax invoicing system.

Docker Compose, an Nginx example, and a MySQL backup script are included. See the Chinese [deployment guide](README.md#生产部署testtengxiangtechcom) for details.

## Project Structure

```text
app/          Pages, admin console, public site, and REST API routes
components/   UI primitives and domain components
lib/          Auth, billing, email, executors, integrations, queue, security, settings
prisma/       MySQL schema, migrations, and seed data
scripts/      Worker, administrator creation, backup, and asset generation
tests/        Vitest and Playwright tests
deploy/       Nginx deployment example
```

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md), use the issue templates, and keep changes focused with relevant tests.

- [Changelog](CHANGELOG.md)
- [Security policy](SECURITY.md)
- [Code of conduct](CODE_OF_CONDUCT.md)

To report a vulnerability privately, use GitHub [private security advisories](https://github.com/changxuelee-gif/testpilot-ai/security/advisories/new).

## License

[Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for copyright and third-party notices.
