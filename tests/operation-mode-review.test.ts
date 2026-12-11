import { describe, it, expect, beforeEach } from 'vitest';
import { resetDbForTests } from '@/lib/db/client';
import { GrowthPlaybookService } from '@/lib/studio/growth-playbook.service';
import { TODAY_CONTENT_PACK } from '@/lib/content/daily-packs';

describe('三档运营模式、每日真实数据复盘与今日发布包验收', () => {
  const handle = '@mode_test_creator';

  beforeEach(() => {
    process.env.DATABASE_PATH = ':memory:';
    resetDbForTests(':memory:');
  });

  it('1. 默认采用冲刺模式（5 篇主帖 / 30 条互动参考 / 14 天实验），支持稳健与自定义模式切换', () => {
    const defaultMode = GrowthPlaybookService.getOperationMode(handle);
    expect(defaultMode.mode).toBe('sprint');
    expect(defaultMode.mainPostTarget).toBe(5);
    expect(defaultMode.interactionTarget).toBe(30);
    expect(defaultMode.experimentDays).toBe(14);

    const dailySprint = GrowthPlaybookService.getDailyGrowth(handle);
    expect(dailySprint.mainPosts.target).toBe(5);
    expect(dailySprint.valueReplies.target).toBe(30);

    const steady = GrowthPlaybookService.saveOperationMode(handle, { mode: 'steady' });
    expect(steady.mainPostTarget).toBe(2);
    expect(steady.interactionTarget).toBe(10);
    expect(steady.cooldownHours).toBe(6);

    const custom = GrowthPlaybookService.saveOperationMode(handle, {
      mode: 'custom',
      mainPostTarget: 4,
      interactionTarget: 25,
      cooldownHours: 3
    });
    expect(custom.mode).toBe('custom');
    expect(custom.mainPostTarget).toBe(4);
    expect(custom.interactionTarget).toBe(25);
    expect(custom.cooldownHours).toBe(3);
  });

  it('2. 每日真实数据复盘：未填字段严格为 null（待获取），绝不虚构，且支持 7/14 天汇总', () => {
    const today = GrowthPlaybookService.getTodayDateStr();
    const saved = GrowthPlaybookService.upsertDailyMetrics(handle, {
      logDate: today,
      publishedCount: 5,
      totalImpressions: 12400,
      verifiedImpressions: null,
      likes: 85,
      bookmarks: 64,
      replies: 22,
      reposts: 11,
      newFollowers: 19,
      unfollowed: 3,
      bestContentType: '技术避坑',
      notes: '第 02 篇 RAG 避坑收藏率最高'
    });

    expect(saved.publishedCount).toBe(5);
    expect(saved.verifiedImpressions).toBeNull();
    expect(saved.dmInquiries).toBeNull();

    const summary = GrowthPlaybookService.getReviewSummary(handle);
    expect(summary.last7Days.recordedDays).toBe(1);
    expect(summary.last7Days.totalPublished).toBe(5);
    expect(summary.last7Days.totalImpressions).toBe(12400);
    expect(summary.last7Days.verifiedImpressions).toBeNull();
    expect(summary.last7Days.totalEngagements).toBe(85 + 64 + 22 + 11);
    expect(summary.last7Days.netFollowers).toBe(16);
    expect(summary.last7Days.topContentType).toBe('技术避坑');
    expect(summary.last14Days.recordedDays).toBe(1);
  });

  it('3. 今日发布包包含 5 篇主帖、2 篇备用稿、4 张科普配图及 14 天选题池', () => {
    const mainPosts = TODAY_CONTENT_PACK.posts.filter(p => !p.isBackup);
    const backups = TODAY_CONTENT_PACK.posts.filter(p => p.isBackup);
    const withImages = mainPosts.filter(p => Boolean(p.imageUrl));

    expect(mainPosts.length).toBe(5);
    expect(backups.length).toBe(2);
    expect(withImages.length).toBe(4);
    expect(TODAY_CONTENT_PACK.fourteenDayPlan.length).toBe(14);
  });
});
