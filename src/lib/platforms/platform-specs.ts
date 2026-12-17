import { PlatformId, StudioGoalType } from '@/types';

export interface PlatformSpec {
  id: PlatformId;
  name: string;
  shortName: string;
  tagline: string;
  positioning: string;
  imageRatio: string;
  imageSpecDetail: string;
  cadenceAdvice: string;
  idealLengthLabel: string;
  publishUrl: string;
  publishButtonLabel: string;
  accentClass: string;
  badgeClass: string;
  contentFormula: string[];
}

export interface PlatformHealthResult {
  platform: PlatformId;
  level: 'good' | 'warn';
  hints: string[];
  charCount: number;
  tagCount: number;
}

export const PLATFORM_ORDER: PlatformId[] = ['x', 'xiaohongshu', 'wechat'];

export const PLATFORM_SPECS: Record<PlatformId, PlatformSpec> = {
  x: {
    id: 'x',
    name: 'X (Twitter)',
    shortName: 'X',
    tagline: '观点破圈 · 实时讨论 · 极简一图看懂',
    positioning: '用强钩子短文 + 一图看懂对比卡快速拿公域曝光与同行互动，靠首评补干货、靠大 V 评论借势导流',
    imageRatio: '4:3 / 16:9 横版',
    imageSpecDetail: '单张高信息密度原理图或左右对比卡（浅米白底 + 深蓝文字 + 右下角水印），信息流里 1 秒读懂',
    cadenceAdvice: '稳健 1–2 篇/天（间隔 ≥ 6h），冲刺 3–5 篇/天（间隔 ≥ 2h），辅以高价值热评',
    idealLengthLabel: '120–260 字（首评补细节）',
    publishUrl: 'https://x.com/compose/post',
    publishButtonLabel: '去 X 手动发布',
    accentClass: 'text-cyan-300 border-cyan-500/35 bg-cyan-500/10',
    badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/35',
    contentFormula: [
      '首行强钩子：反常识现象 / 踩坑反转 / 痛点直击',
      '正文短句分行：只讲 1 个核心结论，绝不写教科书长段',
      '主帖零外链、0–2 个 #标签，外链与延伸解释放自带首评',
      '结尾抛 1 个具体开放问题，拉高评论率与停留时长'
    ]
  },
  xiaohongshu: {
    id: 'xiaohongshu',
    name: '小红书',
    shortName: '小红书',
    tagline: '视觉收藏流 · 小白抄作业 · 搜索长尾',
    positioning: '把硬核 AI 原理翻译成“小白 30 秒抄作业”的竖版多图笔记，主打高收藏、高赞藏比与搜索长尾流量',
    imageRatio: '3:4 竖版多图（建议 4–6 页）',
    imageSpecDetail: 'P1 痛点大字封面 → P2 反面踩坑 ❌ → P3 正确实操步骤 ✅ → P4 总结抄作业清单（可复用 X 原理图裁切/重排为 3:4）',
    cadenceAdvice: '日更 1 篇或每周 3–5 篇高质量收藏型图文笔记，重点打磨封面标题与搜索关键词',
    idealLengthLabel: '标题 ≤ 20 字 · 正文 250–650 字 · 3–6 标签',
    publishUrl: 'https://creator.xiaohongshu.com/publish/publish',
    publishButtonLabel: '去小红书创作平台发布',
    accentClass: 'text-rose-300 border-rose-500/35 bg-rose-500/10',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/35',
    contentFormula: [
      '封面 & 标题 ≤ 20 字：痛点 + 数字/反差 + 明确获得感',
      '正文强结构：痛点场景 → 大白话拆解 → 3 步实操清单 → 避坑提醒',
      '文末自然加 3–6 个精准搜索 #标签，避免无关热门词堆砌',
      '严禁直接出现“加微信 / VX / 外部链接”等导流敏感词，用置顶首评做站内互动'
    ]
  },
  wechat: {
    id: 'wechat',
    name: '微信公众号',
    shortName: '公众号',
    tagline: '深度信任沉淀 · 搜一搜长尾 · 商业承接',
    positioning: '将 X 的高频灵感与小红书的实操清单升级为有深度、有案例、可反复检索的完整图文长文，建立长期专业信任与私域/咨询承接',
    imageRatio: '2.35:1 头图封面 + 文内 4:3 配图',
    imageSpecDetail: '封面 900×383px（2.35:1，居中安全区放 1:1 缩略图标题），文内直接复用 X 创作的 4:3 高清科普图做视觉锚点',
    cadenceAdvice: '每周 2–3 篇深度图文（或每日短图文 + 每周 1 篇合集长文），持续沉淀搜一搜关键词',
    idealLengthLabel: '摘要 ≤ 120 字 · 正文 800–1800 字',
    publishUrl: 'https://mp.weixin.qq.com/',
    publishButtonLabel: '去公众号后台排版发布',
    accentClass: 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35',
    contentFormula: [
      '标题兼顾点击与“搜一搜”关键词（痛点疑问句 / 认知反差句）',
      '配 60–120 字精炼摘要，决定转发卡片与推送列表点击率',
      '正文采用清晰小标题（01 / 02 / 03 或 ##）分段，每段 3–5 行适配手机阅读',
      '文末给“核心一句话总结 + 互动留言问题 + 引导在看/星标”，不放裸露不可点外链'
    ]
  }
};

export function inferPlatformFromGoal(goalType: StudioGoalType, explicit?: PlatformId): PlatformId {
  if (explicit && ['x', 'xiaohongshu', 'wechat'].includes(explicit)) {
    return explicit;
  }
  if (goalType === 'xhs_repurpose') return 'xiaohongshu';
  if (goalType === 'wechat_deep') return 'wechat';
  return 'x';
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#[\w\u4e00-\u9fa5\-]+/g) || [];
  return Array.from(new Set(matches));
}

/**
 * 统一三平台规则与曝光健康度体检仪（X / 小红书 / 微信公众号独立规则）
 */
export function evaluatePlatformReachHealth(params: {
  text: string;
  platform: PlatformId;
  goalType?: StudioGoalType;
  title?: string;
  tags?: string[];
}): PlatformHealthResult {
  const clean = (params.text || '').trim();
  const title = (params.title || '').trim();
  const hints: string[] = [];
  const inlineTags = extractHashtags(clean);
  const mergedTagCount = Math.max(inlineTags.length, (params.tags || []).length);

  if (params.platform === 'x') {
    if (params.goalType === 'reply_value') {
      if (clean.length < 35) {
        hints.push(`当前仅 ${clean.length} 字，偏短易被判为低价值水评，建议扩写至 45–95 字并补充实战细节。`);
      }
      if (clean.length > 160) {
        hints.push('评论偏长，建议精简在 45–110 字内，前两句直接给信息增量。');
      }
      if (!/[？?]/.test(clean) && !/(踩坑|数据|测试|成本|对比|实战|实测)/.test(clean)) {
        hints.push('建议补充 1 个自己的实战细节或结尾轻提问，更容易吸引大 V 互动与主页点击。');
      }
      return {
        platform: 'x',
        level: hints.length > 0 ? 'warn' : 'good',
        hints,
        charCount: clean.length,
        tagCount: mergedTagCount
      };
    }

    if (/(?:https?:\/\/|t\.me\/)/i.test(clean)) {
      hints.push('主帖含外部链接会触发 X 算法降权，建议把外链/群链移至评论区首评。');
    }
    if (mergedTagCount > 2) {
      hints.push(`当前包含 ${mergedTagCount} 个 #标签，建议精简至 0–2 个以防被降权。`);
    }
    if (!/[？?]/.test(clean)) {
      hints.push('结尾缺少互动问句，建议加一句具体提问“递话筒”拉高评论率。');
    }
    if (clean.length < 40) {
      hints.push('主帖内容偏短，避免发无信息量的预告帖或碎碎念。');
    }

    return {
      platform: 'x',
      level: hints.length > 0 ? 'warn' : 'good',
      hints,
      charCount: clean.length,
      tagCount: mergedTagCount
    };
  }

  if (params.platform === 'xiaohongshu') {
    const inferredTitle = title || clean.split(/\r?\n/)[0]?.replace(/^【小红书标题建议】/, '').trim() || '';
    if (!inferredTitle) {
      hints.push('缺少小红书标题，建议补充 12–20 字内带痛点或数字钩子的标题。');
    } else if (inferredTitle.length > 22) {
      hints.push(`标题当前 ${inferredTitle.length} 字，小红书标题上限 20 字，建议精简防止截断。`);
    }

    if (/(?:https?:\/\/|t\.me\/|加微信|加v|加vx|微信号|私信领|公众号搜)/i.test(clean)) {
      hints.push('检测到疑似站外导流/外链措辞（如外链、加微信、私信领），小红书易触发限流或违规提醒，建议删除或改为纯站内互动。');
    }

    if (mergedTagCount < 3) {
      hints.push(`当前仅有 ${mergedTagCount} 个 #标签，小红书建议配置 3–6 个精准搜索词标签以拿长尾搜索流量。`);
    } else if (mergedTagCount > 10) {
      hints.push(`当前 #标签 达到 ${mergedTagCount} 个，建议精简至 3–8 个核心词避免被判堆砌。`);
    }

    if (clean.length > 950) {
      hints.push(`正文 ${clean.length} 字接近小红书 1000 字上限，建议精简并将步骤放到 3:4 图片里。`);
    } else if (clean.length < 100) {
      hints.push('小红书正文偏短，建议按“痛点 → 大白话拆解 → 实操清单”补充至 250–600 字以提升收藏率。');
    }

    return {
      platform: 'xiaohongshu',
      level: hints.length > 0 ? 'warn' : 'good',
      hints,
      charCount: clean.length,
      tagCount: mergedTagCount
    };
  }

  // WeChat Official Account (微信公众号)
  const effectiveTitle = title || clean.split(/\r?\n/)[0]?.replace(/^#\s*/, '').trim() || '';
  if (!effectiveTitle) {
    hints.push('缺少公众号主标题，建议准备 1 个包含核心搜索词与痛点反差的标题（建议 14–28 字）。');
  } else if (effectiveTitle.length > 36) {
    hints.push(`主标题当前 ${effectiveTitle.length} 字偏长，建议控制在 15–30 字内避免折叠截断。`);
  }

  if (clean.length < 400) {
    hints.push(`正文仅 ${clean.length} 字，微信公众号更偏好结构完整的深度图文（建议 800–1800 字，或明确标注为“小绿书/短图文”）。`);
  }

  const hasHeadings = /(?:^|\n)(?:#{2,3}\s+|(?:0[1-9]|[一二三四五]、)|【[^】]{2,18}】)/.test(clean);
  if (!hasHeadings) {
    hints.push('缺少清晰的小节标题（如 ## 01 ... 或 一、...），建议分段加小标题提升手机端完读率。');
  }

  if (/https?:\/\/\S+/i.test(clean)) {
    hints.push('公众号正文不支持直接点击外部裸链，建议移至“阅读原文”或改为清晰文字指引。');
  }

  if (!/(留言|评论|在看|点赞|收藏|转发|你怎么看|欢迎)/.test(clean)) {
    hints.push('文末缺少互动/在看引导，建议加 1 句具体提问提升留言与分享率。');
  }

  return {
    platform: 'wechat',
    level: hints.length > 0 ? 'warn' : 'good',
    hints,
    charCount: clean.length,
    tagCount: mergedTagCount
  };
}
