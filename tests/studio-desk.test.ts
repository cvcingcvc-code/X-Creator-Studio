import { describe, it, expect, beforeEach } from 'vitest';
import { StudioDeskService } from '../src/lib/studio/studio-desk.service';
import { KnowledgeImporterService } from '../src/lib/knowledge/knowledge-importer.service';
import { OriginalityService } from '../src/lib/originality/originality.service';
import { ComplianceEngineService } from '../src/lib/compliance/compliance-engine.service';
import { GrowthPlaybookService } from '../src/lib/studio/growth-playbook.service';
import { getDb } from '../src/lib/db/client';

describe('今日创作台（热点一键导入 -> 目标生成 -> 复制与发布防重闭环）', () => {
  const handle = '@desk_test_creator';

  beforeEach(() => {
    const db = getDb();
    db.prepare('DELETE FROM studio_drafts WHERE creator_handle = ?').run(handle);
    db.prepare('DELETE FROM hotspot_inbox WHERE creator_handle = ?').run(handle);
    db.prepare('DELETE FROM knowledge_posts WHERE creator_handle = ?').run(handle);
    db.prepare('DELETE FROM daily_growth_logs WHERE creator_handle = ?').run(handle);
    db.prepare('DELETE FROM reply_targets WHERE creator_handle = ?').run(handle);
    db.prepare('DELETE FROM creators WHERE handle = ?').run(handle);
  });

  it('1. 支持一次粘贴多条热点（---分隔）并自动去重', () => {
    const raw = `
AI 编程工具价格战打响，独立开发者成本降到几乎为零

---

越来越多一人团队用小而美的工具 APP 做到月入过万美金
    `;

    const res1 = StudioDeskService.importHotspots(handle, raw, '同事搜集');
    expect(res1.imported.length).toBe(2);
    expect(res1.skippedDuplicates).toBe(0);

    // 再次导入相同内容应自动跳过
    const res2 = StudioDeskService.importHotspots(handle, raw, '同事搜集');
    expect(res2.imported.length).toBe(0);
    expect(res2.skippedDuplicates).toBe(2);
  });

  it('2. 结合历史风格样本与 APP 蓄水目标生成 3 版文案，并生成 GPT 桥接 Prompt', async () => {
    // 录入 1 条真实历史风格样本
    KnowledgeImporterService.importPosts(handle, [{
      postId: 'style_1',
      originalText: '今天踩了个大坑，做工具千万别一上来就写复杂后台，先拿最简版本给 5 个人用。'
    }], 'manual');

    const hs = StudioDeskService.importHotspots(
      handle,
      '很多 X 创作者吐槽每天写推文容易和自己以前发过的内容撞车',
      'Grok 总结'
    ).imported[0];

    const oldDs = process.env.DEEPSEEK_API_KEY;
    const oldLlm = process.env.LLM_API_KEY;
    const oldOpenAi = process.env.OPENAI_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.LLM_API_KEY;
    delete process.env.OPENAI_API_KEY;

    try {
      const generated = await StudioDeskService.generateDrafts({
        creatorHandle: handle,
        hotspotId: hs.id,
        goalType: 'app_validation',
        goalDetail: '试探大家是否需要一个轻量防重创作小工具',
        count: 3
      });

      expect(generated.drafts.length).toBe(3);
      expect(generated.llmUsed).toBe(false);
      expect(generated.notice).toContain('DEEPSEEK_API_KEY');
      expect(generated.gptBridgePrompt).toContain('我的历史推文风格样本');
      expect(generated.gptBridgePrompt).toContain('为后续做 APP 蓄水/测需求');
      expect(generated.drafts[0].firstComment.length).toBeGreaterThan(0);
    } finally {
      if (oldDs) process.env.DEEPSEEK_API_KEY = oldDs;
      if (oldLlm) process.env.LLM_API_KEY = oldLlm;
      if (oldOpenAi) process.env.OPENAI_API_KEY = oldOpenAi;
    }
  });

  it('3. 一键复制记账 + 标记已发后自动同步写入知识库防重并标记热点已用', async () => {
    const hs = StudioDeskService.importHotspots(handle, '测试热点：独立开发者如何冷启动第一批用户', '同事').imported[0];
    const { drafts } = await StudioDeskService.generateDrafts({
      creatorHandle: handle,
      hotspotId: hs.id,
      goalType: 'engagement',
      count: 1
    });

    const draft = drafts[0];

    // 标记已复制
    const copied = StudioDeskService.markDraftAction(draft.id, 'copy');
    expect(copied?.status).toBe('copied');
    expect(copied?.copiedAt).toBeDefined();

    // 标记已发布
    const published = StudioDeskService.markDraftAction(draft.id, 'publish', 'https://x.com/test/status/999');
    expect(published?.status).toBe('published');
    expect(published?.publishedAt).toBeDefined();

    // 验证关联热点已被标记为 used
    const updatedHotspots = StudioDeskService.listHotspots(handle);
    expect(updatedHotspots[0].status).toBe('used');

    // 验证自动同步写入知识库后，再次拿相同内容查重会被精准拦截！
    const audit = await OriginalityService.auditContent({
      creatorHandle: handle,
      text: draft.mainText
    });
    expect(audit.isOriginal).toBe(false);
    expect(audit.duplicateScore).toBe(100);
  });

  it('4. 支持在线编辑草稿主帖与首评，并自动重跑合规与原创性复检', async () => {
    const hs = StudioDeskService.importHotspots(handle, '测试热点：独立工具如何打磨核心交互体验', '同事').imported[0];
    const { drafts } = await StudioDeskService.generateDrafts({
      creatorHandle: handle,
      hotspotId: hs.id,
      goalType: 'exposure',
      count: 1
    });

    const draft = drafts[0];

    // 编辑为含手机号的高危内容，应自动重审为 BLOCKED
    const blocked = await StudioDeskService.updateDraft(draft.id, {
      mainText: '欢迎联系我个人手机号 13800138000 获取内部资料！',
      firstComment: '评论区留言'
    });
    expect(blocked?.complianceStatus).toBe('BLOCKED');
    expect(blocked?.complianceNotes.length).toBeGreaterThan(0);

    // 修改回安全原创正文后，应恢复 PASS 并保留新首评
    const recovered = await StudioDeskService.updateDraft(draft.id, {
      mainText: '今天把独立工具的编辑重审流程跑通了，发现减少一次页面跳转能显著提高日更效率。你在写推文时最卡的环节是哪一步？',
      firstComment: '我自己最容易卡在开头第一句，大家一般怎么起头？'
    });
    expect(recovered?.complianceStatus).toBe('PASS');
    expect(recovered?.firstComment).toContain('开头第一句');
  });

  it('5. 发帖节流冷却护栏：主帖发布触发 6 小时冷却与每日上限，大 V 热评不占主帖额度', async () => {
    expect(StudioDeskService.getPublishCadence(handle).status).toBe('ready');

    // 发布一条大 V 价值热评，不应占用主帖配额
    const replyGen = await StudioDeskService.generateDrafts({
      creatorHandle: handle,
      hotspotText: '大 V 分享：为什么一人公司 90% 的失败都源于先写代码再找需求',
      goalType: 'reply_value',
      count: 1
    });
    expect(replyGen.drafts[0].mainText.length).toBeGreaterThanOrEqual(45);
    StudioDeskService.markDraftAction(replyGen.drafts[0].id, 'publish');
    expect(StudioDeskService.getPublishCadence(handle).status).toBe('ready');

    // 发布第 1 条 X 主帖 -> 进入 cooldown
    const post1 = await StudioDeskService.generateDrafts({
      creatorHandle: handle,
      hotspotText: '主帖测试 1：AI 自动化工作流真实降本复盘',
      goalType: 'exposure',
      count: 1
    });
    StudioDeskService.markDraftAction(post1.drafts[0].id, 'publish');
    const c1 = StudioDeskService.getPublishCadence(handle);
    expect(c1.status).toBe('cooldown');
    expect(c1.publishedTodayCount).toBe(1);
    expect(c1.remainingCooldownMinutes).toBeGreaterThan(0);

    // 发布第 2 条 X 主帖 -> 达到每日建议上限 daily_cap
    const post2 = await StudioDeskService.generateDrafts({
      creatorHandle: handle,
      hotspotText: '主帖测试 2：独立开发冷启动避坑总结',
      goalType: 'engagement',
      count: 1
    });
    StudioDeskService.markDraftAction(post2.drafts[0].id, 'publish');
    const c2 = StudioDeskService.getPublishCadence(handle);
    expect(c2.status).toBe('daily_cap');
    expect(c2.publishedTodayCount).toBe(2);
  });

  it('6. 支持小红书科普分流生成，且主帖直放外链/群链触发 X 曝光降权预警 (FLAGGED)', async () => {
    const xhs = await StudioDeskService.generateDrafts({
      creatorHandle: handle,
      hotspotText: 'Token 计费原理与上下文窗口省钱逻辑',
      goalType: 'xhs_repurpose',
      count: 1
    });
    expect(xhs.drafts[0].mainText).toContain('小红书');
    expect(xhs.drafts[0].firstComment.length).toBeGreaterThan(0);

    const linkAudit = ComplianceEngineService.auditContent({
      text: '今天整理了一套 AI 自动化实践复盘，欢迎加入交流群 t.me/+example123 一起讨论！'
    });
    expect(linkAudit.status).toBe('FLAGGED');
    expect(linkAudit.violations.some(v => v.ruleCode === 'X_REACH_EXTERNAL_LINK_DEBOOST')).toBe(true);
  });

  it('7. 每日增长作战打卡（含洗粉安全上限预警）与大 V 抢评雷达名单管理', () => {
    const g1 = GrowthPlaybookService.adjustDailyMetric(handle, 'valueReplies', 3);
    expect(g1.valueReplies.done).toBe(3);

    const g2 = GrowthPlaybookService.adjustDailyMetric(handle, 'unfollowed', 45);
    expect(g2.unfollowed.done).toBe(45);
    expect(g2.unfollowed.warning).toContain('45');

    // 支持直接粘贴 X 主页链接提取 handle
    const target = GrowthPlaybookService.addReplyTarget(
      handle,
      'https://x.com/levelsio?s=21',
      '独立开发大 V'
    );
    expect(target.targetHandle).toBe('@levelsio');
    expect(target.profileUrl).toBe('https://x.com/levelsio');
    expect(GrowthPlaybookService.listReplyTargets(handle).length).toBe(1);

    expect(GrowthPlaybookService.removeReplyTarget(target.id)).toBe(true);
    expect(GrowthPlaybookService.listReplyTargets(handle).length).toBe(0);
  });

  it('8. X 曝光体检仪精准拦截短水评与主帖外链降权', () => {
    const shortReply = GrowthPlaybookService.evaluateDraftReachHealth('说得太对了，果断关注一手！', 'reply_value');
    expect(shortReply.level).toBe('warn');
    expect(shortReply.hints.some(h => h.includes('水评'))).toBe(true);

    const linkPost = GrowthPlaybookService.evaluateDraftReachHealth(
      '今天分享一个 AI 工作流复盘，完整链接看 https://example.com 欢迎讨论？',
      'exposure'
    );
    expect(linkPost.level).toBe('warn');
    expect(linkPost.hints.some(h => h.includes('外链'))).toBe(true);
  });
});
