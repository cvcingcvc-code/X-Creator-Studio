import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as getManifest } from '@/app/api/agent/manifest/route';
import { POST as postGenerate } from '@/app/api/studio/generate/route';
import { resetDbForTests } from '@/lib/db/client';
import { resetApiGuardForTests } from '@/lib/security/api-guard';

describe('AI Agent 协作能力与鉴权前置护栏', () => {
  const originalPasscode = process.env.STUDIO_ACCESS_PASSCODE;

  beforeEach(() => {
    resetDbForTests(':memory:');
    resetApiGuardForTests();
    delete process.env.STUDIO_ACCESS_PASSCODE;
  });

  afterEach(() => {
    if (originalPasscode !== undefined) {
      process.env.STUDIO_ACCESS_PASSCODE = originalPasscode;
    } else {
      delete process.env.STUDIO_ACCESS_PASSCODE;
    }
  });

  it('1. GET /api/agent/manifest 返回完整的 AI 自发现能力清单', async () => {
    const req = new NextRequest('http://localhost:3000/api/agent/manifest');
    const res = await getManifest(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.name).toBe('X-Creator-Studio');
    expect(Array.isArray(data.endpoints)).toBe(true);
    expect(data.endpoints.some((e: { path: string }) => e.path === '/api/studio/hotspots')).toBe(true);
    expect(data.cli?.command).toBe('npm run studio -- <subcommand>');
  });

  it('2. 配置口令后，/api/agent/manifest 与 /api/studio/generate 均在解析 body 前拦截未授权请求', async () => {
    process.env.STUDIO_ACCESS_PASSCODE = 'secret-pass-2026';

    const manifestReq = new NextRequest('http://localhost:3000/api/agent/manifest');
    const manifestRes = await getManifest(manifestReq);
    expect(manifestRes.status).toBe(401);

    // 传入非法 JSON body，验证未授权请求直接返回 401 而非 400/500 JSON 解析错误
    const badJsonReq = new NextRequest('http://localhost:3000/api/studio/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{invalid-json'
    });
    const generateRes = await postGenerate(badJsonReq);
    expect(generateRes.status).toBe(401);

    const authedManifestReq = new NextRequest('http://localhost:3000/api/agent/manifest', {
      headers: { 'x-studio-passcode': 'secret-pass-2026' }
    });
    const authedRes = await getManifest(authedManifestReq);
    expect(authedRes.status).toBe(200);
    const authedData = await authedRes.json();
    expect(authedData.auth.passcodeEnabled).toBe(true);
  });
});
