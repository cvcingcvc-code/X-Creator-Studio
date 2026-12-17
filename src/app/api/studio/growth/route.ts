import { NextRequest, NextResponse } from 'next/server';
import { enforceApiGuard } from '@/lib/security/api-guard';
import {
  GrowthMetricKey,
  GrowthPlaybookService,
  OperationModeType
} from '@/lib/studio/growth-playbook.service';

export async function GET(req: NextRequest) {
  const blocked = enforceApiGuard(req, { passcodeOnly: true });
  if (blocked) return blocked;

  const { searchParams } = new URL(req.url);
  const handle = searchParams.get('handle') || '@creator';

  const mode = GrowthPlaybookService.getOperationMode(handle);
  const daily = GrowthPlaybookService.getDailyGrowth(handle);
  const targets = GrowthPlaybookService.listReplyTargets(handle);
  const metrics = GrowthPlaybookService.listDailyMetrics(handle, 30);
  const review = GrowthPlaybookService.getReviewSummary(handle);

  return NextResponse.json({ daily, targets, mode, metrics, review });
}

export async function POST(req: NextRequest) {
  const blocked = enforceApiGuard(req);
  if (blocked) return blocked;

  try {
    const body = await req.json();
    const creatorHandle = body.creatorHandle || '@creator';
    const action = body.action as 'checkin' | 'add_target' | 'set_mode' | 'save_metrics';

    if (action === 'checkin') {
      const metric = body.metric as GrowthMetricKey;
      const delta = Number(body.delta ?? 1);
      if (
        !['mainPosts', 'valueReplies', 'xhsRepurposed', 'wechatPublished', 'unfollowed'].includes(
          metric
        )
      ) {
        return NextResponse.json({ error: '无效的打卡指标' }, { status: 400 });
      }
      const daily = GrowthPlaybookService.adjustDailyMetric(creatorHandle, metric, delta);
      return NextResponse.json({ success: true, daily });
    }

    if (action === 'add_target') {
      const targetHandle = String(body.targetHandle || '').trim();
      const note = String(body.note || '').trim();
      const target = GrowthPlaybookService.addReplyTarget(creatorHandle, targetHandle, note);
      const targets = GrowthPlaybookService.listReplyTargets(creatorHandle);
      return NextResponse.json({ success: true, target, targets });
    }

    if (action === 'set_mode') {
      const mode = body.mode as OperationModeType;
      if (!['steady', 'sprint', 'custom'].includes(mode)) {
        return NextResponse.json({ error: '无效的运营档位模式' }, { status: 400 });
      }
      const savedMode = GrowthPlaybookService.saveOperationMode(creatorHandle, {
        mode,
        mainPostTarget: body.mainPostTarget,
        interactionTarget: body.interactionTarget,
        cooldownHours: body.cooldownHours,
        experimentStartDate: body.experimentStartDate,
        experimentDays: body.experimentDays
      });
      const daily = GrowthPlaybookService.getDailyGrowth(creatorHandle);
      return NextResponse.json({ success: true, mode: savedMode, daily });
    }

    if (action === 'save_metrics') {
      const log = GrowthPlaybookService.upsertDailyMetrics(creatorHandle, body.metrics || body);
      const metrics = GrowthPlaybookService.listDailyMetrics(creatorHandle, 30);
      const review = GrowthPlaybookService.getReviewSummary(creatorHandle);
      return NextResponse.json({ success: true, log, metrics, review });
    }

    return NextResponse.json({ error: '不支持的 action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || '操作失败' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const blocked = enforceApiGuard(req);
  if (blocked) return blocked;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: '缺少目标 id' }, { status: 400 });
  }

  const deleted = GrowthPlaybookService.removeReplyTarget(id);
  return NextResponse.json({ success: deleted });
}
