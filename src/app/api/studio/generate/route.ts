import { NextRequest, NextResponse } from 'next/server';
import { StudioDeskService } from '@/lib/studio/studio-desk.service';
import { enforceApiGuard } from '@/lib/security/api-guard';
import { StudioGoalType } from '@/types';

export async function POST(req: NextRequest) {
  const authBlocked = enforceApiGuard(req, { passcodeOnly: true });
  if (authBlocked) return authBlocked;

  try {
    const body = await req.json();
    const count = Math.min(Math.max(Number(body.count || 3), 1), 5);

    const blocked = enforceApiGuard(req, {
      isAiGeneration: true,
      requestedItemCount: count
    });
    if (blocked) return blocked;

    const creatorHandle = body.creatorHandle || '@creator';
    const goalType = ([
      'engagement',
      'exposure',
      'reply_value',
      'app_validation',
      'xhs_repurpose',
      'custom'
    ].includes(body.goalType)
      ? body.goalType
      : 'engagement') as StudioGoalType;

    const result = await StudioDeskService.generateDrafts({
      creatorHandle,
      hotspotId: body.hotspotId,
      hotspotText: body.hotspotText,
      hotspotTitle: body.hotspotTitle,
      goalType,
      goalDetail: body.goalDetail,
      count
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || '生成文案失败' }, { status: 400 });
  }
}
