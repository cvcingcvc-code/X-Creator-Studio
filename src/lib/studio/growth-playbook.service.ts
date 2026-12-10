import { getDb } from '@/lib/db/client';
import { StudioGoalType } from '@/types';

export interface DailyGrowthSnapshot {
  date: string;
  mainPosts: { done: number; target: number };
  valueReplies: { done: number; target: number };
  xhsRepurposed: { done: number; target: number };
  unfollowed: { done: number; target: number; safeMax: number; warning?: string };
}

export interface ReplyTargetAccount {
  id: string;
  creatorHandle: string;
  targetHandle: string;
  note: string;
  profileUrl: string;
  createdAt: string;
}

export interface ReachHealthCheck {
  level: 'good' | 'warn';
  hints: string[];
}

export type GrowthMetricKey = 'mainPosts' | 'valueReplies' | 'xhsRepurposed' | 'unfollowed';

const METRIC_COLUMN_MAP: Record<GrowthMetricKey, string> = {
  mainPosts: 'main_posts_done',
  valueReplies: 'value_replies_done',
  xhsRepurposed: 'xhs_repurposed_done',
  unfollowed: 'unfollowed_count'
};

export class GrowthPlaybookService {
  public static getTodayDateStr(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private static ensureDailyRow(creatorHandle: string, logDate: string) {
    const db = getDb();
    const existing = db
      .prepare('SELECT * FROM daily_growth_logs WHERE creator_handle = ? AND log_date = ?')
      .get(creatorHandle, logDate) as any;

    if (existing) return existing;

    const now = new Date().toISOString();
    const id = `dg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    db.prepare(`
      INSERT INTO daily_growth_logs (
        id, creator_handle, log_date, main_posts_done, value_replies_done,
        xhs_repurposed_done, unfollowed_count, updated_at
      ) VALUES (?, ?, ?, 0, 0, 0, 0, ?)
    `).run(id, creatorHandle, logDate, now);

    return db
      .prepare('SELECT * FROM daily_growth_logs WHERE creator_handle = ? AND log_date = ?')
      .get(creatorHandle, logDate) as any;
  }

  /**
   * 获取今日实战曝光增长进度（自动合并 studio_drafts 今日发布数与手动打卡数）
   */
  public static getDailyGrowth(creatorHandle: string): DailyGrowthSnapshot {
    const db = getDb();
    const today = this.getTodayDateStr();
    const row = this.ensureDailyRow(creatorHandle, today);

    const draftMainPosts = (db.prepare(`
      SELECT count(*) as c FROM studio_drafts
      WHERE creator_handle = ? AND status = 'published'
        AND goal_type NOT IN ('reply_value', 'xhs_repurpose')
        AND published_at LIKE ?
    `).get(creatorHandle, `${today}%`) as { c: number }).c;

    const draftReplies = (db.prepare(`
      SELECT count(*) as c FROM studio_drafts
      WHERE creator_handle = ? AND status IN ('copied', 'published')
        AND goal_type = 'reply_value'
        AND updated_at LIKE ?
    `).get(creatorHandle, `${today}%`) as { c: number }).c;

    const draftXhs = (db.prepare(`
      SELECT count(*) as c FROM studio_drafts
      WHERE creator_handle = ? AND status IN ('copied', 'published')
        AND goal_type = 'xhs_repurpose'
        AND updated_at LIKE ?
    `).get(creatorHandle, `${today}%`) as { c: number }).c;

    const unfollowedDone = Number(row.unfollowed_count || 0);
    const unfollowSafeMax = 45;

    return {
      date: today,
      mainPosts: {
        done: Math.max(Number(row.main_posts_done || 0), Number(draftMainPosts || 0)),
        target: 2
      },
      valueReplies: {
        done: Math.max(Number(row.value_replies_done || 0), Number(draftReplies || 0)),
        target: 10
      },
      xhsRepurposed: {
        done: Math.max(Number(row.xhs_repurposed_done || 0), Number(draftXhs || 0)),
        target: 1
      },
      unfollowed: {
        done: unfollowedDone,
        target: 30,
        safeMax: unfollowSafeMax,
        warning:
          unfollowedDone >= unfollowSafeMax
            ? '今日取关已达安全上限（45 人），请明天再继续，避免触发 X 账号风控！'
            : undefined
      }
    };
  }

  /**
   * 打卡增减今日某项增长指标
   */
  public static adjustDailyMetric(
    creatorHandle: string,
    metric: GrowthMetricKey,
    delta: number
  ): DailyGrowthSnapshot {
    const db = getDb();
    const today = this.getTodayDateStr();
    const row = this.ensureDailyRow(creatorHandle, today);
    const col = METRIC_COLUMN_MAP[metric];
    if (!col) {
      throw new Error('不支持的打卡指标');
    }

    const clampedDelta = Math.max(-50, Math.min(50, Math.trunc(delta)));
    const nextVal = Math.max(0, Number(row[col] || 0) + clampedDelta);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE daily_growth_logs
      SET ${col} = ?, updated_at = ?
      WHERE creator_handle = ? AND log_date = ?
    `).run(nextVal, now, creatorHandle, today);

    return this.getDailyGrowth(creatorHandle);
  }

  /**
   * 列出当前账号维护的大 V 抢评雷达名单
   */
  public static listReplyTargets(creatorHandle: string): ReplyTargetAccount[] {
    const db = getDb();
    const rows = db.prepare(`
      SELECT * FROM reply_targets
      WHERE creator_handle = ?
      ORDER BY created_at DESC
      LIMIT 40
    `).all(creatorHandle) as any[];

    return rows.map(r => {
      const clean = String(r.target_handle || '').replace(/^@+/, '');
      return {
        id: r.id,
        creatorHandle: r.creator_handle,
        targetHandle: `@${clean}`,
        note: r.note || '',
        profileUrl: `https://x.com/${encodeURIComponent(clean)}`,
        createdAt: r.created_at
      };
    });
  }

  /**
   * 添加一个大 V 抢评目标账号（仅允许合法 X Handle）
   */
  public static addReplyTarget(
    creatorHandle: string,
    rawTargetHandle: string,
    note = ''
  ): ReplyTargetAccount {
    const cleaned = rawTargetHandle
      .trim()
      .replace(/^https?:\/\/(?:www\.)?(?:x\.com|twitter\.com)\//i, '')
      .replace(/^@+/, '')
      .split(/[/?#]/)[0]
      .trim();

    if (!/^[a-zA-Z0-9_]{1,30}$/.test(cleaned)) {
      throw new Error('请输入有效的 X 账号名（例如 @levelsio 或直接粘贴主页链接）');
    }

    const normalized = `@${cleaned}`;
    const db = getDb();
    const now = new Date().toISOString();

    const existing = db.prepare(
      'SELECT * FROM reply_targets WHERE creator_handle = ? AND lower(target_handle) = lower(?)'
    ).get(creatorHandle, normalized) as any;

    if (existing) {
      db.prepare('UPDATE reply_targets SET note = ? WHERE id = ?').run(note.trim().slice(0, 60), existing.id);
      return {
        id: existing.id,
        creatorHandle,
        targetHandle: existing.target_handle,
        note: note.trim().slice(0, 60),
        profileUrl: `https://x.com/${encodeURIComponent(cleaned)}`,
        createdAt: existing.created_at
      };
    }

    const id = `rt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    db.prepare(`
      INSERT INTO reply_targets (id, creator_handle, target_handle, note, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, creatorHandle, normalized, note.trim().slice(0, 60), now);

    return {
      id,
      creatorHandle,
      targetHandle: normalized,
      note: note.trim().slice(0, 60),
      profileUrl: `https://x.com/${encodeURIComponent(cleaned)}`,
      createdAt: now
    };
  }

  public static removeReplyTarget(id: string): boolean {
    const db = getDb();
    const res = db.prepare('DELETE FROM reply_targets WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  /**
   * X 曝光质量体检仪：基于真实运营诊断规则评估单条草稿的曝光友好度
   */
  public static evaluateDraftReachHealth(text: string, goalType: StudioGoalType): ReachHealthCheck {
    const clean = text.trim();
    const hints: string[] = [];

    if (goalType === 'reply_value') {
      if (clean.length < 35) {
        hints.push(`当前仅 ${clean.length} 字，偏短易被判为低价值水评，建议扩写至 45–95 字并补充实战细节。`);
      }
      if (clean.length > 160) {
        hints.push('评论偏长，建议精简在 45–110 字内，前两句直接给信息增量。');
      }
      if (!/[？?]/.test(clean) && !/(踩坑|数据|测试|成本|对比|实战|实测)/.test(clean)) {
        hints.push('建议补充 1 个自己的实战细节或结尾轻提问，更容易吸引大 V 互动与主页点击。');
      }
      return { level: hints.length > 0 ? 'warn' : 'good', hints };
    }

    if (goalType !== 'xhs_repurpose') {
      if (/(?:https?:\/\/|t\.me\/)/i.test(clean)) {
        hints.push('主帖含外部链接会触发 X 算法降权，建议把外链/群链移至评论区首评。');
      }
      const tags = clean.match(/#[\w\u4e00-\u9fa5]+/g) || [];
      if (tags.length > 2) {
        hints.push(`当前包含 ${tags.length} 个 #标签，建议精简至 0–2 个以防被降权。`);
      }
      if (!/[？?]/.test(clean)) {
        hints.push('结尾缺少互动问句，建议加一句具体提问“递话筒”拉高评论率。');
      }
      if (clean.length < 40) {
        hints.push('主帖内容偏短，避免发无信息量的预告帖或碎碎念。');
      }
    }

    return { level: hints.length > 0 ? 'warn' : 'good', hints };
  }
}
