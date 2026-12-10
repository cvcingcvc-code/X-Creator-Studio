# AGENTS.md — X-Creator-Studio 人机协作与 AI 操作手册

本文件面向所有协作 AI Agent（Antigravity、Claude Code、Codex、Cursor 等）与人类开发者，说明如何安全、高效地**共同使用与迭代** `X-Creator-Studio`。

---

## 1. 项目定位与双入口（人 + AI 共用）

- **人类入口（可视化网页 UI）**：
  - 线上正式地址：`https://x-creator-studio.netlify.app`
  - 本地启动：双击 `start-local.bat` 或运行 `npm run dev` 后访问 `http://localhost:3000`
- **AI Agent 入口（结构化 API + 统一 CLI）**：
  - 自发现能力清单：`GET /api/agent/manifest`
  - 统一命令行工具：`npm run studio -- <subcommand>`（源码在 `scripts/studio-cli.mjs`）
  - 环境变量切换目标：
    - `STUDIO_BASE_URL`：指向 `http://localhost:3000`（本地持久化库）或 `https://x-creator-studio.netlify.app`（线上）
    - `STUDIO_ACCESS_PASSCODE`：若服务端配置了访问口令，通过 `x-studio-passcode` 或 `Authorization: Bearer <passcode>` 携带
    - `STUDIO_HANDLE`：创作者账号标识（默认 `@creator`）

### 常用人机协作命令示例

```bash
# 查看工作台能力清单与运行状态
npm run studio -- manifest --base-url https://x-creator-studio.netlify.app

# 查看今日创作台摘要与每日增长打卡进度
npm run studio -- status --base-url https://x-creator-studio.netlify.app

# AI 帮用户导入热点到工作台（用户打开网页立即可见）
npm run studio -- import-hotspot --text "热点内容..." --source "AI 情报雷达"

# 免 API Key 生成融合历史风格与防重约束的专属 Prompt
npm run studio -- prompt --text "大 V 原帖或热点..." --goal reply_value

# 直接生成风格草稿并写入待发文案池
npm run studio -- generate --text "热点主题..." --goal exposure --count 3

# 对任意草稿执行原创性 + 合规双重体检
npm run studio -- audit --text "待发布的 X 文案..."

# 跑真实联网情报雷达
npm run studio -- search --q "AI agent open source" --limit 10
```

---

## 2. 技术栈与目录结构

- **框架**：Next.js 15 (App Router) + React 19 + TypeScript 5.8 + Tailwind CSS 4
- **数据库**：Node.js 22+ 原生 `node:sqlite`（本地持久化于 `./data/x-creator.db`，Netlify Serverless 自动回退至 `/tmp/x-creator.db`）
- **部署**：Netlify（通过 `netlify.toml` + `@netlify/plugin-nextjs`）
- **关键目录**：
  - `src/app/api/**`：全部 REST API 路由（均经 `enforceApiGuard` 统一保护）
  - `src/lib/db/`：SQLite 初始化、Schema 与基础合规规则种子
  - `src/lib/security/`：口令校验、滑动窗口限流、每日 AI 预算熔断、URL/CSV 安全清洗
  - `src/lib/studio/`：今日创作台、增长作战清单、发帖节奏护栏、免 Key Prompt 桥接
  - `src/lib/factory/`：批量图文工厂
  - `src/lib/knowledge/`：长期个人知识库导入与知识图谱
  - `src/lib/originality/`：SHA-256 / SimHash / 感知图片 dHash 查重
  - `src/lib/compliance/`：法律与 X 平台规则合规引擎
  - `scripts/studio-cli.mjs`：人机共用 CLI 客户端
  - `tests/`：Vitest 单元测试套件

---

## 3. 工程质量与发布命令

每次修改代码后，AI 必须依次验证：

```bash
npm run typecheck   # TypeScript 类型检查
npm run test        # 运行全部 Vitest 单元测试
npm run build       # Next.js 生产构建验证
```

---

## 4. 不可触碰的安全与产品红线

1. **严禁提交隐私与敏感文件**：绝不提交 `.env*`（除 `.env.example`）、`data/*.db*`、`.netlify/`。
2. **零虚构数据 / 零假图**：未配置真实搜索、文本或生图 API Key 时必须诚实提示状态，绝不伪造互动指标或占位假图。
3. **所有 API 必须接入鉴权护栏**：新增或修改任何 `src/app/api/**/route.ts` 时，必须在读取 body 之前先执行 `enforceApiGuard`（写接口与 AI 生成接口按需加限流与配额熔断）。
4. **严禁绕过人工确认自动发帖**：AI 可以收集热点、起草文案、做原创与合规体检并写入待发文案池，但最终发布到 X 必须由人类复核确认。
5. **分支规范**：只维护干净的 `main` 主分支，临时功能分支合并后及时清理。
