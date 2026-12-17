import { getDb } from '@/lib/db/client';
import { PlatformId, StudioGoalType } from '@/types';
import {
  evaluatePlatformReachHealth,
  inferPlatformFromGoal
} from '@/lib/platforms/platform-specs';

export type OperationModeType = 'steady' | 'sprint' | 'custom';

export interface OperationModeConfig {
  creatorHandle: string;
  mode: OperationModeType;
  label: string;
  mainPostTarget: number;
  interactionTarget: number;
  cooldownHours: number;
  experimentStartDate: string;
  experimentDays: number;
  experimentCurrentDay: number;
  updatedAt: string;
}

export interface DailyMetricsLog {
  id: string;
  creatorHandle: string;
  logDate: string;
  platform: PlatformId;
  publishedCount: number | null;
  totalImpressions: number | null;
  verifiedImpressions: number | null;
  likes: number | null;
  bookmarks: number | null;
  replies: number | null;
  reposts: number | null;
  newFollowers: number | null;
  unfollowed: number | null;
  profileVisits: number | null;
  dmInquiries: number | null;
  potentialClients: number | null;
  productionMinutes: number | null;
  bestContentType: string;
  notes: string;
  updatedAt: string;
}

export interface ReviewPeriodSummary {
  days: number;
  recordedDays: number;
  totalPublished: number | null;
  totalImpressions: number | null;
  verifiedImpressions: number | null;
  totalEngagements: number | null;
  netFollowers: number | null;
  totalProfileVisits: number | null;
  totalDmInquiries: number | null;
  totalPotentialClients: number | null;
  totalProductionMinutes: number | null;
  avgProductionMinutes: number | null;
  impressionsPerPost: number | null;
  engagementRatePct: number | null;
  impressionsPerHour: number | null;
  engagementsPerHour: number | null;
  topContentType: string | null;
}

export interface PlatformReviewBundle {
  last7Days: ReviewPeriodSummary;
  last14Days: ReviewPeriodSummary;
  byPlatform: Record<
    PlatformId,
    {
      last7Days: ReviewPeriodSummary;
      last14Days: ReviewPeriodSummary;
    }
  >;
}

export const OPERATION_MODE_PRESETS: Record<
  Exclude<OperationModeType, 'custom'>,
  { label: string; mainPostTarget: number; interactionTarget: number; cooldownHours: number }
> = {
  steady: { label: '稳健模式', mainPostTarget: 2, interactionTarget: 10, cooldownHours: 6 },
  sprint: { label: '冲刺模式', mainPostTarget: 5, interactionTarget: 30, cooldownHours: 2 }
};

export interface DailyGrowthSnapshot {
  date: string;
  mode: OperationModeType;
  mainPosts: { done: number; target: number };
  valueReplies: { done: number; target: number };
  xhsRepurposed: { done: number; target: number };
  wechatPublished: { done: number; target: number };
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
  platform?: PlatformId;
  level: 'good' | 'warn';
  hints: string[];
}

export type GrowthMetricKey =
  | 'mainPosts'
  | 'valueReplies'
  | 'xhsRepurposed'
  | 'wechatPublished'
  | 'unfollowed';

const METRIC_COLUMN_MAP: Record<GrowthMetricKey, string> = {
  mainPosts: 'main_posts_done',
  valueReplies: 'value_replies_done',
  xhsRepurposed: 'xhs_repurposed_done',
  wechatPublished: 'wechat_published_done',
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
        xhs_repurposed_done, wechat_published_done, unfollowed_count, updated_at
      ) VALUES (?, ?, ?, 0, 0, 0, 0, 0, ?)
    `).run(id, creatorHandle, logDate, now);

    return db
      .prepare('SELECT * FROM daily_growth_logs WHERE creator_handle = ? AND log_date = ?')
      .get(creatorHandle, logDate) as any;
  }

  /**
   * 获取今日实战曝光增长进度（自动合并 studio_drafts 今日发布数与手动打卡数，覆盖 X / 小红书 / 公众号）
   */
  public static getDailyGrowth(creatorHandle: string): DailyGrowthSnapshot {
    const db = getDb();
    const today = this.getTodayDateStr();
    const row = this.ensureDailyRow(creatorHandle, today);

    const draftMainPosts = (db.prepare(`
      SELECT count(*) as c FROM studio_drafts
      WHERE creator_handle = ? AND status = 'published'
        AND COALESCE(target_platform, 'x') = 'x'
        AND goal_type NOT IN ('reply_value', 'xhs_repurpose', 'wechat_deep')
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
        AND (goal_type = 'xhs_repurpose' OR target_platform = 'xiaohongshu')
        AND updated_at LIKE ?
    `).get(creatorHandle, `${today}%`) as { c: number }).c;

    const draftWechat = (db.prepare(`
      SELECT count(*) as c FROM studio_drafts
      WHERE creator_handle = ? AND status IN ('copied', 'published')
        AND (goal_type = 'wechat_deep' OR target_platform = 'wechat')
        AND updated_at LIKE ?
    `).get(creatorHandle, `${today}%`) as { c: number }).c;

    const unfollowedDone = Number(row.unfollowed_count || 0);
    const unfollowSafeMax = 45;
    const modeConfig = this.getOperationMode(creatorHandle);

    return {
      date: today,
      mode: modeConfig.mode,
      mainPosts: {
        done: Math.max(Number(row.main_posts_done || 0), Number(draftMainPosts || 0)),
        target: modeConfig.mainPostTarget
      },
      valueReplies: {
        done: Math.max(Number(row.value_replies_done || 0), Number(draftReplies || 0)),
        target: modeConfig.interactionTarget
      },
      xhsRepurposed: {
        done: Math.max(Number(row.xhs_repurposed_done || 0), Number(draftXhs || 0)),
        target: 1
      },
      wechatPublished: {
        done: Math.max(Number(row.wechat_published_done || 0), Number(draftWechat || 0)),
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

  private static computeExperimentDay(startDate: string, totalDays: number): number {
    const startMs = Date.parse(`${startDate}T00:00:00Z`);
    const todayMs = Date.parse(`${this.getTodayDateStr()}T00:00:00Z`);
    if (Number.isNaN(startMs) || Number.isNaN(todayMs)) return 1;
    const diffDays = Math.floor((todayMs - startMs) / 86_400_000) + 1;
    return Math.min(Math.max(diffDays, 1), Math.max(totalDays, 1));
  }

  /**
   * 获取当前账号的运营档位配置（默认启用冲刺模式，连续实验 14 天）
   */
  public static getOperationMode(creatorHandle: string): OperationModeConfig {
    const db = getDb();
    const today = this.getTodayDateStr();
    const existing = db
      .prepare('SELECT * FROM operation_mode_settings WHERE creator_handle = ?')
      .get(creatorHandle) as any;

    if (!existing) {
      const now = new Date().toISOString();
      const preset = OPERATION_MODE_PRESETS.sprint;
      db.prepare(`
        INSERT INTO operation_mode_settings (
          creator_handle, mode, main_post_target, interaction_target,
          cooldown_hours, experiment_start_date, experiment_days, updated_at
        ) VALUES (?, 'sprint', ?, ?, ?, ?, 14, ?)
      `).run(
        creatorHandle,
        preset.mainPostTarget,
        preset.interactionTarget,
        preset.cooldownHours,
        today,
        now
      );

      return {
        creatorHandle,
        mode: 'sprint',
        label: preset.label,
        mainPostTarget: preset.mainPostTarget,
        interactionTarget: preset.interactionTarget,
        cooldownHours: preset.cooldownHours,
        experimentStartDate: today,
        experimentDays: 14,
        experimentCurrentDay: 1,
        updatedAt: now
      };
    }

    const mode = (['steady', 'sprint', 'custom'].includes(existing.mode)
      ? existing.mode
      : 'sprint') as OperationModeType;
    const label =
      mode === 'custom' ? '自定义模式' : OPERATION_MODE_PRESETS[mode].label;
    const experimentDays = Math.max(1, Number(existing.experiment_days || 14));
    const experimentStartDate = String(existing.experiment_start_date || today);

    return {
      creatorHandle,
      mode,
      label,
      mainPostTarget: Math.max(1, Number(existing.main_post_target || 5)),
      interactionTarget: Math.max(0, Number(existing.interaction_target ?? 30)),
      cooldownHours: Math.max(0.5, Number(existing.cooldown_hours || 2)),
      experimentStartDate,
      experimentDays,
      experimentCurrentDay: this.computeExperimentDay(experimentStartDate, experimentDays),
      updatedAt: String(existing.updated_at || new Date().toISOString())
    };
  }

  /**
   * 切换或自定义运营档位（稳健 / 冲刺 / 自定义）
   */
  public static saveOperationMode(
    creatorHandle: string,
    input: {
      mode: OperationModeType;
      mainPostTarget?: number;
      interactionTarget?: number;
      cooldownHours?: number;
      experimentStartDate?: string;
      experimentDays?: number;
    }
  ): OperationModeConfig {
    const db = getDb();
    const current = this.getOperationMode(creatorHandle);
    const mode = (['steady', 'sprint', 'custom'].includes(input.mode)
      ? input.mode
      : 'sprint') as OperationModeType;

    let mainPostTarget: number;
    let interactionTarget: number;
    let cooldownHours: number;

    if (mode === 'custom') {
      mainPostTarget = Math.min(Math.max(Math.trunc(Number(input.mainPostTarget ?? current.mainPostTarget)), 1), 20);
      interactionTarget = Math.min(Math.max(Math.trunc(Number(input.interactionTarget ?? current.interactionTarget)), 0), 100);
      cooldownHours = Math.min(Math.max(Number(input.cooldownHours ?? current.cooldownHours), 0.5), 24);
    } else {
      const preset = OPERATION_MODE_PRESETS[mode];
      mainPostTarget = preset.mainPostTarget;
      interactionTarget = preset.interactionTarget;
      cooldownHours = preset.cooldownHours;
    }

    const experimentStartDate =
      input.experimentStartDate && /^\d{4}-\d{2}-\d{2}$/.test(input.experimentStartDate)
        ? input.experimentStartDate
        : current.experimentStartDate;
    const experimentDays = Math.min(
      Math.max(Math.trunc(Number(input.experimentDays ?? current.experimentDays ?? 14)), 1),
      90
    );
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO operation_mode_settings (
        creator_handle, mode, main_post_target, interaction_target,
        cooldown_hours, experiment_start_date, experiment_days, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(creator_handle) DO UPDATE SET
        mode = excluded.mode,
        main_post_target = excluded.main_post_target,
        interaction_target = excluded.interaction_target,
        cooldown_hours = excluded.cooldown_hours,
        experiment_start_date = excluded.experiment_start_date,
        experiment_days = excluded.experiment_days,
        updated_at = excluded.updated_at
    `).run(
      creatorHandle,
      mode,
      mainPostTarget,
      interactionTarget,
      cooldownHours,
      experimentStartDate,
      experimentDays,
      now
    );

    return this.getOperationMode(creatorHandle);
  }

  private static toNullableInt(val: unknown): number | null {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) return null;
    return Math.trunc(n);
  }

  private static normalizePlatform(val?: unknown): PlatformId {
    return val === 'xiaohongshu' || val === 'wechat' || val === 'x' ? val : 'x';
  }

  private static mapMetricsRow(row: any): DailyMetricsLog {
    return {
      id: row.id,
      creatorHandle: row.creator_handle,
      logDate: row.log_date,
      platform: this.normalizePlatform(row.platform),
      publishedCount: row.published_count ?? null,
      totalImpressions: row.total_impressions ?? null,
      verifiedImpressions: row.verified_impressions ?? null,
      likes: row.likes ?? null,
      bookmarks: row.bookmarks ?? null,
      replies: row.replies ?? null,
      reposts: row.reposts ?? null,
      newFollowers: row.new_followers ?? null,
      unfollowed: row.unfollowed ?? null,
      profileVisits: row.profile_visits ?? null,
      dmInquiries: row.dm_inquiries ?? null,
      potentialClients: row.potential_clients ?? null,
      productionMinutes: row.production_minutes ?? null,
      bestContentType: row.best_content_type || '',
      notes: row.notes || '',
      updatedAt: row.updated_at
    };
  }

  /**
   * 录入或更新某日、某平台真实运营数据（未提供的指标保持 null，绝不虚构）
   */
  public static upsertDailyMetrics(
    creatorHandle: string,
    payload: {
      logDate?: string;
      platform?: PlatformId;
      publishedCount?: number | null;
      totalImpressions?: number | null;
      verifiedImpressions?: number | null;
      likes?: number | null;
      bookmarks?: number | null;
      replies?: number | null;
      reposts?: number | null;
      newFollowers?: number | null;
      unfollowed?: number | null;
      profileVisits?: number | null;
      dmInquiries?: number | null;
      potentialClients?: number | null;
      productionMinutes?: number | null;
      bestContentType?: string;
      notes?: string;
    }
  ): DailyMetricsLog {
    const db = getDb();
    const logDate =
      payload.logDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.logDate)
        ? payload.logDate
        : this.getTodayDateStr();
    const platform = this.normalizePlatform(payload.platform);
    const now = new Date().toISOString();
    const id = `dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    db.prepare(`
      INSERT INTO daily_metrics_logs (
        id, creator_handle, log_date, platform, published_count, total_impressions, verified_impressions,
        likes, bookmarks, replies, reposts, new_followers, unfollowed, profile_visits,
        dm_inquiries, potential_clients, production_minutes, best_content_type, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(creator_handle, log_date, platform) DO UPDATE SET
        published_count = excluded.published_count,
        total_impressions = excluded.total_impressions,
        verified_impressions = excluded.verified_impressions,
        likes = excluded.likes,
        bookmarks = excluded.bookmarks,
        replies = excluded.replies,
        reposts = excluded.reposts,
        new_followers = excluded.new_followers,
        unfollowed = excluded.unfollowed,
        profile_visits = excluded.profile_visits,
        dm_inquiries = excluded.dm_inquiries,
        potential_clients = excluded.potential_clients,
        production_minutes = excluded.production_minutes,
        best_content_type = excluded.best_content_type,
        notes = excluded.notes,
        updated_at = excluded.updated_at
    `).run(
      id,
      creatorHandle,
      logDate,
      platform,
      this.toNullableInt(payload.publishedCount),
      this.toNullableInt(payload.totalImpressions),
      this.toNullableInt(payload.verifiedImpressions),
      this.toNullableInt(payload.likes),
      this.toNullableInt(payload.bookmarks),
      this.toNullableInt(payload.replies),
      this.toNullableInt(payload.reposts),
      this.toNullableInt(payload.newFollowers),
      this.toNullableInt(payload.unfollowed),
      this.toNullableInt(payload.profileVisits),
      this.toNullableInt(payload.dmInquiries),
      this.toNullableInt(payload.potentialClients),
      this.toNullableInt(payload.productionMinutes),
      String(payload.bestContentType || '').trim().slice(0, 60),
      String(payload.notes || '').trim().slice(0, 500),
      now
    );

    const saved = db
      .prepare('SELECT * FROM daily_metrics_logs WHERE creator_handle = ? AND log_date = ? AND platform = ?')
      .get(creatorHandle, logDate, platform);
    return this.mapMetricsRow(saved);
  }

  public static listDailyMetrics(
    creatorHandle: string,
    limit = 90,
    platform?: PlatformId
  ): DailyMetricsLog[] {
    const db = getDb();
    const safeLimit = Math.min(Math.max(limit, 1), 180);
    const rows =
      platform && ['x', 'xiaohongshu', 'wechat'].includes(platform)
        ? (db
            .prepare(
              'SELECT * FROM daily_metrics_logs WHERE creator_handle = ? AND platform = ? ORDER BY log_date DESC, updated_at DESC LIMIT ?'
            )
            .all(creatorHandle, platform, safeLimit) as any[])
        : (db
            .prepare(
              'SELECT * FROM daily_metrics_logs WHERE creator_handle = ? ORDER BY log_date DESC, platform ASC LIMIT ?'
            )
            .all(creatorHandle, safeLimit) as any[]);
    return rows.map(r => this.mapMetricsRow(r));
  }

  private static sumNullable(values: Array<number | null>): number | null {
    const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (valid.length === 0) return null;
    return valid.reduce((a, b) => a + b, 0);
  }

  public static summarizePeriod(logs: DailyMetricsLog[], days: number): ReviewPeriodSummary {
    const cutoffMs = Date.parse(`${this.getTodayDateStr()}T00:00:00Z`) - (days - 1) * 86_400_000;
    const slice = logs.filter(l => {
      const ms = Date.parse(`${l.logDate}T00:00:00Z`);
      return !Number.isNaN(ms) && ms >= cutoffMs;
    });

    const distinctDates = new Set(slice.map(s => s.logDate));
    const totalPublished = this.sumNullable(slice.map(s => s.publishedCount));
    const totalImpressions = this.sumNullable(slice.map(s => s.totalImpressions));
    const totalLikes = this.sumNullable(slice.map(s => s.likes));
    const totalBookmarks = this.sumNullable(slice.map(s => s.bookmarks));
    const totalReplies = this.sumNullable(slice.map(s => s.replies));
    const totalReposts = this.sumNullable(slice.map(s => s.reposts));
    const engParts = [totalLikes, totalBookmarks, totalReplies, totalReposts].filter(
      (v): v is number => v !== null
    );
    const totalEngagements = engParts.length > 0 ? engParts.reduce((a, b) => a + b, 0) : null;

    const totalNew = this.sumNullable(slice.map(s => s.newFollowers));
    const totalUnf = this.sumNullable(slice.map(s => s.unfollowed));
    const netFollowers =
      totalNew !== null || totalUnf !== null ? (totalNew ?? 0) - (totalUnf ?? 0) : null;

    const mins = slice
      .map(s => s.productionMinutes)
      .filter((v): v is number => typeof v === 'number');
    const totalProductionMinutes = mins.length > 0 ? mins.reduce((a, b) => a + b, 0) : null;
    const avgProductionMinutes =
      totalProductionMinutes !== null ? Math.round(totalProductionMinutes / mins.length) : null;

    const impressionsPerPost =
      totalImpressions !== null && totalPublished !== null && totalPublished > 0
        ? Math.round(totalImpressions / totalPublished)
        : null;
    const engagementRatePct =
      totalEngagements !== null && totalImpressions !== null && totalImpressions > 0
        ? Math.round((totalEngagements / totalImpressions) * 10000) / 100
        : null;
    const hours =
      totalProductionMinutes !== null && totalProductionMinutes > 0
        ? totalProductionMinutes / 60
        : null;
    const impressionsPerHour =
      totalImpressions !== null && hours !== null ? Math.round(totalImpressions / hours) : null;
    const engagementsPerHour =
      totalEngagements !== null && hours !== null ? Math.round(totalEngagements / hours) : null;

    const typeCounts = new Map<string, number>();
    for (const s of slice) {
      if (s.bestContentType) {
        typeCounts.set(s.bestContentType, (typeCounts.get(s.bestContentType) || 0) + 1);
      }
    }
    let topContentType: string | null = null;
    let bestCnt = 0;
    for (const [k, v] of typeCounts.entries()) {
      if (v > bestCnt) {
        bestCnt = v;
        topContentType = k;
      }
    }

    return {
      days,
      recordedDays: distinctDates.size,
      totalPublished,
      totalImpressions,
      verifiedImpressions: this.sumNullable(slice.map(s => s.verifiedImpressions)),
      totalEngagements,
      netFollowers,
      totalProfileVisits: this.sumNullable(slice.map(s => s.profileVisits)),
      totalDmInquiries: this.sumNullable(slice.map(s => s.dmInquiries)),
      totalPotentialClients: this.sumNullable(slice.map(s => s.potentialClients)),
      totalProductionMinutes,
      avgProductionMinutes,
      impressionsPerPost,
      engagementRatePct,
      impressionsPerHour,
      engagementsPerHour,
      topContentType
    };
  }

  public static getReviewSummary(creatorHandle: string): PlatformReviewBundle {
    const logs = this.listDailyMetrics(creatorHandle, 120);
    const xLogs = logs.filter(l => l.platform === 'x');
    const xhsLogs = logs.filter(l => l.platform === 'xiaohongshu');
    const wxLogs = logs.filter(l => l.platform === 'wechat');

    return {
      last7Days: this.summarizePeriod(logs, 7),
      last14Days: this.summarizePeriod(logs, 14),
      byPlatform: {
        x: {
          last7Days: this.summarizePeriod(xLogs, 7),
          last14Days: this.summarizePeriod(xLogs, 14)
        },
        xiaohongshu: {
          last7Days: this.summarizePeriod(xhsLogs, 7),
          last14Days: this.summarizePeriod(xhsLogs, 14)
        },
        wechat: {
          last7Days: this.summarizePeriod(wxLogs, 7),
          last14Days: this.summarizePeriod(wxLogs, 14)
        }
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
   * 多平台曝光质量体检仪：基于 X / 小红书 / 微信公众号各自规则评估草稿健康度
   */
  public static evaluateDraftReachHealth(
    text: string,
    goalType: StudioGoalType,
    platform?: PlatformId,
    title?: string,
    tags?: string[]
  ): ReachHealthCheck {
    const resolvedPlatform = inferPlatformFromGoal(goalType, platform);
    const res = evaluatePlatformReachHealth({
      text,
      platform: resolvedPlatform,
      goalType,
      title,
      tags
    });
    return {
      platform: res.platform,
      level: res.level,
      hints: res.hints
    };
  }
}
