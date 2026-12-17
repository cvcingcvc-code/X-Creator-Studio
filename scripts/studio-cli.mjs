#!/usr/bin/env node
/**
 * X-Creator-Studio 人机共用命令行客户端（Human & AI Agent CLI）
 *
 * 既可对接本地服务（默认 http://localhost:3000），也可对接线上站点（如 https://x-creator-studio.netlify.app）。
 *
 * 用法示例：
 *   npm run studio -- manifest
 *   npm run studio -- status --base-url https://x-creator-studio.netlify.app
 *   npm run studio -- import-hotspot --text "OpenAI 发布新模型..." --source "AI 助手收集"
 *   npm run studio -- prompt --text "某大 V 讨论 Agent 架构..." --goal reply_value
 *   npm run studio -- generate --text "AI 独立开发如何冷启动" --goal exposure --count 3
 *   npm run studio -- audit --text "待检测的 X 文案内容"
 *   npm run studio -- search --q "AI agent open source" --limit 5
 */

const args = process.argv.slice(2);
const command = args[0];

function parseFlags(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    }
  }
  return flags;
}

const flags = parseFlags(args.slice(1));
const baseUrl = String(flags['base-url'] || process.env.STUDIO_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const passcode = String(flags.passcode || process.env.STUDIO_ACCESS_PASSCODE || '').trim();
const handle = String(flags.handle || process.env.STUDIO_HANDLE || '@creator').trim();

function printUsage() {
  console.log(`X-Creator-Studio CLI (人机共用客户端)

全局选项：
  --base-url <url>      目标地址（默认读取 STUDIO_BASE_URL，否则 http://localhost:3000）
  --passcode <secret>   访问口令（默认读取 STUDIO_ACCESS_PASSCODE）
  --handle <@handle>    创作者账号标识（默认 @creator）

可用子命令：
  manifest                                     获取服务端能力清单与运行状态
  status                                       查看今日创作台摘要与每日增长进度
  import-hotspot --text "..." [--source "..."] 导入热点到工作台
  prompt --text "..." [--goal tri_platform_sync|exposure|xhs_repurpose|wechat_deep] [--platform x|xiaohongshu|wechat]
  generate --text "..." [--goal tri_platform_sync|exposure|xhs_repurpose|wechat_deep] [--platform x|xiaohongshu|wechat] [--count 3]
  audit --text "..."                           同时执行原创性检测 + 合规引擎体检
  search --q "..." [--limit 10]                运行真实联网情报雷达
`);
}

async function apiRequest(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  if (passcode) {
    headers['x-studio-passcode'] = passcode;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers
  });

  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    console.error(JSON.stringify({ ok: false, status: res.status, url: `${baseUrl}${path}`, error: data }, null, 2));
    process.exit(1);
  }
  return data;
}

async function main() {
  if (!command || command === 'help' || command === '--help' || command === '-h') {
    printUsage();
    return;
  }

  switch (command) {
    case 'manifest': {
      const data = await apiRequest('/api/agent/manifest');
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    case 'status': {
      const encoded = encodeURIComponent(handle);
      const [hotspotsRes, growthRes, draftsRes] = await Promise.all([
        apiRequest(`/api/studio/hotspots?handle=${encoded}`),
        apiRequest(`/api/studio/growth?handle=${encoded}`),
        apiRequest(`/api/studio/drafts?handle=${encoded}`)
      ]);
      console.log(
        JSON.stringify(
          {
            baseUrl,
            handle,
            summary: hotspotsRes.summary,
            hotspotsCount: Array.isArray(hotspotsRes.hotspots) ? hotspotsRes.hotspots.length : 0,
            draftsCount: Array.isArray(draftsRes.drafts) ? draftsRes.drafts.length : 0,
            growth: growthRes
          },
          null,
          2
        )
      );
      return;
    }

    case 'import-hotspot': {
      const rawText = String(flags.text || '').trim();
      if (!rawText) {
        console.error('缺少必需参数：--text "<热点内容>"');
        process.exit(1);
      }
      const data = await apiRequest('/api/studio/hotspots', {
        method: 'POST',
        body: JSON.stringify({
          creatorHandle: handle,
          rawText,
          sourceNote: String(flags.source || 'AI/CLI 导入')
        })
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    case 'prompt': {
      const hotspotText = String(flags.text || '').trim();
      if (!hotspotText) {
        console.error('缺少必需参数：--text "<热点或大V原帖>"');
        process.exit(1);
      }
      const data = await apiRequest('/api/studio/prompt', {
        method: 'POST',
        body: JSON.stringify({
          creatorHandle: handle,
          hotspotText,
          hotspotTitle: flags.title ? String(flags.title) : undefined,
          targetPlatform: flags.platform ? String(flags.platform) : undefined,
          goalType: String(flags.goal || 'exposure'),
          goalDetail: flags.detail ? String(flags.detail) : ''
        })
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    case 'generate': {
      const hotspotText = String(flags.text || '').trim();
      if (!hotspotText) {
        console.error('缺少必需参数：--text "<热点或选题>"');
        process.exit(1);
      }
      const data = await apiRequest('/api/studio/generate', {
        method: 'POST',
        body: JSON.stringify({
          creatorHandle: handle,
          hotspotText,
          hotspotTitle: flags.title ? String(flags.title) : undefined,
          targetPlatform: flags.platform ? String(flags.platform) : undefined,
          goalType: String(flags.goal || 'exposure'),
          goalDetail: flags.detail ? String(flags.detail) : '',
          count: Number(flags.count || 3)
        })
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    case 'audit': {
      const text = String(flags.text || '').trim();
      if (!text) {
        console.error('缺少必需参数：--text "<待检测文案>"');
        process.exit(1);
      }
      const [originality, compliance] = await Promise.all([
        apiRequest('/api/originality/audit', {
          method: 'POST',
          body: JSON.stringify({ creatorHandle: handle, text })
        }),
        apiRequest('/api/compliance/audit', {
          method: 'POST',
          body: JSON.stringify({ creatorHandle: handle, text })
        })
      ]);
      console.log(JSON.stringify({ originality: originality.result, compliance: compliance.result }, null, 2));
      return;
    }

    case 'search': {
      const q = encodeURIComponent(String(flags.q || 'AI agent open source'));
      const limit = Number(flags.limit || 10);
      const data = await apiRequest(`/api/search/live?q=${q}&limit=${limit}`);
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    default:
      console.error(`未知子命令：${command}`);
      printUsage();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
