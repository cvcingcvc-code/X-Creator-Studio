import crypto from 'node:crypto';
import { getDb } from '@/lib/db/client';
import { HotspotItem, PlatformId, PublishCadenceStatus, StudioDraft, StudioGoalType } from '@/types';
import { OriginalityService } from '@/lib/originality/originality.service';
import { ComplianceEngineService } from '@/lib/compliance/compliance-engine.service';
import { KnowledgeImporterService } from '@/lib/knowledge/knowledge-importer.service';
import { sanitizeHttpUrl } from '@/lib/security/url';
import {
  extractHashtags,
  inferPlatformFromGoal,
  PLATFORM_ORDER,
  PLATFORM_SPECS
} from '@/lib/platforms/platform-specs';

export interface GenerateStudioDraftOptions {
  creatorHandle: string;
  hotspotId?: string;
  hotspotText?: string;
  hotspotTitle?: string;
  targetPlatform?: PlatformId;
  goalType: StudioGoalType;
  goalDetail?: string;
  count?: number; // 单平台默认生成 3 个切角；tri_platform_sync 固定产出 X + 小红书 + 公众号 3 篇同步稿
}

const GOAL_INSTRUCTIONS: Record<StudioGoalType, { label: string; guide: string }> = {
  tri_platform_sync: {
    label: '三平台一源多发（X + 小红书 + 公众号）',
    guide:
      '基于同一热点/知识点，一次同步生成 3 个平台原生适配版本（严禁机械照搬同一段话）：1) X (Twitter) 版：120–240 字强钩子短句、零外链、0–2 标签、结尾提问 + 首评补细节；2) 小红书版：20 字内痛点/数字标题 + 3:4 轮播图大纲 + 250–600 字大白话实操清单 + 4–6 个精准搜索 #标签 + 站内引导置顶首评（严禁出现加微信/外链）；3) 微信公众号版：15–28 字搜一搜友好主标题 + 80–120 字摘要 + 带 ## 小标题的 800–1500 字结构化长文 + 文末在看/留言引导。'
  },
  engagement: {
    label: '引导互动',
    guide: '目标是拉高评论区回复率与真实讨论：抛出一针见血的个人体验或行业争议点（反常识/实战踩坑），留出讨论缺口，结尾用具体的二选一或开放式实操问题邀请同行留言。严禁发无信息量预告帖。'
  },
  exposure: {
    label: '增加曝光',
    guide: '目标是进入 X For You 公域推荐池并拉高收藏/转发：首句必须给强反差或实战结论 Hook（前 2 行直接抓住注意力），聚焦 AI 实战落地/反共识锐评/真实复盘，严禁写成教科书定义科普，主帖严禁放外链，结尾引导收藏或讨论。'
  },
  reply_value: {
    label: '大 V 价值热评',
    guide: '目标是作为蓝标账号在大 V 热帖发布 30 分钟内抢占高赞前排评论，将大 V 精准粉丝引流回自己主页：严禁写“说得太对了”“果断关注一手”等 20 字以内的无效水评！每条回复控制在 45-95 字，严格按三段公式：1) 一句话提炼/接住对方核心观点；2) 补充 1 个你自己的实战踩坑细节或量化数据；3) 抛出 1 个有信息增量的延伸视角或轻提问。firstComment 留空或写可追评的补充一句。'
  },
  app_validation: {
    label: '为后续做 APP 蓄水/测需求',
    guide: '目标是为将来做独立 APP 铺路与验证真实需求：绝对不要写成生硬广告！而是用 Build in Public（公开探索）口吻，从热点切入一个目标用户真实会遇到的痛点，自然探讨“如果做一个极简小工具/APP 解决这件事，大家最在意什么功能？”，收集真实反馈与潜在种子用户。'
  },
  xhs_repurpose: {
    label: '小红书科普图文',
    guide: '目标是把硬核 AI 概念或长干货转成适合小红书收藏流的科普图文笔记（实现一鱼多吃）：标题控制在 20 字内（含痛点/数字/小白秒懂钩子），正文按“场景痛点 → 大白话类比拆解 → 3步实操清单 → 避坑提醒”清晰分段，附 4–6 个精准搜索 #标签，严禁出现加微信/外链等站外导流词，firstComment 给出适合放评论区置顶的站内互动话术。'
  },
  wechat_deep: {
    label: '公众号深度长文',
    guide: '目标是沉淀到微信公众号做深度信任与微信搜一搜长尾流量：提供 15–28 字主标题，正文用 Markdown ## 小标题组织为“痛点场景引入 → 底层原理解析 → 真实踩坑对比 → 3 步落地清单 → 总结与互动提问”（建议 800–1500 字，每段 3–5 行适配手机阅读），firstComment 用于存放 80–120 字公众号推送摘要，不放不可点击的裸露外链。'
  },
  custom: {
    label: '自定义目标',
    guide: '严格围绕用户填写的自定义目标展开表达，保持自然口语与真实感，遵循所选平台的内容结构与合规边界。'
  }
};

export class StudioDeskService {
  /**
   * 统一解析文本大模型配置（优先使用 DEEPSEEK_API_KEY）
   */
  public static resolveTextLlmConfig() {
    if (process.env.DEEPSEEK_API_KEY) {
      return {
        configured: true,
        provider: 'DeepSeek',
        apiKey: process.env.DEEPSEEK_API_KEY,
        baseUrl: (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/$/, ''),
        model: process.env.DEEPSEEK_MODEL || 'deepseek-chat'
      };
    }

    const fallbackKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
    if (fallbackKey) {
      return {
        configured: true,
        provider: 'OpenAI-Compatible',
        apiKey: fallbackKey,
        baseUrl: (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
        model: process.env.LLM_MODEL || 'gpt-4o-mini'
      };
    }

    return {
      configured: false,
      provider: 'unconfigured',
      apiKey: '',
      baseUrl: '',
      model: 'unconfigured'
    };
  }

  /**
   * 计算 X 主帖发帖节流冷却状态（防短时连发自相残杀与风控限流）
   * 仅统计 X 主帖（排除大 V 评论区回复 reply_value、小红书与公众号同步稿）
   */
  public static getPublishCadence(creatorHandle: string): PublishCadenceStatus {
    const db = getDb();
    const recommendedDailyMax = 2;
    const cooldownHours = 6;
    const todayPrefix = new Date().toISOString().slice(0, 10);

    const todayRow = db.prepare(`
      SELECT count(*) as c FROM studio_drafts
      WHERE creator_handle = ?
        AND status = 'published'
        AND COALESCE(target_platform, 'x') = 'x'
        AND goal_type NOT IN ('reply_value', 'xhs_repurpose', 'wechat_deep')
        AND published_at LIKE ?
    `).get(creatorHandle, `${todayPrefix}%`) as { c: number };

    const lastRow = db.prepare(`
      SELECT published_at FROM studio_drafts
      WHERE creator_handle = ?
        AND status = 'published'
        AND COALESCE(target_platform, 'x') = 'x'
        AND goal_type NOT IN ('reply_value', 'xhs_repurpose', 'wechat_deep')
        AND published_at IS NOT NULL
      ORDER BY published_at DESC
      LIMIT 1
    `).get(creatorHandle) as { published_at: string } | undefined;

    const publishedTodayCount = Number(todayRow?.c || 0);
    let minutesSinceLastPublish: number | null = null;
    let remainingCooldownMinutes = 0;

    if (lastRow?.published_at) {
      const lastTs = Date.parse(lastRow.published_at);
      if (!Number.isNaN(lastTs)) {
        minutesSinceLastPublish = Math.max(0, Math.floor((Date.now() - lastTs) / 60000));
        remainingCooldownMinutes = Math.max(0, cooldownHours * 60 - minutesSinceLastPublish);
      }
    }

    if (publishedTodayCount >= recommendedDailyMax) {
      return {
        publishedTodayCount,
        recommendedDailyMax,
        cooldownHours,
        minutesSinceLastPublish,
        remainingCooldownMinutes,
        status: 'daily_cap',
        advice: `今日已发 ${publishedTodayCount} 条 X 主帖（已达每日建议上限 ${recommendedDailyMax} 条）。建议今天暂停发 X 主帖，改用「大 V 价值热评」借势获客，或同步产出「小红书图文」与「公众号长文」。`
      };
    }

    if (remainingCooldownMinutes > 0) {
      const remainHours = Math.floor(remainingCooldownMinutes / 60);
      const remainMins = remainingCooldownMinutes % 60;
      const remainLabel = remainHours > 0 ? `${remainHours} 小时 ${remainMins} 分钟` : `${remainMins} 分钟`;
      return {
        publishedTodayCount,
        recommendedDailyMax,
        cooldownHours,
        minutesSinceLastPublish,
        remainingCooldownMinutes,
        status: 'cooldown',
        advice: `距离上一条 X 主帖发布不足 ${cooldownHours} 小时（建议再等待 ${remainLabel}），避免短时连发造成流量左右互搏；冷却期间可同步整理小红书/公众号版或发「大 V 价值热评」。`
      };
    }

    return {
      publishedTodayCount,
      recommendedDailyMax,
      cooldownHours,
      minutesSinceLastPublish,
      remainingCooldownMinutes: 0,
      status: 'ready',
      advice: `当前处于黄金发布窗口（今日已发 ${publishedTodayCount}/${recommendedDailyMax} 条 X 主帖）。建议发 1 条高密度实战/锐评主帖，并按需一键同步到小红书与公众号。`
    };
  }

  /**
   * 获取创作台顶部摘要与运行状态
   */
  public static getSummary(creatorHandle: string) {
    const db = getDb();
    const llm = this.resolveTextLlmConfig();

    const styleSamplesCount = (db.prepare(`
      SELECT count(*) as c FROM knowledge_posts WHERE creator_handle = ? AND status != 'deleted'
    `).get(creatorHandle) as { c: number }).c;

    const pendingHotspotsCount = (db.prepare(`
      SELECT count(*) as c FROM hotspot_inbox WHERE creator_handle = ? AND status = 'pending'
    `).get(creatorHandle) as { c: number }).c;

    const readyDraftsCount = (db.prepare(`
      SELECT count(*) as c FROM studio_drafts WHERE creator_handle = ? AND status != 'published'
    `).get(creatorHandle) as { c: number }).c;

    const publishedDraftsCount = (db.prepare(`
      SELECT count(*) as c FROM studio_drafts WHERE creator_handle = ? AND status = 'published'
    `).get(creatorHandle) as { c: number }).c;

    const cadence = this.getPublishCadence(creatorHandle);

    return {
      creatorHandle,
      llmConfigured: llm.configured,
      llmProvider: llm.provider,
      llmModel: llm.model,
      styleSamplesCount,
      pendingHotspotsCount,
      readyDraftsCount,
      publishedDraftsCount,
      cadence
    };
  }

  /**
   * 人工/他人热点一键导入解析（支持单条粘贴或用 --- / 空行分割的多条热点，自动防重）
   */
  public static importHotspots(
    creatorHandle: string,
    rawText: string,
    sourceNote = '人工/同事导入'
  ): { imported: HotspotItem[]; skippedDuplicates: number } {
    const db = getDb();
    const now = new Date().toISOString();

    const blocks = rawText
      .split(/(?:\r?\n){2,}---(?:\r?\n){2,}|(?:\r?\n){3,}/)
      .map(b => b.trim())
      .filter(b => b.length > 0);

    const imported: HotspotItem[] = [];
    let skippedDuplicates = 0;

    const checkStmt = db.prepare(
      'SELECT id FROM hotspot_inbox WHERE creator_handle = ? AND content_hash = ?'
    );
    const insertStmt = db.prepare(`
      INSERT INTO hotspot_inbox (
        id, creator_handle, title, content, source_note, content_hash, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `);

    for (const block of blocks) {
      const normalized = block.replace(/\s+/g, ' ').toLowerCase();
      const contentHash = crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');

      const existing = checkStmt.get(creatorHandle, contentHash);
      if (existing) {
        skippedDuplicates++;
        continue;
      }

      const firstLine = block.split(/\r?\n/)[0].replace(/^[#*\-\d.\s]+/, '').trim();
      const title = (firstLine || block).slice(0, 60);
      const id = `hs_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      insertStmt.run(id, creatorHandle, title, block, sourceNote.trim() || '人工导入', contentHash, now, now);

      imported.push({
        id,
        creatorHandle,
        title,
        content: block,
        sourceNote: sourceNote.trim() || '人工导入',
        status: 'pending',
        createdAt: now,
        updatedAt: now
      });
    }

    return { imported, skippedDuplicates };
  }

  public static listHotspots(creatorHandle: string): HotspotItem[] {
    const db = getDb();
    const rows = db.prepare(`
      SELECT * FROM hotspot_inbox
      WHERE creator_handle = ? AND status != 'archived'
      ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC
      LIMIT 50
    `).all(creatorHandle) as any[];

    return rows.map(r => ({
      id: r.id,
      creatorHandle: r.creator_handle,
      title: r.title,
      content: r.content,
      sourceNote: r.source_note,
      status: r.status,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
  }

  public static deleteHotspot(id: string): boolean {
    const db = getDb();
    const res = db.prepare('DELETE FROM hotspot_inbox WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  /**
   * 抽取创作者真实历史推文作为风格范例（Few-Shot）+ 最近已发观点防重摘要
   */
  private static getCreatorStyleContext(creatorHandle: string) {
    const db = getDb();
    const samples = db.prepare(`
      SELECT original_text, impressions, likes, replies
      FROM knowledge_posts
      WHERE creator_handle = ? AND status != 'deleted'
      ORDER BY (likes * 3 + replies * 5 + impressions * 0.01) DESC, published_at DESC
      LIMIT 6
    `).all(creatorHandle) as any[];

    const recentPublished = db.prepare(`
      SELECT original_text FROM knowledge_posts
      WHERE creator_handle = ? AND status = 'published'
      ORDER BY published_at DESC
      LIMIT 10
    `).all(creatorHandle) as any[];

    return {
      styleExamples: samples.map(s => s.original_text),
      recentSummaries: recentPublished.map(r => r.original_text.slice(0, 80))
    };
  }

  /**
   * 调用真实 DeepSeek / OpenAI 兼容模型生成多版风格文案（支持单平台或三平台一源多发）
   */
  private static async callLlmForDrafts(params: {
    hotspotTitle: string;
    hotspotContent: string;
    targetPlatform: PlatformId;
    goalType: StudioGoalType;
    goalDetail: string;
    styleExamples: string[];
    recentSummaries: string[];
    count: number;
  }): Promise<{
    drafts: Array<{
      targetPlatform: PlatformId;
      title: string;
      tags: string[];
      angle: string;
      mainText: string;
      firstComment: string;
    }>;
    modelUsed: string;
    errorReason?: string;
  } | null> {
    const llm = this.resolveTextLlmConfig();
    if (!llm.configured) return null;

    const isTriSync = params.goalType === 'tri_platform_sync';
    const goalMeta = GOAL_INSTRUCTIONS[params.goalType] || GOAL_INSTRUCTIONS.engagement;
    const spec = PLATFORM_SPECS[params.targetPlatform];

    const styleSection = params.styleExamples.length > 0
      ? `以下是这位创作者真实写过的历史表达样本，请仔细模仿他的句长、语气和真实接地气的表达方式（不要照抄原话）：\n${params.styleExamples
          .map((t, i) => `【样本 ${i + 1}】\n${t}`)
          .join('\n\n')}`
      : '创作者暂未导入历史样本，请采用真诚、克制、口语化、像真人聊天一样的中文表达风格，严禁出现“在这个快节奏的时代”“总而言之”“赋能”“抓手”“值得深思”等 AI 腔套话。';

    const avoidSection = params.recentSummaries.length > 0
      ? `以下是该账号近期已发布过的观点摘要，请务必避开相同角度，提供全新切入点：\n${params.recentSummaries
          .map((s, i) => `${i + 1}. ${s}`)
          .join('\n')}`
      : '';

    const systemPrompt = isTriSync
      ? [
          '你是顶级的多平台中文创作者内容搭档，精通 X (Twitter)、小红书、微信公众号三大平台的算法与表达差异。',
          styleSection,
          avoidSection,
          '严格规则：',
          '1. 必须基于同一主题产出恰好 3 篇不同平台的原生内容，targetPlatform 依次为 "x"、"xiaohongshu"、"wechat"，严禁把同一段话机械复制三遍。',
          '2. X 版：title 留空或短摘要，mainText 120-240 字强钩子短句、零外链、0-2 个标签、结尾提问，firstComment 为自带首评补细节。',
          '3. 小红书版：title 不超过 20 字（痛点/数字钩子），mainText 250-600 字（痛点→大白话拆解→3步清单→避坑），tags 为 4-6 个 #标签数组，firstComment 为站内引导置顶首评，严禁出现外链或加微信。',
          '4. 公众号版：title 15-28 字搜一搜友好标题，mainText 为 800-1500 字 Markdown 结构化长文（含 ## 小标题与文末留言引导），firstComment 填写 80-120 字公众号推送摘要，不放裸露外链。',
          '5. 输出必须是合法 JSON：{"drafts":[{"targetPlatform":"x|xiaohongshu|wechat","title":"标题","tags":["#标签"],"angle":"平台定位与切入角度","mainText":"正文","firstComment":"首评或摘要"}]}'
        ]
          .filter(Boolean)
          .join('\n\n')
      : [
          `你是顶级的 ${spec.name} 中文创作者个人内容搭档。`,
          `目标平台定位：${spec.positioning}。理想篇幅：${spec.idealLengthLabel}。`,
          styleSection,
          avoidSection,
          '严格规则：',
          `1. 严格遵循 ${spec.name} 平台规则：${spec.contentFormula.join('；')}。`,
          '2. 不写夸大虚假承诺，不泄露隐私，不使用违禁导流话术。',
          '3. 输出必须是合法 JSON 对象，格式为：{"drafts":[{"title":"标题（X可留空）","tags":["#标签"],"angle":"切入角度简述","mainText":"正文","firstComment":"首评引导语或公众号摘要"}]}',
          `4. 必须生成恰好 ${params.count} 个截然不同切入角度的版本。`
        ]
          .filter(Boolean)
          .join('\n\n');

    const userPrompt = [
      `【本次热点/知识素材】`,
      `标题：${params.hotspotTitle}`,
      `内容：${params.hotspotContent}`,
      '',
      `【本次创作目标】：${goalMeta.label}`,
      `目标指导：${goalMeta.guide}`,
      params.goalDetail ? `补充具体目标：${params.goalDetail}` : '',
      '',
      `请直接返回纯 JSON，不要包裹多余解释文字。`
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 35000);
      const res = await fetch(`${llm.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${llm.apiKey}`
        },
        body: JSON.stringify({
          model: llm.model,
          temperature: 0.78,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      clearTimeout(timeout);

      if (!res.ok) {
        return {
          drafts: [],
          modelUsed: `${llm.provider} (${llm.model})`,
          errorReason: `${llm.provider} 接口返回 HTTP ${res.status}（请检查 API Key、账户余额或模型名称）`
        };
      }
      const data = await res.json();
      const rawContent = data.choices?.[0]?.message?.content?.trim();
      if (!rawContent) {
        return {
          drafts: [],
          modelUsed: `${llm.provider} (${llm.model})`,
          errorReason: `${llm.provider} 返回内容为空`
        };
      }

      const cleanedJson = rawContent.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleanedJson);
      const list = Array.isArray(parsed.drafts) ? parsed.drafts : [];
      if (list.length === 0) {
        return {
          drafts: [],
          modelUsed: `${llm.provider} (${llm.model})`,
          errorReason: `${llm.provider} 未按预期 JSON 格式返回草稿列表`
        };
      }

      const expectedCount = isTriSync ? 3 : params.count;
      return {
        modelUsed: `${llm.provider} (${llm.model})`,
        drafts: list
          .slice(0, expectedCount)
          .map((d: any, idx: number) => {
            const p = isTriSync
              ? (['x', 'xiaohongshu', 'wechat'].includes(d.targetPlatform)
                  ? (d.targetPlatform as PlatformId)
                  : PLATFORM_ORDER[idx % 3])
              : params.targetPlatform;
            const rawTags = Array.isArray(d.tags)
              ? d.tags.map((t: any) => String(t).trim()).filter(Boolean)
              : extractHashtags(String(d.mainText || ''));
            return {
              targetPlatform: p,
              title: String(d.title || '').trim(),
              tags: rawTags.map((t: string) => (t.startsWith('#') ? t : `#${t}`)),
              angle: String(d.angle || `${PLATFORM_SPECS[p].shortName} · 切入角度 #${idx + 1}`),
              mainText: String(d.mainText || '').trim(),
              firstComment: String(d.firstComment || '').trim()
            };
          })
          .filter((d: any) => d.mainText.length > 0)
      };
    } catch (err: any) {
      const reason = err?.name === 'AbortError'
        ? `${llm.provider} 请求超时（35 秒）`
        : `${llm.provider} 调用异常（${String(err?.message || '网络或解析失败').slice(0, 80)}）`;
      return {
        drafts: [],
        modelUsed: `${llm.provider} (${llm.model})`,
        errorReason: reason
      };
    }
  }

  /**
   * 构造可直接复制到 ChatGPT / Claude / Grok 网页版的专属提示词（支持单平台或三平台一源多发）
   */
  public static buildGptBridgePrompt(params: {
    creatorHandle: string;
    hotspotTitle: string;
    hotspotContent: string;
    targetPlatform?: PlatformId;
    goalType: StudioGoalType;
    goalDetail?: string;
  }): string {
    const { styleExamples, recentSummaries } = this.getCreatorStyleContext(params.creatorHandle);
    const goalMeta = GOAL_INSTRUCTIONS[params.goalType] || GOAL_INSTRUCTIONS.engagement;
    const isTriSync = params.goalType === 'tri_platform_sync';
    const platform = inferPlatformFromGoal(params.goalType, params.targetPlatform);
    const spec = PLATFORM_SPECS[platform];

    const header = isTriSync
      ? `请帮我把下面这个主题/热点做【一源多发】，一次写出 3 个平台的原生适配版本（严禁把同一段话机械复制三遍）：\n1) X (Twitter) 主帖 + 自带首评（120–240字、强钩子、零外链、0–2标签）\n2) 小红书科普图文笔记（≤20字标题 + 3:4 4页配图分镜 + 250–600字清单正文 + 4–6个#标签 + 站内引导置顶首评）\n3) 微信公众号深度图文（15–28字标题 + 100字内摘要 + 带 ## 小标题的 800–1500字长文 + 文末留言/在看引导）`
      : `请帮我结合下面这个热点，写出 3 条符合我平时风格的【${spec.name}】中文内容（${spec.idealLengthLabel}；每条附带${
          platform === 'wechat' ? ' 1 段 100 字内推送摘要' : ' 1 句我自己发在评论区第一条的互动引导语'
        }）：`;

    return [
      header,
      '',
      `【核心素材】`,
      `${params.hotspotTitle ? params.hotspotTitle + '\n' : ''}${params.hotspotContent}`,
      '',
      `【本次创作目标】：${goalMeta.label}${params.goalDetail ? `（${params.goalDetail}）` : ''}`,
      `${goalMeta.guide}`,
      '',
      isTriSync
        ? `【三平台配图与规范提醒】\n- X：${PLATFORM_SPECS.x.imageRatio}\n- 小红书：${PLATFORM_SPECS.xiaohongshu.imageRatio}（严禁加微信/外链）\n- 公众号：${PLATFORM_SPECS.wechat.imageRatio}（不放裸露外链）`
        : `【${spec.name} 平台规则】\n${spec.contentFormula.map(f => `- ${f}`).join('\n')}`,
      '',
      styleExamples.length > 0
        ? `【我的历史推文风格样本（请模仿语气、句长和节奏，不要照抄）】\n${styleExamples.slice(0, 4).map((s, i) => `样本${i + 1}：${s}`).join('\n\n')}`
        : `【风格要求】：口语化、像真人聊天、去 AI 味、不说教、给普通人能立刻照抄的具体动作。`,
      recentSummaries.length > 0
        ? `\n【近期已发过，请避开重复角度】：\n${recentSummaries.slice(0, 5).map(s => `- ${s}`).join('\n')}`
        : ''
    ]
      .filter(Boolean)
      .join('\n');
  }

  private static buildFallbackDraftForPlatform(params: {
    platform: PlatformId;
    goalType: StudioGoalType;
    goalDetail: string;
    hotspotTitle: string;
    hotspotContent: string;
    idx: number;
  }): {
    targetPlatform: PlatformId;
    title: string;
    tags: string[];
    angle: string;
    mainText: string;
    firstComment: string;
  } {
    const topicShort = params.hotspotTitle.slice(0, 22);
    const goalMeta = GOAL_INSTRUCTIONS[params.goalType] || GOAL_INSTRUCTIONS.engagement;

    if (params.platform === 'xiaohongshu' || params.goalType === 'xhs_repurpose') {
      const xhsAngles = [
        '小红书科普 · 小白秒懂大白话图解版',
        '小红书科普 · 避坑清单与省钱实操版',
        '小红书科普 · 场景痛点+3步上手教程版'
      ];
      const title = `小白秒懂！3步搞定${topicShort.slice(0, 11)}`;
      const tags = ['#AI干货', '#效率工具', '#AI实操', '#普通人学AI', '#避坑指南'];
      return {
        targetPlatform: 'xiaohongshu',
        title,
        tags,
        angle: xhsAngles[params.idx % xhsAngles.length],
        mainText: [
          `【小红书标题建议】${title}`,
          '',
          `很多同学一碰到「${topicShort}」就一头雾水，其实拆成普通人日常场景一下就懂了：`,
          '',
          `📌 1. 为什么多数人第一步就踩坑？`,
          `直接硬套复杂概念，忽略了核心前提和真实使用场景。`,
          '',
          `📌 2. 大白话 3 步实操清单（直接抄作业）`,
          `✅ 第 1 步：先把目标与核心限制写清楚，不要笼统提问；`,
          `✅ 第 2 步：拿一个最小真实案例跑通验证，记录翻车点；`,
          `✅ 第 3 步：把有效步骤存成固定模板，下次直接复用。`,
          params.goalDetail ? `✅ 补充重点：${params.goalDetail}` : '',
          '',
          `🖼 3:4 竖版配图分镜建议：`,
          `P1 痛点大字封面｜P2 常见错误做法 ❌｜P3 3 步正确清单 ✅｜P4 一图总结抄作业`,
          '',
          `先点赞收藏防丢，评论区聊聊你用这一招时最卡哪一步？`,
          tags.join(' ')
        ]
          .filter(Boolean)
          .join('\n'),
        firstComment: '想看这一步的完整图解拆解或下一期进阶案例，评论区留言你最想看的场景，我按点赞最高先写！'
      };
    }

    if (params.platform === 'wechat' || params.goalType === 'wechat_deep') {
      const wxAngles = [
        '公众号深度 · 痛点拆解 + 底层原理 + 落地清单',
        '公众号深度 · 踩坑复盘与正反案例对比',
        '公众号深度 · 普通人可抄作业的系统方法论'
      ];
      const title = `把「${topicShort}」用人话讲透：普通人少走弯路的 3 步实操法`;
      return {
        targetPlatform: 'wechat',
        title,
        tags: ['#AI实践', '#效率工作流', '#深度拆解'],
        angle: wxAngles[params.idx % wxAngles.length],
        mainText: [
          `# ${title}`,
          '',
          `> 封面建议（2.35:1 头图 900×383）：主标题居中放「${topicShort.slice(0, 14)} 避坑与实操」，文内可插入 4:3 原理对比图。`,
          '',
          `## 01｜先说一个高频踩坑场景`,
          `最近在研究「${params.hotspotTitle}」时，我发现绝大多数人卡住的并不是工具不够强，而是把“听说过概念”当成了“跑通了闭环”。`,
          params.hotspotContent.slice(0, 180),
          '',
          `## 02｜用大白话拆清底层逻辑`,
          `如果抛开晦涩术语，这件事背后其实只绕着两个核心变量转：输入信息是否清晰、验证反馈是否闭环。把这两个环节理顺，效果立刻就会拉开差距。`,
          params.goalDetail ? `本次重点聚焦：${params.goalDetail}。` : '',
          '',
          `## 03｜普通人今天就能照抄的 3 步落地清单`,
          `1. **明确边界与对象**：动手前先写清楚“给谁用、解决什么具体痛点、输出长什么样”。`,
          `2. **做正反对照验证**：拿同一份素材对比旧做法与新做法，只保留真正提效的步骤。`,
          `3. **沉淀为可复用模板**：把这次踩过的坑写进个人知识库，下次避免在同一个地方摔两次。`,
          '',
          `## 写在最后`,
          `技术每天都在更新，但能帮普通人真正省时间、出结果的永远是“听得懂、抄得走、能验证”的方法。`,
          `你平时在「${topicShort}」这件事上踩过最深的一个坑是什么？欢迎在评论区留言交流，觉得有帮助也欢迎点个「在看」或转发给需要的朋友。`
        ]
          .filter(Boolean)
          .join('\n'),
        firstComment: `【公众号摘要建议（≤120字）】围绕「${topicShort}」拆解高频踩坑原因与底层逻辑，附 3 步普通人今天就能照抄的落地清单，看完少走弯路。`
      };
    }

    if (params.goalType === 'reply_value') {
      const replyAngles = [
        '大 V 热评 · 实战踩坑补充视角（45-90字）',
        '大 V 热评 · 量化数据/成本对比视角（45-90字）',
        '大 V 热评 · 延伸追问与共鸣视角（45-90字）'
      ];
      return {
        targetPlatform: 'x',
        title: '',
        tags: [],
        angle: replyAngles[params.idx % replyAngles.length],
        mainText: [
          `你提到「${params.hotspotTitle.slice(0, 28)}」这个点非常戳中痛点。`,
          params.goalDetail
            ? `我最近在做 ${params.goalDetail} 时也踩过同款坑：真正卡住效率的往往不是工具本身，而是落地前没跑通最小闭环。`
            : `我自己在实操里也验证过，光看概念很容易掉进无效折腾，把第一步成本和反馈周期压到最低才是关键。`,
          `好奇问一句：你在实际跑这条链路时，目前最耗时间的是哪一环？`
        ].join(''),
        firstComment: ''
      };
    }

    const xAngles = [
      `${goalMeta.label} · 个人真实视角切入`,
      `${goalMeta.label} · 反常识痛点拆解`,
      `${goalMeta.label} · 互动提问与需求验证`
    ];
    return {
      targetPlatform: 'x',
      title: '',
      tags: [],
      angle:
        params.goalType === 'tri_platform_sync'
          ? 'X 主帖 · 强钩子观点破圈版（零外链）'
          : xAngles[params.idx % xAngles.length],
      mainText: [
        params.goalType === 'tri_platform_sync'
          ? `围绕「${params.hotspotTitle}」，很多人第一步就搞反了重点。`
          : `【待润色草稿 #${params.idx + 1}｜目标：${goalMeta.label}】`,
        params.goalType === 'tri_platform_sync' ? '' : `热点切入：${params.hotspotTitle}`,
        params.goalDetail ? `聚焦方向：${params.goalDetail}` : '',
        '',
        `1. 先抛个人第一反应：这件事最值得注意的其实是背后的用户痛点，而不是表面术语。`,
        `2. 结合你的真实经历补充 2 句具体细节或正反对比结果。`,
        params.goalType === 'app_validation'
          ? `3. 需求试探：如果做一个极简小工具/APP 专门解决这个卡点，你最希望它帮你省掉哪一步？`
          : `3. 互动收尾：你平时遇到这种情况一般怎么处理？评论区聊聊？`
      ]
        .filter(Boolean)
        .join('\n'),
      firstComment:
        params.goalType === 'app_validation'
          ? '我最近也在顺手整理这类痛点，想听听大家最真实的吐槽，点赞最高的痛点我先做个极简原型试试。'
          : '顺手补一个我的实操习惯：先拿最小样本测完再铺开，你们偏向保守观望还是直接上手实测？'
    };
  }

  /**
   * 根据热点 + 目标生成多版待发文案（支持单平台多切角，或三平台一源多发同步；自动过原创性查重与合规审核）
   */
  public static async generateDrafts(options: GenerateStudioDraftOptions): Promise<{
    drafts: StudioDraft[];
    llmUsed: boolean;
    notice?: string;
    gptBridgePrompt: string;
    syncGroupId?: string;
  }> {
    const db = getDb();
    const now = new Date().toISOString();
    const isTriSync = options.goalType === 'tri_platform_sync';
    const count = isTriSync ? 3 : Math.min(Math.max(options.count || 3, 1), 5);
    const resolvedPlatform = inferPlatformFromGoal(options.goalType, options.targetPlatform);
    const syncGroupId = isTriSync
      ? `sync_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
      : undefined;

    let hotspotTitle = (options.hotspotTitle || '').trim();
    let hotspotContent = (options.hotspotText || '').trim();
    const hotspotId = options.hotspotId;

    if (hotspotId && !hotspotContent) {
      const row = db.prepare('SELECT * FROM hotspot_inbox WHERE id = ?').get(hotspotId) as any;
      if (row) {
        hotspotTitle = row.title;
        hotspotContent = row.content;
      }
    }

    if (!hotspotContent) {
      throw new Error('请先选择一条热点或输入热点/想法内容');
    }

    if (!hotspotTitle) {
      hotspotTitle = hotspotContent.split(/\r?\n/)[0].slice(0, 50);
    }

    const goalDetail = (options.goalDetail || '').trim();
    const { styleExamples, recentSummaries } = this.getCreatorStyleContext(options.creatorHandle);

    const gptBridgePrompt = this.buildGptBridgePrompt({
      creatorHandle: options.creatorHandle,
      hotspotTitle,
      hotspotContent,
      targetPlatform: resolvedPlatform,
      goalType: options.goalType,
      goalDetail
    });

    const llmResponse = await this.callLlmForDrafts({
      hotspotTitle,
      hotspotContent,
      targetPlatform: resolvedPlatform,
      goalType: options.goalType,
      goalDetail,
      styleExamples,
      recentSummaries,
      count
    });

    let rawDrafts: Array<{
      targetPlatform: PlatformId;
      title: string;
      tags: string[];
      angle: string;
      mainText: string;
      firstComment: string;
    }>;
    let modelUsed = 'unconfigured';
    let notice: string | undefined;

    if (llmResponse && llmResponse.drafts.length > 0) {
      rawDrafts = llmResponse.drafts;
      modelUsed = llmResponse.modelUsed;
    } else {
      notice = llmResponse?.errorReason
        ? `已检测到模型配置，但调用失败：${llmResponse.errorReason}。系统已降级为你生成结构化待润色骨架，你也可点击“免 Key 一键复制专属 Prompt”。`
        : '尚未在服务端 .env.local 配置 DEEPSEEK_API_KEY。以下为基于你选定目标生成的结构化待润色骨架；填入 DEEPSEEK_API_KEY 后将自动按你的风格直接出成品，也可点击“免 Key 一键复制专属 Prompt”。';

      if (isTriSync) {
        rawDrafts = PLATFORM_ORDER.map((platform, idx) =>
          this.buildFallbackDraftForPlatform({
            platform,
            goalType: 'tri_platform_sync',
            goalDetail,
            hotspotTitle,
            hotspotContent,
            idx
          })
        );
      } else {
        rawDrafts = Array.from({ length: count }).map((_, idx) =>
          this.buildFallbackDraftForPlatform({
            platform: resolvedPlatform,
            goalType: options.goalType,
            goalDetail,
            hotspotTitle,
            hotspotContent,
            idx
          })
        );
      }
    }

    const insertStmt = db.prepare(`
      INSERT INTO studio_drafts (
        id, creator_handle, hotspot_id, hotspot_title, target_platform,
        draft_title, tags_json, sync_group_id, goal_type, goal_detail,
        angle, main_text, first_comment, originality_score, originality_status,
        compliance_status, compliance_notes, model_used, status,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, 'ready',
        ?, ?
      )
    `);

    const savedDrafts: StudioDraft[] = [];

    for (const item of rawDrafts) {
      const id = `sd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const orig = await OriginalityService.auditContent({
        creatorHandle: options.creatorHandle,
        text: item.mainText
      });
      const comp = ComplianceEngineService.auditContent({
        text: item.mainText,
        creatorHandle: options.creatorHandle
      });

      const originalityScore = 100 - orig.duplicateScore;
      const originalityStatus = orig.isOriginal ? 'passed' : 'flagged';
      const complianceNotes = comp.violations.map(v => `${v.ruleName}: ${v.explanation}`);

      insertStmt.run(
        id,
        options.creatorHandle,
        hotspotId || null,
        hotspotTitle,
        item.targetPlatform,
        item.title || '',
        JSON.stringify(item.tags || []),
        syncGroupId || null,
        options.goalType,
        goalDetail,
        item.angle,
        item.mainText,
        item.firstComment,
        originalityScore,
        originalityStatus,
        comp.status,
        JSON.stringify(complianceNotes),
        modelUsed,
        now,
        now
      );

      savedDrafts.push({
        id,
        creatorHandle: options.creatorHandle,
        hotspotId,
        hotspotTitle,
        targetPlatform: item.targetPlatform,
        title: item.title || undefined,
        tags: item.tags || [],
        syncGroupId,
        goalType: options.goalType,
        goalDetail,
        angle: item.angle,
        mainText: item.mainText,
        firstComment: item.firstComment,
        originalityScore,
        originalityStatus,
        complianceStatus: comp.status,
        complianceNotes,
        modelUsed,
        status: 'ready',
        createdAt: now,
        updatedAt: now
      });
    }

    return {
      drafts: savedDrafts,
      llmUsed: Boolean(llmResponse && llmResponse.drafts.length > 0),
      notice,
      gptBridgePrompt,
      syncGroupId
    };
  }

  /**
   * 列出当前账号的待发文案与已发布记录（支持按平台筛选）
   */
  public static listDrafts(
    creatorHandle: string,
    filterStatus?: 'ready' | 'published',
    platform?: PlatformId
  ): StudioDraft[] {
    const db = getDb();
    let sql = 'SELECT * FROM studio_drafts WHERE creator_handle = ?';
    const params: any[] = [creatorHandle];

    if (filterStatus === 'published') {
      sql += " AND status = 'published'";
    } else if (filterStatus === 'ready') {
      sql += " AND status != 'published'";
    }

    if (platform && ['x', 'xiaohongshu', 'wechat'].includes(platform)) {
      sql += " AND COALESCE(target_platform, 'x') = ?";
      params.push(platform);
    }

    sql += ' ORDER BY created_at DESC LIMIT 60';
    const rows = db.prepare(sql).all(...params) as any[];

    return rows.map(r => this.mapDraftRow(r));
  }

  /**
   * 标记已复制或已发布；标记“已发布”时自动写入 knowledge_posts 知识库防重！
   */
  public static markDraftAction(
    draftId: string,
    action: 'copy' | 'publish' | 'unpublish',
    publishedUrl?: string
  ): StudioDraft | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM studio_drafts WHERE id = ?').get(draftId) as any;
    if (!row) return null;

    const now = new Date().toISOString();

    if (action === 'copy') {
      const nextStatus = row.status === 'published' ? 'published' : 'copied';
      db.prepare(`
        UPDATE studio_drafts SET status = ?, copied_at = ?, updated_at = ? WHERE id = ?
      `).run(nextStatus, now, now, draftId);
    } else if (action === 'publish') {
      if (row.compliance_status === 'BLOCKED') {
        throw new Error('该文案已被合规引擎标记为高风险 (BLOCKED)，禁止标记发布');
      }

      const safePublishedUrl = sanitizeHttpUrl(publishedUrl);

      db.prepare(`
        UPDATE studio_drafts
        SET status = 'published', published_at = ?, published_url = ?, updated_at = ?
        WHERE id = ?
      `).run(now, safePublishedUrl, now, draftId);

      // 若关联了热点，标记热点为已使用
      if (row.hotspot_id) {
        db.prepare(`UPDATE hotspot_inbox SET status = 'used', updated_at = ? WHERE id = ?`).run(now, row.hotspot_id);
      }

      // 关键闭环：自动同步写入长期知识库 knowledge_posts，后续生成与查重自动避开！
      KnowledgeImporterService.importPosts(
        row.creator_handle,
        [{
          postId: `studio_${draftId}`,
          originalText: row.main_text,
          publishedAt: now,
          originalUrl: safePublishedUrl,
          theme: row.hotspot_title || row.angle,
          status: 'published'
        }],
        'manual'
      );
    } else if (action === 'unpublish') {
      db.prepare(`
        UPDATE studio_drafts SET status = 'ready', published_at = NULL, updated_at = ? WHERE id = ?
      `).run(now, draftId);
    }

    const updated = db.prepare('SELECT * FROM studio_drafts WHERE id = ?').get(draftId) as any;
    return this.mapDraftRow(updated);
  }

  /**
   * 在线编辑草稿标题、正文、首评或标签，并自动重跑原创性查重与合规审核
   */
  public static async updateDraft(
    draftId: string,
    patch: { title?: string; tags?: string[]; mainText?: string; firstComment?: string }
  ): Promise<StudioDraft | null> {
    const db = getDb();
    const row = db.prepare('SELECT * FROM studio_drafts WHERE id = ?').get(draftId) as any;
    if (!row) return null;

    const nextTitle =
      patch.title !== undefined ? patch.title.trim() : String(row.draft_title || '');
    const nextMainText =
      patch.mainText !== undefined ? patch.mainText.trim() : String(row.main_text || '');
    const nextFirstComment =
      patch.firstComment !== undefined ? patch.firstComment.trim() : String(row.first_comment || '');
    const nextTags =
      patch.tags !== undefined
        ? patch.tags.map(t => t.trim()).filter(Boolean)
        : JSON.parse(row.tags_json || '[]');

    if (!nextMainText) {
      throw new Error('推文正文不能为空');
    }

    const orig = await OriginalityService.auditContent({
      creatorHandle: row.creator_handle,
      text: nextMainText
    });
    const comp = ComplianceEngineService.auditContent({
      text: nextMainText,
      creatorHandle: row.creator_handle
    });

    const originalityScore = 100 - orig.duplicateScore;
    const originalityStatus = orig.isOriginal ? 'passed' : 'flagged';
    const complianceNotes = comp.violations.map(v => `${v.ruleName}: ${v.explanation}`);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE studio_drafts
      SET draft_title = ?, tags_json = ?, main_text = ?, first_comment = ?,
          originality_score = ?, originality_status = ?,
          compliance_status = ?, compliance_notes = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      nextTitle,
      JSON.stringify(nextTags),
      nextMainText,
      nextFirstComment,
      originalityScore,
      originalityStatus,
      comp.status,
      JSON.stringify(complianceNotes),
      now,
      draftId
    );

    const updated = db.prepare('SELECT * FROM studio_drafts WHERE id = ?').get(draftId) as any;
    return this.mapDraftRow(updated);
  }

  private static mapDraftRow(row: any): StudioDraft {
    const targetPlatform = (['x', 'xiaohongshu', 'wechat'].includes(row.target_platform)
      ? row.target_platform
      : inferPlatformFromGoal(row.goal_type)) as PlatformId;
    let parsedTags: string[] = [];
    try {
      parsedTags = JSON.parse(row.tags_json || '[]');
    } catch {
      parsedTags = [];
    }

    return {
      id: row.id,
      creatorHandle: row.creator_handle,
      hotspotId: row.hotspot_id || undefined,
      hotspotTitle: row.hotspot_title,
      targetPlatform,
      title: row.draft_title || undefined,
      tags: Array.isArray(parsedTags) ? parsedTags : [],
      syncGroupId: row.sync_group_id || undefined,
      goalType: row.goal_type,
      goalDetail: row.goal_detail,
      angle: row.angle,
      mainText: row.main_text,
      firstComment: row.first_comment,
      originalityScore: row.originality_score,
      originalityStatus: row.originality_status,
      complianceStatus: row.compliance_status,
      complianceNotes: JSON.parse(row.compliance_notes || '[]'),
      modelUsed: row.model_used,
      status: row.status,
      copiedAt: row.copied_at || undefined,
      publishedAt: row.published_at || undefined,
      publishedUrl: row.published_url || undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  public static deleteDraft(draftId: string): boolean {
    const db = getDb();
    const res = db.prepare('DELETE FROM studio_drafts WHERE id = ?').run(draftId);
    return Number(res.changes) > 0;
  }
}
