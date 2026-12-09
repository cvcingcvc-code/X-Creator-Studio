import { NextRequest, NextResponse } from 'next/server';
import { SearchOrchestratorService } from '@/lib/search/search-orchestrator.service';
import { enforceApiGuard } from '@/lib/security/api-guard';

export async function GET(req: NextRequest) {
  const blocked = enforceApiGuard(req);
  if (blocked) return blocked;

  const { searchParams } = new URL(req.url);
  const query = searchParams.get('q') || 'AI 独立开发 创作者';
  const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '10', 10) || 10, 1), 30);

  const result = await SearchOrchestratorService.executeSearch(query, { limit });
  const providers = SearchOrchestratorService.getProvidersStatus();

  return NextResponse.json({
    ...result,
    availableProviders: providers
  });
}

export async function POST(req: NextRequest) {
  const blocked = enforceApiGuard(req);
  if (blocked) return blocked;

  try {
    const body = await req.json();
    const query = body.query || 'AI 独立开发 商业化';
    const limit = Math.min(Math.max(Number(body.limit || 15), 1), 30);
    const enabledProviders = body.enabledProviders;

    const result = await SearchOrchestratorService.executeSearch(query, {
      limit,
      enabledProviders
    });

    const providers = SearchOrchestratorService.getProvidersStatus();

    return NextResponse.json({
      ...result,
      availableProviders: providers
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
