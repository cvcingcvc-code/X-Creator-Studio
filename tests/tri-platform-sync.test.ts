import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import { resetDbForTests } from '@/lib/db/client';
import { StudioDeskService } from '@/lib/studio/studio-desk.service';
import { GrowthPlaybookService } from '@/lib/studio/growth-playbook.service';
import { CreationFactoryService } from '@/lib/factory/creation-factory.service';
import { evaluatePlatformReachHealth } from '@/lib/platforms/platform-specs';
import { DAILY_CONTENT_PACKS } from '@/lib/content/daily-packs';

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

  it('4. 全部历史与当日发布包（Day 3 + Day 2 + Day 1）均包含完整三平台文案与合规体检通过，且 Day 3 / Day 2 具备三平台专属配图', () => {
    expect(DAILY_CONTENT_PACKS.length).toBeGreaterThanOrEqual(3);
    expect(DAILY_CONTENT_PACKS[0].date).toBe('2026-12-22');
    expect(DAILY_CONTENT_PACKS[1].date).toBe('2026-12-17');
    expect(DAILY_CONTENT_PACKS[2].date).toBe('2026-12-11');

    for (const pack of DAILY_CONTENT_PACKS) {
      expect(pack.posts.length).toBe(7);

      for (const post of pack.posts) {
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
    }

    // 验证 Day 3 与 Day 2 前 4 篇均具备三平台专属配图文件（X 4:3 + 小红书 3:4 + 公众号 2.35:1）
    for (const [idx, dateStr] of [
      [0, '2026-12-22'],
      [1, '2026-12-17']
    ] as const) {
      const mainPosts = DAILY_CONTENT_PACKS[idx].posts.slice(0, 4);
      for (const post of mainPosts) {
        expect(post.imageUrl).toMatch(new RegExp(`^/content/${dateStr}/`));
        expect(post.xiaohongshu.coverImageUrl).toMatch(new RegExp(`^/content/${dateStr}/xhs-`));
        expect(post.wechat.coverImageUrl).toMatch(new RegExp(`^/content/${dateStr}/wechat-`));
        expect(fs.existsSync(path.join(process.cwd(), 'public', post.imageUrl!))).toBe(true);
        expect(fs.existsSync(path.join(process.cwd(), 'public', post.xiaohongshu.coverImageUrl!))).toBe(true);
        expect(fs.existsSync(path.join(process.cwd(), 'public', post.wechat.coverImageUrl!))).toBe(true);
      }
    }
  });

  it('5. 批量工坊支持 tri_platform 三平台轮转生成并输出平台专属配图比例与发布入口', async () => {
    const batch = await CreationFactoryService.startBatchCreation({
      creatorHandle: handle,
      count: 5,
      platformMode: 'tri_platform',
      customTopic: 'Transformer 与普通人 AI 提效'
    });

    expect(batch.platformMode).toBe('tri_platform');
    expect(batch.items.length).toBe(5);
    expect(batch.items.map(i => i.targetPlatform)).toEqual([
      'x',
      'xiaohongshu',
      'wechat',
      'x',
      'xiaohongshu'
    ]);
    expect(batch.items[0].imagePrompt).toContain('4:3');
    expect(batch.items[1].imagePrompt).toContain('3:4');
    expect(batch.items[2].imagePrompt).toContain('2.35:1');

    const xhsConfirm = CreationFactoryService.confirmItem(batch.id, batch.items[1].id);
    expect(xhsConfirm.targetPlatform).toBe('xiaohongshu');
    expect(xhsConfirm.webIntentUrl).toContain('creator.xiaohongshu.com');

    const wxConfirm = CreationFactoryService.confirmItem(batch.id, batch.items[2].id);
    expect(wxConfirm.targetPlatform).toBe('wechat');
    expect(wxConfirm.webIntentUrl).toContain('mp.weixin.qq.com');
  });

  it('6. 每日真实数据复盘支持同日分平台（X / 小红书 / 公众号）独立录入与 7/14 天 ROI 对比', () => {
    const today = GrowthPlaybookService.getTodayDateStr();

    GrowthPlaybookService.upsertDailyMetrics(handle, {
      logDate: today,
      platform: 'x',
      publishedCount: 4,
      totalImpressions: 8000,
      likes: 80,
      bookmarks: 60,
      replies: 20,
      reposts: 40,
      newFollowers: 15,
      unfollowed: 3,
      productionMinutes: 120,
      bestContentType: '技术科普'
    });

    GrowthPlaybookService.upsertDailyMetrics(handle, {
      logDate: today,
      platform: 'xiaohongshu',
      publishedCount: 2,
      totalImpressions: 12000,
      likes: 180,
      bookmarks: 240,
      replies: 30,
      reposts: 30,
      newFollowers: 42,
      productionMinutes: 60,
      bestContentType: '实操应用'
    });

    GrowthPlaybookService.upsertDailyMetrics(handle, {
      logDate: today,
      platform: 'wechat',
      publishedCount: 1,
      totalImpressions: 3000,
      likes: 45,
      bookmarks: 60,
      replies: 15,
      reposts: 30,
      newFollowers: 20,
      potentialClients: 2,
      productionMinutes: 90,
      bestContentType: '技术避坑'
    });

    const allLogs = GrowthPlaybookService.listDailyMetrics(handle);
    expect(allLogs.length).toBe(3);

    const review = GrowthPlaybookService.getReviewSummary(handle);
    // 汇总：同日 3 条记录仍计为 1 天，总曝光 23000
    expect(review.last7Days.recordedDays).toBe(1);
    expect(review.last7Days.totalImpressions).toBe(23000);
    expect(review.last7Days.totalPotentialClients).toBe(2);

    // X：8000曝光 / 2小时 = 4000/h，总互动 200 / 8000 = 2.5%
    expect(review.byPlatform.x.last7Days.impressionsPerPost).toBe(2000);
    expect(review.byPlatform.x.last7Days.impressionsPerHour).toBe(4000);
    expect(review.byPlatform.x.last7Days.engagementRatePct).toBe(2.5);

    // 小红书：12000曝光 / 1小时 = 12000/h，总互动 480 / 1小时 = 480/h
    expect(review.byPlatform.xiaohongshu.last7Days.impressionsPerHour).toBe(12000);
    expect(review.byPlatform.xiaohongshu.last7Days.engagementsPerHour).toBe(480);
    expect(review.byPlatform.xiaohongshu.last7Days.engagementRatePct).toBe(4);

    // 公众号：3000曝光 / 1.5小时 = 2000/h，互动 150 / 3000 = 5%
    expect(review.byPlatform.wechat.last7Days.impressionsPerHour).toBe(2000);
    expect(review.byPlatform.wechat.last7Days.engagementRatePct).toBe(5);
    expect(review.byPlatform.wechat.last14Days.totalPotentialClients).toBe(2);
  });
});
