import { NextRequest, NextResponse } from 'next/server';
import { enforceApiGuard } from '@/lib/security/api-guard';
import { getPersistenceStatus } from '@/lib/db/client';
import { CreationFactoryService } from '@/lib/factory/creation-factory.service';

/**
 * 面向 AI Agent 与自动化工具的自描述能力清单接口。
 * 让外部 AI 助手在访问项目时即可发现全部可用 API、参数契约与当前运行状态。
 */
export async function GET(req: NextRequest) {
  const blocked = enforceApiGuard(req, { passcodeOnly: true });
  if (blocked) return blocked;

  const runtime = CreationFactoryService.getModelRuntimeStatus();
  const persistence = getPersistenceStatus();
  const passcodeEnabled = Boolean(
    (process.env.STUDIO_ACCESS_PASSCODE || process.env.AI_ACCESS_PASSCODE || '').trim()
  );

  return NextResponse.json({
    name: 'X-Creator-Studio',
    version: '2.1.0',
    description:
      '面向 X (Twitter) + 小红书 + 微信公众号三平台同步运营的智能创作者工作台，支持人类通过网页 UI 可视化操作，也支持 AI Agent 通过 REST API 或 CLI 直接读写协作。',
    platforms: ['x', 'xiaohongshu', 'wechat'],
    auth: {
      passcodeEnabled,
      headers: ['x-studio-passcode', 'Authorization: Bearer <STUDIO_ACCESS_PASSCODE>']
    },
    runtime: {
      textApiConfigured: runtime.textApiConfigured,
      textModel: runtime.textModel,
      imageApiConfigured: runtime.imageApiConfigured,
      imageModel: runtime.imageModel
    },
    persistence,
    cli: {
      command: 'npm run studio -- <subcommand>',
      envVars: ['STUDIO_BASE_URL', 'STUDIO_ACCESS_PASSCODE', 'STUDIO_HANDLE'],
      subcommands: ['manifest', 'status', 'import-hotspot', 'prompt', 'generate', 'audit', 'search']
    },
    endpoints: [
      {
        id: 'agent.manifest',
        method: 'GET',
        path: '/api/agent/manifest',
        summary: '获取当前工作台的能力清单、模型状态与持久化状态'
      },
      {
        id: 'studio.hotspots.list',
        method: 'GET',
        path: '/api/studio/hotspots?handle=@creator',
        summary: '获取已导入热点列表与今日创作台摘要'
      },
      {
        id: 'studio.hotspots.import',
        method: 'POST',
        path: '/api/studio/hotspots',
        summary: '导入一条或多条热点（支持自动 SHA-256 去重）',
        body: { creatorHandle: '@creator', rawText: 'string (required)', sourceNote: 'string (optional)' }
      },
      {
        id: 'studio.prompt.build',
        method: 'POST',
        path: '/api/studio/prompt',
        summary: '免 API Key 生成融合历史风格、防重约束与三平台/单平台目标公式的专属 Prompt',
        body: {
          creatorHandle: '@creator',
          hotspotText: 'string (required)',
          hotspotTitle: 'string (optional)',
          targetPlatform: 'x | xiaohongshu | wechat (optional)',
          goalType: 'tri_platform_sync | exposure | engagement | reply_value | app_validation | xhs_repurpose | wechat_deep | custom',
          goalDetail: 'string (optional)'
        }
      },
      {
        id: 'studio.drafts.generate',
        method: 'POST',
        path: '/api/studio/generate',
        summary: '基于热点与目标直接生成多条风格草稿或三平台一源多发同步稿并写入待发文案池',
        body: {
          creatorHandle: '@creator',
          hotspotText: 'string (required unless hotspotId provided)',
          targetPlatform: 'x | xiaohongshu | wechat (optional)',
          goalType: 'tri_platform_sync | exposure | engagement | reply_value | app_validation | xhs_repurpose | wechat_deep | custom',
          count: 'number (1-5; tri_platform_sync 固定产出 X/小红书/公众号 3 篇)'
        }
      },
      {
        id: 'studio.drafts.list',
        method: 'GET',
        path: '/api/studio/drafts?handle=@creator&platform=x|xiaohongshu|wechat',
        summary: '查看待发文案池与已发布防重记录（支持按平台筛选）'
      },
      {
        id: 'studio.growth.status',
        method: 'GET',
        path: '/api/studio/growth?handle=@creator',
        summary: '查看每日增长作战清单、发帖节奏护栏与大 V 抢评雷达名单'
      },
      {
        id: 'originality.audit',
        method: 'POST',
        path: '/api/originality/audit',
        summary: '对草稿执行 SHA-256 / SimHash / 语义骨架多层原创性检测',
        body: { creatorHandle: '@creator', text: 'string (required)' }
      },
      {
        id: 'compliance.audit',
        method: 'POST',
        path: '/api/compliance/audit',
        summary: '对草稿执行 X 平台规则与法律合规检测（PASS / FLAGGED / BLOCKED）',
        body: { creatorHandle: '@creator', text: 'string (required)' }
      },
      {
        id: 'search.live',
        method: 'GET',
        path: '/api/search/live?q=AI+agent&limit=10',
        summary: '运行真实联网情报雷达（GitHub / Hacker News / 官方 RSS / 扩展搜索）'
      },
      {
        id: 'knowledge.posts.list',
        method: 'GET',
        path: '/api/knowledge/posts?handle=@creator',
        summary: '查询长期个人创作知识库中的历史帖子'
      },
      {
        id: 'knowledge.graph',
        method: 'GET',
        path: '/api/knowledge/graph?handle=@creator',
        summary: '获取个人知识图谱、主题占比与内容盲区建议'
      }
    ],
    recommendedWorkflowForAgents: [
      '1. 先调用 GET /api/agent/manifest 或 GET /api/studio/growth 了解今日节奏与当前配置。',
      '2. 使用 GET /api/search/live 收集真实素材，或通过 POST /api/studio/hotspots 写入热点。',
      '3. 若服务端已配置文本模型则调用 POST /api/studio/generate；若免 Key 则调用 POST /api/studio/prompt 获取专属 Prompt 自行起草。',
      '4. 发布前调用 POST /api/originality/audit 与 POST /api/compliance/audit 双重体检，严禁自动发帖，交由人类在网页 UI 最终确认。'
    ]
  });
}
