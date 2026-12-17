import { describe, it, expect, beforeEach } from 'vitest';
import { resetDbForTests } from '@/lib/db/client';
import { StudioDeskService } from '@/lib/studio/studio-desk.service';
import { GrowthPlaybookService } from '@/lib/studio/growth-playbook.service';
import { evaluatePlatformReachHealth } from '@/lib/platforms/platform-specs';
import { TODAY_CONTENT_PACK } from '@/lib/content/daily-packs';

describe('三平台同步内容制作（X + 小红书 + 微信公众号）', () => {
  const handle = '@tri_platform_test';

  beforeEach(() => {
    process.env.DATABASE_PATH = ':memory:';
    resetDbForTests(':memory:');
  });

  it('1. tri_platform_sync 一键产出 X + 小红书 + 公众号三套原生同步草稿并共享 syncGroupId', async () => {
    const oldDs = process.env.DEEPSEEK_API_KEY;
    const oldLlm = process.env.LLM_API_KEY;
    const oldOpenAi = process.env.OPENAI_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.LLM_API_KEY;
    delete process.env.OPENAI_API_KEY;

    try {
      const result = await StudioDeskService.generateDrafts({
        creatorHandle: handle,
        hotspotText: '为什么个人知识库明明上传了文档，AI 检索后还是会答错价格与日期？',
        goalType: 'tri_platform_sync',
        goalDetail: '面向普通小白与独立开发者讲清 RAG 混合检索与重排'
      });

      expect(result.syncGroupId).toBeTruthy();
      expect(result.drafts.length).toBe(3);

      const platforms = result.drafts.map(d => d.targetPlatform);
      expect(platforms).toEqual(['x', 'xiaohongshu', 'wechat']);

      for (const d of result.drafts) {
        expect(d.syncGroupId).toBe(result.syncGroupId);
      }

      const xhsDraft = result.drafts.find(d => d.targetPlatform === 'xiaohongshu')!;
      expect(xhsDraft.title).toBeTruthy();
      expect((xhsDraft.tags || []).length).toBeGreaterThanOrEqual(3);

      const wxDraft = result.drafts.find(d => d.targetPlatform === 'wechat')!;
      expect(wxDraft.title).toBeTruthy();
      expect(wxDraft.mainText).toContain('## 01');
      expect(wxDraft.firstComment).toContain('摘要');

      expect(result.gptBridgePrompt).toContain('一源多发');
      expect(result.gptBridgePrompt).toContain('小红书');
      expect(result.gptBridgePrompt).toContain('微信公众号');

      // 验证按平台筛选
      expect(StudioDeskService.listDrafts(handle, 'ready', 'x').length).toBe(1);
      expect(StudioDeskService.listDrafts(handle, 'ready', 'xiaohongshu').length).toBe(1);
      expect(StudioDeskService.listDrafts(handle, 'ready', 'wechat').length).toBe(1);
    } finally {
      if (oldDs) process.env.DEEPSEEK_API_KEY = oldDs;
      if (oldLlm) process.env.LLM_API_KEY = oldLlm;
      if (oldOpenAi) process.env.OPENAI_API_KEY = oldOpenAi;
    }
  });

  it('2. 发布小红书与公众号同步稿不占用 X 主帖节流额度，且自动计入对应平台每日增长进度', async () => {
    const res = await StudioDeskService.generateDrafts({
      creatorHandle: handle,
      hotspotText: '上下文窗口与 3 步摘要交接法',
      goalType: 'tri_platform_sync'
    });

    const xhs = res.drafts.find(d => d.targetPlatform === 'xiaohongshu')!;
    const wx = res.drafts.find(d => d.targetPlatform === 'wechat')!;

    StudioDeskService.markDraftAction(xhs.id, 'publish');
    StudioDeskService.markDraftAction(wx.id, 'publish');

    // X 主帖冷却仍应为 ready（0 篇 X 主帖）
    const cadence = StudioDeskService.getPublishCadence(handle);
    expect(cadence.status).toBe('ready');
    expect(cadence.publishedTodayCount).toBe(0);

    // 每日增长统计自动反映小红书与公众号完成数
    const growth = GrowthPlaybookService.getDailyGrowth(handle);
    expect(growth.xhsRepurposed.done).toBe(1);
    expect(growth.wechatPublished.done).toBe(1);

    // 手动打卡 wechatPublished 同样正常累加
    const afterCheckin = GrowthPlaybookService.adjustDailyMetric(handle, 'wechatPublished', 2);
    expect(afterCheckin.wechatPublished.done).toBe(2);
  });

  it('3. 三平台独立规则体检仪：X / 小红书 / 公众号按各自算法规则精准预警', () => {
    // 小红书：标题超长 + 站外导流敏感词 + 缺少标签
    const xhsWarn = evaluatePlatformReachHealth({
      platform: 'xiaohongshu',
      title: '这是一个故意写得非常非常长一定会超过二十个字上限的小红书测试标题',
      text: '干货分享！想拿完整资料请加微信 123456 领取。'
    });
    expect(xhsWarn.level).toBe('warn');
    expect(xhsWarn.hints.some(h => h.includes('20 字'))).toBe(true);
    expect(xhsWarn.hints.some(h => h.includes('站外导流'))).toBe(true);
    expect(xhsWarn.hints.some(h => h.includes('#标签'))).toBe(true);

    // 公众号：字数偏短 + 缺少小标题 + 含外部裸链
    const wxWarn = evaluatePlatformReachHealth({
      platform: 'wechat',
      title: '测试短文标题',
      text: '这是一段很短的测试正文，直接放外链 https://example.com 看看会不会提醒。'
    });
    expect(wxWarn.level).toBe('warn');
    expect(wxWarn.hints.some(h => h.includes('400') || h.includes('深度图文'))).toBe(true);
    expect(wxWarn.hints.some(h => h.includes('小节标题'))).toBe(true);
    expect(wxWarn.hints.some(h => h.includes('裸链'))).toBe(true);

    // X：标准无外链、含提问、合适字数 -> good
    const xGood = evaluatePlatformReachHealth({
      platform: 'x',
      goalType: 'exposure',
      text: '今天实测把 RAG 从纯向量改成混合检索加 Rerank，价格和日期类问答准确率直接翻倍。你们搭知识库时最头疼的是切片还是重排？'
    });
    expect(xGood.level).toBe('good');
    expect(xGood.hints.length).toBe(0);
  });

  it('4. 今日发布包全部 7 篇（5 主帖 + 2 备用）均包含完整小红书与公众号原生适配内容', () => {
    expect(TODAY_CONTENT_PACK.posts.length).toBe(7);

    for (const post of TODAY_CONTENT_PACK.posts) {
      // 小红书规范验收
      expect(post.xiaohongshu.title.length).toBeGreaterThan(4);
      expect(post.xiaohongshu.title.length).toBeLessThanOrEqual(22);
      expect(post.xiaohongshu.tags.length).toBeGreaterThanOrEqual(3);
      expect(post.xiaohongshu.slidePlan.length).toBeGreaterThanOrEqual(3);
      const xhsHealth = evaluatePlatformReachHealth({
        platform: 'xiaohongshu',
        title: post.xiaohongshu.title,
        text: `${post.xiaohongshu.body}\n${post.xiaohongshu.tags.join(' ')}`,
        tags: post.xiaohongshu.tags
      });
      expect(xhsHealth.level).toBe('good');

      // 公众号规范验收
      expect(post.wechat.title.length).toBeGreaterThan(8);
      expect(post.wechat.summary.length).toBeGreaterThan(20);
      expect(post.wechat.summary.length).toBeLessThanOrEqual(120);
      expect(post.wechat.markdownBody).toContain('## ');
      const wxHealth = evaluatePlatformReachHealth({
        platform: 'wechat',
        title: post.wechat.title,
        text: `${post.wechat.markdownBody}\n${post.wechat.closingCta}`
      });
      expect(wxHealth.level).toBe('good');
    }
  });
});
