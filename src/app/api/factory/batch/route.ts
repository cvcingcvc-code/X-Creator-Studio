import { NextRequest, NextResponse } from 'next/server';
import { CreationFactoryService } from '@/lib/factory/creation-factory.service';
import { getDb, getPersistenceStatus } from '@/lib/db/client';
import { enforceApiGuard } from '@/lib/security/api-guard';
import { BatchCount, FactoryPlatformMode } from '@/types';

export async function GET(req: NextRequest) {
  const blocked = enforceApiGuard(req, { passcodeOnly: true });
  if (blocked) return blocked;

  const { searchParams } = new URL(req.url);
  const handle = searchParams.get('handle') || '@creator';

  const db = getDb();
  const batches = db.prepare(`
    SELECT * FROM creation_batches WHERE creator_handle = ? ORDER BY created_at DESC LIMIT 20
  `).all(handle) as any[];

  return NextResponse.json({
    batches,
    runtime: CreationFactoryService.getModelRuntimeStatus(),
    persistence: getPersistenceStatus()
  });
}

export async function POST(req: NextRequest) {
  const authBlocked = enforceApiGuard(req, { passcodeOnly: true });
  if (authBlocked) return authBlocked;

  try {
    const body = await req.json();
    const creatorHandle = body.creatorHandle || '@creator';
    const count = (body.count || 5) as BatchCount;
    const customTopic = body.customTopic;
    const platformMode = (['x', 'xiaohongshu', 'wechat', 'tri_platform'].includes(body.platformMode)
      ? body.platformMode
      : 'x') as FactoryPlatformMode;

    if (![1, 5, 10, 20].includes(count)) {
      return NextResponse.json({ error: '生成批次数量仅支持 1、5、10 或 20 组' }, { status: 400 });
    }

    const blocked = enforceApiGuard(req, {
      isAiGeneration: true,
      requestedItemCount: count
    });
    if (blocked) return blocked;

    const batch = await CreationFactoryService.startBatchCreation({
      creatorHandle,
      count,
      customTopic,
      platformMode,
      textModel: body.textModel,
      imageModel: body.imageModel
    });

    return NextResponse.json({ success: true, batch });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
