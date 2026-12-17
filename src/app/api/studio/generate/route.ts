import { NextRequest, NextResponse } from 'next/server';
import { StudioDeskService } from '@/lib/studio/studio-desk.service';
import { enforceApiGuard } from '@/lib/security/api-guard';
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

export async function POST(req: NextRequest) {
  const authBlocked = enforceApiGuard(req, { passcodeOnly: true });
  if (authBlocked) return authBlocked;

  try {
    const body = await req.json();
    const goalType = (VALID_GOALS.includes(body.goalType)
      ? body.goalType
      : 'engagement') as StudioGoalType;
    const count = goalType === 'tri_platform_sync' ? 3 : Math.min(Math.max(Number(body.count || 3), 1), 5);

    const blocked = enforceApiGuard(req, {
      isAiGeneration: true,
      requestedItemCount: count
    });
    if (blocked) return blocked;

    const creatorHandle = body.creatorHandle || '@creator';
    const targetPlatform = ['x', 'xiaohongshu', 'wechat'].includes(body.targetPlatform)
      ? (body.targetPlatform as PlatformId)
      : undefined;

    const result = await StudioDeskService.generateDrafts({
      creatorHandle,
      hotspotId: body.hotspotId,
      hotspotText: body.hotspotText,
      hotspotTitle: body.hotspotTitle,
      targetPlatform,
      goalType,
      goalDetail: body.goalDetail,
      count
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || '生成文案失败' }, { status: 400 });
  }
}
