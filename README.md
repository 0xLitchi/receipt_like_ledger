# 小票记账本 (Receipt Like Ledger)

个人/情侣自用的复古桌面风格记账本（Mac OS 8/9 Platinum Desktop 风格），支持多账本、账本间转账、标签聚合规则配置以及 iOS Scriptable 桌面小组件远程托管。后端基于 Cloudflare Pages Functions + D1 数据库。

## 技术栈

- 前端：React 19 + TypeScript + Vite 8 + 自定义 Platinum Desktop CSS（全站 Fusion Pixel 12px 像素字体）
- 路由与数据：react-router-dom（`/` 账本页、`/admin` 后台，按需加载）、@tanstack/react-query（缓存 / 失效 / 重试）
- 后端：Cloudflare Pages Functions（`functions/api/`）+ D1（`wrangler.toml`）
- iOS 小组件：Scriptable 远程加载器（`scriptable-widget/ledger_widget_loader.js`）+ 托管渲染脚本（`scriptable-widget/ledger_widget.js`）
- 质量：oxlint、vitest、双份 tsconfig 类型检查（`src` 与 `functions`）

### 目录结构

```text
src/
  App.tsx             入口（装配 QueryClientProvider 与路由）
  routes/             LedgerPage（账本）/ AdminPage（后台，按需加载）
  features/
    ledger/           派生数据（筛选、分类统计、标签别名与汇总层级）
    admin/            交易表单校验与三态类型逻辑
    widget/           浏览器端 1:1 Scriptable 仿真引擎与预览组件
  components/
    Platinum/         Platinum Desktop 桌面窗口与账本主视图
    Admin/            管理后台（数据维护 / 标签管理 / iOS Widget / 日志）
  lib/                api-client（统一 fetch/鉴权）、queries（React Query hooks）
  utils/              formatters、parser（含单测）
functions/api/        Cloudflare Pages Functions 接口（transactions / settings / logs / api-logs / auth）
scriptable-widget/    iOS Scriptable 远程加载器与组件主脚本（构建时随 dist 发布）
vite.plugins/         本地 MOCK_API 插件与 Scriptable 脚本静态托管插件
db/                   生产与测试环境 D1 建表 / 种子 SQL
```

## 核心功能

### 1. 账本展示页（`/`）
- **Platinum Desktop 复古桌面界面**：双栏工作区布局、自适应列宽账单明细、Fusion Pixel 12px 像素字体
- **多维度筛选**：合并年月下拉筛选、多账本（`ledger`）筛选、点击分类汇总柱状图联动过滤明细（再点一次取消）；筛选条件仅保存在内存中，地址栏保持干净
- **账本间转账支持**：支持 `normal`（收支）与 `transfer`（账本间转账）类型，明细按转出/转入账本拆行展示且不重复计入收支汇总
- **权限与脱敏**：未登录访问时金额与标题自动脱敏；管理员登录后展示明文，支持外部调用方通过 `Authorization: Bearer ACCESS_TOKEN` 写入账目

### 2. 管理员后台（`/admin` 或按 `.` 键呼出）
- **Data（数据维护）**：增删改查、支出/收入/转账三态录入弹窗、标准 CSV 批量导入（内置三类示例）与导出预览二次确认、自适应视口数据表
- **Tags（标签管理）**：
  - **标签显示转换**：重写汇总标签的前端展示名（如将 `杂项/麻将` 显示为 `麻将`）；汇总分组严格依据原始标签执行不合并，前后端双重校验显示名全局唯一
  - **汇总层级配置**：按一级分类独立切换「按一级 / 按二级」汇总（默认仅 `杂项` 按二级分类汇总）
- **iOS Widget（桌面组件配置与 1:1 实时预览）**：
  - 4 套视觉主题下拉切换：`轻灰便当卡片（Soft Bento）`、`暖纸极简账本（Warm Paper）`、`复古 LCD 掌机（Retro LCD）`、`经典 Platinum 窗口（Classic Platinum）`
  - **分布局字号控制**：支持按 `Small (2×2)` 与 `Medium (2×2 ~ 2×5)` 共 5 种布局分别独立微调标签字号与金额字号（`0.5pt` 步进）
  - **1:1 Scriptable 仿真引擎**：后台直接执行真实 `ledger_widget.js` 与 `@3x` Canvas `DrawContext`，支持切换模拟机型（含 iOS 大图标模式）与壁纸实时还原手机端渲染效果
- **Log / Req Log / General**：变更审计日志、外部 API 请求日志与通用设置

### 3. iOS Scriptable 桌面小组件（`scriptable-widget/`）
- **一次粘贴、自动更新**：在手机端 Scriptable 中仅需复制粘贴一次 `scriptable-widget/ledger_widget_loader.js` 并填写顶部独立 `const` 常量（`BASE_URL`、鉴权 token 等）；后续部署 Cloudflare Pages 后，loader 会自动拉取 `/scriptable-widget/ledger_widget.js` 最新版本并本地缓存（断网自动回退）
- **双尺寸自适应**：
  - **Small（2×2）**：单分类当月净额卡片（带正负号 + 上月差值对比）。同一份 loader 可在桌面添加多个小组件，长按「编辑小组件 → Parameter」填写不同分类名（如 `餐饮`、`餐饮,咖啡` 或 `category=杂项/麻将;theme=paper`）即可复用
  - **Medium（4×2）**：当月全部分类汇总两列表格，按标签数量动态适配 `2×2` ~ `2×5` 弹性居中网格，按金额绝对值从大到小、从左到右排列，自动同步后台标签别名与汇总层级
- **远程主题与字体**：loader 默认 `const THEME = 'AUTO'`、`const FAMILY = 'AUTO'`，自动跟随后台「iOS Widget」的主题与字号设置；默认使用 iOS 原生免安装 `DINAlternate-Bold` 数字 + 苹方中文
- **预览与交互**：在 Scriptable App 内直接点运行时弹出 Small / Medium 尺寸选择菜单；已移除点击小组件跳转 Web 页面的逻辑（如需点击完全无动作，可在桌面「编辑小组件 → 交互时」选择 `打开 URL` 并将 URL 留空）

## 本地开发

```bash
npm install
npm run dev              # 启动 Vite 开发服务器
MOCK_API=1 npm run dev   # 纯前端预览：使用内置 mock 数据，无需 wrangler/D1
npm run lint             # oxlint 静态检查
npm test                 # vitest 单元测试
npm run build            # 前端构建 + functions 类型检查 + 同步产出 scriptable-widget
```

后端 API 依赖 D1 与环境变量，可复制 `.dev.vars.example` 为 `.dev.vars` 后使用 `wrangler` 在本地联调：

```bash
cp .dev.vars.example .dev.vars
wrangler pages dev ./dist
```

## 环境变量（Cloudflare 控制台或 `wrangler.toml` 的 `[vars]`）

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `ADMIN_PASSWORD` | 是 | 管理员密码。登录成功后服务端签发 7 天有效的会话 token，密码本身不落前端存储 |
| `ACCESS_TOKEN` | 否 | 外部 API 的 `Authorization: Bearer <token>` 密钥。配置后，未登录 GET 返回脱敏数据（金额 0、标题 `***`） |
| `ALLOWED_ORIGINS` | 否 | 逗号分隔的跨域白名单（如 `https://my-site.pages.dev`）。不配置则拒绝一切跨域请求，同源访问不受影响 |
| `DEFAULT_LEDGER_TITLE` | 否 | 账本显示名（见 `wrangler.toml`） |
| `DB_TABLE_PREFIX` | 否 | D1 表名前缀。生产留空，Preview/本地测试环境设为 `test_` 实现数据隔离 |

> 安全说明：请务必在 Cloudflare 控制台为 Pages 配置 `ADMIN_PASSWORD` 与 `ALLOWED_ORIGINS`，不要提交到仓库。

## 数据库初始化

首次部署需创建 D1 数据库并执行建表/种子数据：

```bash
npx wrangler d1 create receipt_ledger_db
# 将返回的 database_id 填入 wrangler.toml
npx wrangler d1 execute receipt_ledger_db --remote --file=db/schema.sql
npx wrangler d1 execute receipt_ledger_db --remote --file=db/seed.sql
```

预览/测试表隔离（`test_*`）可使用内置脚本快速初始化：

```bash
npm run db:init:test       # 远程初始化 test_* 表
npm run db:seed:test       # 远程灌入测试数据
npm run db:init:test:local # 本地初始化 test_* 表
npm run db:seed:test:local # 本地灌入测试数据
```

核心数据表包括 `transactions`（含 `ledger` / `tx_type` / `to_ledger`）、`activity_logs`（变更审计日志）、`api_request_logs`（API 调用日志）、`admin_sessions`（管理员会话表）与 `app_settings`（全局设置，持久化 `tag_config` 与 `widget_config`）。API 运行时也会幂等建表与补列。

## API 摘要

所有写接口及日志接口需携带管理员凭证（推荐 `X-Admin-Token` 会话头；兼容 `X-Admin-Password` 或 `admin_password` query）。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/transactions` | 读取全部交易，同时附带 `tagConfig` 与 `widgetConfig`；未授权时脱敏 |
| POST | `/api/transactions` | 追加一条或多条交易（支持简写 `desc/amt/tag`、`type "分类/子分类"` 与转账字段） |
| PUT | `/api/transactions/:id` | 更新单条交易 |
| DELETE | `/api/transactions/:id` | 删除单条交易 |
| GET | `/api/settings` | 读取全局配置（`theme_style`、`tag_config`、`widget_config`） |
| PUT | `/api/settings` | 更新全局配置（需管理员，保存 `tag_config` 时校验别名唯一性） |
| GET | `/api/logs` | 读取最近 200 条变更审计日志（需管理员） |
| GET | `/api/api-logs` | 读取最近 200 条外部 API 请求日志（需管理员） |
| POST | `/api/auth/verify` | 密码换会话 token：`{ "password": "..." }` → `{ "success": true, "token": "sess_..." }` |
| POST | `/api/auth/logout` | 注销会话（需 `X-Admin-Token`） |

## 测试与验证

- 自动化测试：`npm test`（覆盖 `functions/api/_shared.test.ts`、`src/features/ledger/`、`src/features/admin/`、`src/features/widget/scriptable-simulator.test.ts`、`src/utils/`、`vite.plugins/scriptable-widget.test.ts`）
- 静态检查与构建：`npm run lint` && `npm run build`
- 手动冒烟清单：
  1. 未登录 GET `/api/transactions`：金额为 0、标题为 `***`、`hasFullAccess: false`
  2. `POST /api/auth/verify` 换 token 后带 `X-Admin-Token` 请求：返回明文
  3. 无凭证 POST/PUT/DELETE：返回 401
  4. 管理员操作后 `GET /api/logs` 出现对应 `create/update/delete` 记录
