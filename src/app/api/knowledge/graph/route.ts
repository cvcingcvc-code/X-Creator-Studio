import { NextRequest, NextResponse } from 'next/server';
import { KnowledgeGraphService } from '@/lib/knowledge/knowledge-graph.service';
import { enforceApiGuard } from '@/lib/security/api-guard';

export async function GET(req: NextRequest) {
  const blocked = enforceApiGuard(req, { passcodeOnly: true });
  if (blocked) return blocked;

  const { searchParams } = new URL(req.url);
  const handle = searchParams.get('handle') || '@creator';

  const graph = KnowledgeGraphService.generateGraph(handle);
  return NextResponse.json(graph);
}
