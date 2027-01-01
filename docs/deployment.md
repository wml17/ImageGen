# 墨光 INKGLOW 部署手册

本文把第一版从零发布到 GitHub Pages，并把数据库迁移与 Edge Functions 发布到用户自己的 Supabase 项目。命令在 Ubuntu CI 中执行；本地 PowerShell 只需换成对应的环境变量写法。

## 1. 上线前必须满足

- GitHub 仓库的 `main` 分支包含全部代码与三个工作流。
- Supabase 项目已创建，能够取得 Project URL、匿名客户端密钥、Project Ref、数据库密码与个人访问令牌。
- 仓库 Settings → Pages → Build and deployment 的 Source 选择 **GitHub Actions**。
- 部署人在 GitHub 的 `production-supabase` Environment 中配置审批人，避免任何有写权限的人未经复核直接把迁移推到生产。
- 第一版只部署 `IMAGE_PROVIDER=mock`。不要配置 OpenAI/GPT 或真实生图密钥；代码对非 `mock` 提供商会拒绝调用。

## 2. 准备 Supabase

1. 在 Supabase 控制台创建项目并等待数据库就绪，记录 Project Ref 与数据库密码。
2. 在 Project Settings → API 记录 Project URL 与匿名/publishable 客户端密钥。`service_role`/secret key 绝不能填进任何 `VITE_*` 变量或交给 Pages 构建。
3. 在 Authentication → Providers → Email 关闭 **Confirm email**；在 Authentication → Settings 将最小密码长度设为 8。第一版不发送确认、验证或找回密码邮件。
4. 等功能域名确定后，把 Authentication → URL Configuration 的 Site URL 设为最终 HTTPS 站点，并把允许回跳地址设为同一路径；它不会启用找回密码流程。
5. Edge Function 运行时机密（通过 Supabase 控制台 Edge Functions Secrets 或 CLI 设置）：

   | 名称 | 第一版值 | 说明 |
   | --- | --- | --- |
   | `IMAGE_PROVIDER` | `mock` | 必须保持，非 `mock` 会返回 503 |
   | `APP_ORIGINS` | `https://<owner>.github.io` | 可加自定义域名，英文逗号分隔；只写 origin，不带仓库路径与结尾斜杠 |
   | `PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` | 浏览器可访问的 Project URL；用于把 Edge 内部 `kong` 主机的 Storage 签名地址改写到公开项目域名 |
   | `ALLOW_TEST_FAILURE` | `0` | 生产必须为 `0` 或不设置；只有本地 CI 测试进程设为 `1` |

   不设置任何真实生图密钥。本地 `supabase/functions/.env.example` 默认也保持 `ALLOW_TEST_FAILURE=0`；CI 只在隔离的本地 Functions 进程中显式设为 `1`，用来注入失败并验证退款，线上不能启用。

## 3. 配置 GitHub

在仓库 Settings → Secrets and variables → Actions：

- Variables：`VITE_SUPABASE_URL` 为 Project URL；`VITE_BASE_PATH` 可留空。留空时 Pages 工作流默认使用 `/<仓库名>/`；绑定自定义根域名时再显式设为 `/`。
- Secrets：`VITE_SUPABASE_ANON_KEY`、`SUPABASE_ACCESS_TOKEN`、`SUPABASE_PROJECT_ID`、`SUPABASE_DB_PASSWORD`。

`VITE_SUPABASE_ANON_KEY` 是设计上公开的客户端密钥，但仍放 Secret 以免误把其他值当配置示例；任何 `service_role` 值都不得以它或任何 `VITE_*` 名字保存到 Pages 构建。

把代码推送到 `main` 后，`CI` 自动运行：

- `verify`：Node 22 锁文件安装、TypeScript、ESLint、Vitest、生产构建、Deno 类型检查。
- `integration`：Docker 中启动本地 Supabase、重置迁移、pgTAP、真实双连接最后积分竞争脚本、启动 Edge Functions、安装 Chromium，并运行桌面/移动 Playwright 旅程与 axe。

两个 job 都绿才表示代码可发布。数据库、Edge、真实浏览器与 axe 不能在本机运行时，GitHub CI 就是强制验证点；不要绕过红灯发布。

首次在 `main` 运行 `integration` 时，请重点确认本地 Edge 网关能从 `functions serve` 的 54321 地址响应预检。该启动方式已按当前 Supabase CLI 参数编写，但本项目的开发主机没有 Docker，尚未取得真实运行结果；若 readiness 等待超时，工作流会打印并上传 `/tmp/inkglow-functions.log`。应依据日志确认 `supabase start` 的网关与 `functions serve` 是否并存，以及函数进程中的 `SUPABASE_URL` 是否从容器内可达，再调整本地启动参数或网关 URL。不要把跳过该检查、改成 mock 浏览器测试或忽略红灯当作修复。

## 4. 发布数据库与 Edge Functions

1. 在 Actions 打开 **Deploy Supabase backend** → Run workflow，选择 `main`。
2. `production-supabase` Environment 审批人确认目标项目后，工作流依次执行 `supabase link --project-ref`、`supabase db push --yes`、`supabase functions deploy generate-image sign-image-url --use-api --yes`。
3. 迁移创建 `credit_accounts`、`credit_ledger`、`generations`、私有 `generations` 桶、RLS、新用户 +5 触发器以及四个仅 `service_role` 可执行的 RPC。
4. 工作流不打印访问令牌、数据库密码或服务密钥。失败时查看脱敏日志，修正后重新运行；不要手工改生产余额绕过约束。

若暂时不能使用工作流，可在已授权终端设置同名环境变量并执行相同命令；不要把它们写入仓库、聊天或 shell 历史。

## 5. 发布前端

1. 等待 `main` 上的 CI 完成并成功。
2. `Deploy GitHub Pages` 工作流由 `workflow_run` 自动触发；首次也可在 Actions 手动运行一次。它只检出 CI 成功的提交（或手动选择时的当前提交），再次执行 `npm ci` 与构建。
3. 构建环境只提供 `VITE_BASE_PATH`、`VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`；工作流会在构建前拒绝出现 `SERVICE_ROLE`、`SECRET`、`OPENAI_API_KEY`、`IMAGE_PROVIDER` 等非浏览器变量。
4. 成功后从 Environment URL 或 Actions 输出取得 HTTPS 地址；若用自定义域名，先在 Pages 设置域名并把 `VITE_BASE_PATH` 设为 `/`，同步更新 Supabase Auth URL 与 `APP_ORIGINS`。

## 6. 上线验收清单

用新的无痕窗口逐项验证并保存证据：

- [ ] GitHub `CI` 两个 job 均绿；Actions 日志明确出现 pgTAP、`last-credit race passed`、Playwright 桌面与移动项目和 axe 结果。
- [ ] HTTPS 首页可打开，主标题、三步说明、四张演示素材和语言切换正确；控制台无应用异常。
- [ ] 访客进入生图页，选择类型/比例/风格等并填主体，提示词实时更新；点击生成被要求登录，登录后原配置恢复。
- [ ] 新邮箱注册后显示 5 积分，没有收到也不要求邮件确认；`auth.users` 对应账号只有一条 +5 赠送流水。
- [ ] 生成成功出现带“演示画面”标识的图片，余额从 5 变 4；刷新后历史仍显示该记录、原比例、参数、完整提示词与可下载原图。
- [ ] 继续生成直到余额 0；第 6 次点击不创建新请求，弹出升级说明、三个未来方案方向与禁用的“即将开放”，界面没有虚构价格或货币符号。
- [ ] 本地/E2E 注入失败时余额恢复且历史显示“积分已退回”；生产 `ALLOW_TEST_FAILURE=0`，伪造测试请求头不会触发该路径。
- [ ] 中英文切换覆盖首页、生图、历史、升级面板；刷新后语言保持。桌面 1440、平板约 768、手机 390 与窄屏 320 无横向滚动，移动端生成栏不遮挡最后字段。
- [ ] 键盘可完成选项、打开/关闭对话框与详情，焦点可见并归还；axe 无 critical/serious。
- [ ] 浏览器 Network：只有公开 Supabase URL/匿名密钥和用户会话 JWT；没有 `service_role`、GPT 密钥或服务端环境文件。构建产物搜索同样没有这些值。
- [ ] 未登录直接请求私有 `generations` 对象被拒绝；伪造其他用户 `generationId` 调用 `sign-image-url` 返回 404。
- [ ] 页面持续显示“演示模式/演示画面”，没有真实支付、邮件发送、后台、SEO、编辑、参考图上传或多模型入口。

## 7. 故障排查

- **Edge Function 返回 503 `PROVIDER_NOT_CONFIGURED`**：检查 `IMAGE_PROVIDER`，第一版应严格为 `mock`。
- **浏览器 CORS 失败**：`APP_ORIGINS` 必须是页面真正使用的 origin，例如 `https://owner.github.io`，不是带 `/<repo>/` 的完整地址；多个 origin 用英文逗号分隔且不要空格也可以。
- **Pages 资源 404**：项目仓库站点默认基路径是 `/<repo>/`；设置 `VITE_BASE_PATH` 后重新运行 Pages 工作流。
- **注册后没有 5 分**：确认 `on_auth_user_created` 触发器迁移已推送到同一项目，查看 `credit_accounts` 与 `credit_ledger`；不要手工只改余额。
- **图片历史破图**：签名地址只有 10 分钟；重新加载或重新登录获取新签名。匿名或非本人访问应失败。
- **CI integration 失败**：先读上传的 `playwright-evidence` 与 `/tmp/inkglow-functions.log`。若本地 Edge 预检超时，核对 `functions serve` 与 `supabase start` 的网关端口及 `SUPABASE_URL` 在 Edge 容器内的可达性；若数据库/竞争脚本失败，保留失败输出。不要在失败时跳过迁移测试、Edge、积分竞争或 axe 后发布。

## 8. 启用真实生图前的运营闸门（第一版未勾选）

- [ ] 取得可用服务、预算与正式密钥；在服务端机密中配置地址、模型和密钥，确认从未进入 `VITE_*`、Git 或日志。
- [ ] 实现并审查真实 `ImageProvider`，验证目标比例到服务尺寸的映射、最终文件宽高、MIME、返回大小与超时。
- [ ] 用真实服务测量耗时；若 Edge Function 无法可靠等待，先加入队列/定时处理器接管 `pending` 任务与租约恢复，再开放调用。
- [ ] 关闭匿名批量领积分路径：增加邮箱验证或可靠人机验证，并为注册与生成配置速率/预算限制。
- [ ] 用受控调用验证成功扣 1、失败退 1、重试不重复扣退，记录真实调用成本；替换演示标识与默认假图。
- [ ] 完成隐私、数据保留、下载与可接受使用政策；经负责人明确批准后才把 `IMAGE_PROVIDER` 从 `mock` 切换到真实适配器。

以上闸门完成前，生产始终保持 `IMAGE_PROVIDER=mock`，不配置真实生图密钥。
