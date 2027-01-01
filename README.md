# 墨光 INKGLOW

面向普通用户的中英双语 AI 图片生成网站：选图片类型、比例、风格、场景与留白，填写主体和补充要求，墨光会把它们组装成更专业的提示词并生成画面。

> 当前第一版是**演示模式**：账号、5 分新用户积分、扣分与失败退款、历史、私有图片和下载都走真实流程，但生图由项目自有的确定性演示画面提供，不调用付费模型，也没有真实支付、邮件、管理后台、SEO、图片编辑、参考图上传或多模型切换。

界面截图位置约定为 `docs/screenshots/home.png`、`studio.png` 与 `history.png`；它们应在真实浏览器验收通过后加入 README，当前仓库不把未经浏览器验收的图片当作成品展示。启动后的真实页面入口见下方“从零启动”。

## 技术栈

- React 19、TypeScript、Vite、React Router（Hash 路由）、原生 CSS 设计令牌
- Supabase Auth、PostgreSQL、RLS、Storage、Edge Functions（Deno）
- Vitest、Testing Library、pgTAP、Playwright、axe
- GitHub Actions → GitHub Pages / Supabase

## 本地要求

- Node.js 22 或更高版本、npm、Git
- 运行完整后端与端到端测试还需要 Docker（或 Docker Desktop）与当前 Supabase CLI；仓库用 `npx supabase@latest` 调用
- Windows 上建议在 PowerShell 7 或 Git Bash 中执行；CI 使用 Ubuntu

## 从零启动

1. 安装锁定依赖：

   ```powershell
   npm ci
   ```

2. 准备本地配置：

   ```powershell
   Copy-Item .env.example .env.local
   Copy-Item supabase/functions/.env.example supabase/functions/.env
   ```

   `.env.local` 是供浏览器编译的公开配置，只能放本地 Supabase URL 与匿名密钥，不能放 `service_role` 或任何真实生图密钥。

3. 启动 Supabase 本地服务并应用迁移：

   ```powershell
   npx supabase@latest start
   npx supabase@latest db reset
   npx supabase@latest status
   ```

   把 `status` 输出里的 API URL、匿名密钥填入 `.env.local` 的 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY`。Edge Functions 运行时自动获得本地 Supabase 连接变量；`supabase/functions/.env` 已提供 `IMAGE_PROVIDER=mock`、`APP_ORIGINS=http://127.0.0.1:4173`、`ALLOW_TEST_FAILURE=0`、`PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`。签名地址会保留 Storage 路径和令牌，但把函数容器内部的 `kong` 主机改写为该浏览器可访问的公开地址。

4. 启动 Edge Functions（单独终端，保持运行）：

   ```powershell
   npx supabase@latest functions serve
   ```

5. 启动前端：

   ```powershell
   npm run dev -- --host 127.0.0.1 --port 4173
   ```

   打开 <http://127.0.0.1:4173>。首次注册会看到 5 积分；一次成功生成后为 4 积分。演示图案会在页面上明确标识。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | Vite 开发服务器 |
| `npm run build` | 类型检查并生成 `dist/` |
| `npm run typecheck` | TypeScript 严格检查 |
| `npm run lint` | ESLint |
| `npm test` | 单元与组件测试（不需要 Docker） |
| `npx supabase@latest test db` | pgTAP：注册赠送、预留、领取、成功登记、失败退款与幂等 |
| `npm run test:race` | 使用两个真实数据库连接证明最后 1 分只成功一次；需设置本地 `DATABASE_URL` 并已安装 `psql` |
| `npm run test:e2e` | Playwright 桌面/移动端旅程与 axe；需先启动 Supabase、Edge Functions并写好 `.env.local` |
| `npm run check:functions` | 使用 Deno 检查共享模块与两个 Edge Function 入口；需先安装 Deno 2 |

`node scripts/test-last-credit-race.mjs` 接受 `DATABASE_URL` 环境变量，只应在本地或一次性数据库运行。脚本创建一个随机测试用户，通过正式 `reserve_generation` RPC 消耗 4 分，再并发请求最后 1 分，核对余额 0、恰好 5 个任务与 5 笔扣分流水。

完整数据库、Edge Function、Playwright 与 axe 运行由 GitHub Actions 的 `integration` job 执行。开发机没有 Docker 时，这些检查只能标为待 CI 验证，不能因本地单元测试通过就视为已运行。首次 `main` CI 若在 Edge 预检超时，按 [部署手册的 CI 故障排查](docs/deployment.md#7-故障排查) 检查本地网关与函数日志。

## 目录

```text
src/                         React 页面、认证、积分、工作台、历史与双语
supabase/migrations/         表、RLS、私有桶、积分及任务状态机 RPC
supabase/tests/database/     pgTAP 数据库测试
supabase/functions/          受认证的 generate-image / sign-image-url 与共享核心
scripts/                     CI 使用真实双连接积分竞争检查
tests/e2e/                   Playwright 成功、耗尽、退款、双语、可访问性旅程
.github/workflows/           CI、Pages 发布、手动 Supabase 发布
docs/deployment.md           从创建账号到上线和验收的完整步骤
```

## 文档

- [第一版设计规格](docs/superpowers/specs/2027-01-01-ai-image-generator-design.md)
- [第一版实施计划](docs/superpowers/plans/2027-01-01-inkglow-v1.md)
- [部署与上线检查清单](docs/deployment.md)

## 安全边界

浏览器构建只接收 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY`。`service_role` 和未来生图密钥只能存在于 Edge Function 机密环境；生成的图片位于私有 `generations` 桶，由 Edge Function 验证所有权后签发 10 分钟地址。真实模型尚未接入，部署时 `IMAGE_PROVIDER` 必须保持 `mock`，不要设置 GPT/OpenAI 密钥。

第一版按产品决定关闭邮箱确认且不提供找回密码。这适合演示模式；在启用任何产生真实调用费用的提供商前，必须增加邮箱验证或人机验证、注册与生成限流，并完成规格第 9 节的全部检查。
