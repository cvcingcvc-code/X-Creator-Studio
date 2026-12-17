import { NextRequest, NextResponse } from 'next/server';
import { enforceApiGuard } from '@/lib/security/api-guard';
import { StudioDeskService } from '@/lib/studio/studio-desk.service';
import { PlatformId, StudioGoalType } from '@/types';

const VALID_GOALS: StudioGoalType[] = [
  'engagement',
  'exposure',
  'reply_value',
  'app_validation',
  'xhs_repurpose',
  'wechat_deep',
  'tri_platform_sync',
  'custom'
];

/**
 * 无需任何 API Key 即可一键生成融合历史风格样本 + 防重摘要 + 三平台/单平台目标公式的专属 Prompt，
 * 方便创作者直接复制到 ChatGPT / Claude / Grok 网页版出稿。
 */
export async function POST(req: NextRequest) {
  const blocked = enforceApiGuard(req);
  if (blocked) return blocked;

  try {
    const body = await req.json();
    const creatorHandle = body.creatorHandle || '@creator';
    const hotspotContent = String(body.hotspotText || '').trim();
    const hotspotTitle = String(body.hotspotTitle || '').trim();
    if (!hotspotContent) {
      return NextResponse.json({ error: '请先选中一条热点或输入大 V 原帖/想法' }, { status: 400 });
    }

    const goalType = (VALID_GOALS.includes(body.goalType)
      ? body.goalType
      : 'exposure') as StudioGoalType;
    const targetPlatform = ['x', 'xiaohongshu', 'wechat'].includes(body.targetPlatform)
      ? (body.targetPlatform as PlatformId)
      : undefined;

    const prompt = StudioDeskService.buildGptBridgePrompt({
      creatorHandle,
      hotspotTitle: hotspotTitle || hotspotContent.split(/\r?\n/)[0].slice(0, 50),
      hotspotContent,
      targetPlatform,
      goalType,
      goalDetail: String(body.goalDetail || '').trim()
    });

    return NextResponse.json({ success: true, prompt });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || '生成专属 Prompt 失败' }, { status: 400 });
  }
}
