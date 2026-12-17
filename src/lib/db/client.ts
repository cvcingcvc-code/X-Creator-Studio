import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL } from './schema';
import { seedInitialData } from './seed';

let dbInstance: DatabaseSync | null = null;
let currentDbPath: string | null = null;

export function resolveDbPath(): string {
  const configured = process.env.DATABASE_PATH;
  if (configured === ':memory:') return ':memory:';
  if (configured) {
    return path.isAbsolute(configured)
      ? configured
      : path.resolve(process.cwd(), configured);
  }
  const isServerless = Boolean(
    process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL
  );
  if (isServerless) {
    return '/tmp/x-creator.db';
  }
  return path.resolve(process.cwd(), './data/x-creator.db');
}

export function getPersistenceStatus(): {
  driver: 'sqlite';
  dbPath: string;
  isEphemeralWarning: boolean;
  warningMessage?: string;
} {
  const dbPath = resolveDbPath();
  const isServerless = Boolean(
    process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL
  );
  const isMemory = dbPath === ':memory:';
  const isTmp = dbPath.startsWith('/tmp/');
  const isEphemeralWarning = isMemory || isTmp || (isServerless && !process.env.DATABASE_PATH);
  return {
    driver: 'sqlite',
    dbPath,
    isEphemeralWarning,
    warningMessage: isEphemeralWarning
      ? '当前运行于无状态临时存储或内存数据库，实例重启/冷启动后数据可能丢失；生产云端部署请挂载持久化卷或接入托管 Postgres。'
      : undefined
  };
}

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string) {
  try {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    }
  } catch {
    // ignore if table already up to date
  }
}

function migrateDailyMetricsLogsIfNeeded(db: DatabaseSync) {
  try {
    const cols = db.prepare(`PRAGMA table_info(daily_metrics_logs)`).all() as Array<{ name: string }>;
    if (cols.length === 0 || cols.some((c) => c.name === 'platform')) {
      return;
    }
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE daily_metrics_logs_v2 (
        id TEXT PRIMARY KEY,
        creator_handle TEXT NOT NULL,
        log_date TEXT NOT NULL,
        platform TEXT NOT NULL DEFAULT 'x',
        published_count INTEGER,
        total_impressions INTEGER,
        verified_impressions INTEGER,
        likes INTEGER,
        bookmarks INTEGER,
        replies INTEGER,
        reposts INTEGER,
        new_followers INTEGER,
        unfollowed INTEGER,
        profile_visits INTEGER,
        dm_inquiries INTEGER,
        potential_clients INTEGER,
        production_minutes INTEGER,
        best_content_type TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        UNIQUE(creator_handle, log_date, platform)
      );
      INSERT INTO daily_metrics_logs_v2 (
        id, creator_handle, log_date, platform, published_count, total_impressions,
        verified_impressions, likes, bookmarks, replies, reposts, new_followers,
        unfollowed, profile_visits, dm_inquiries, potential_clients, production_minutes,
        best_content_type, notes, updated_at
      )
      SELECT
        id, creator_handle, log_date, 'x', published_count, total_impressions,
        verified_impressions, likes, bookmarks, replies, reposts, new_followers,
        unfollowed, profile_visits, dm_inquiries, potential_clients, production_minutes,
        best_content_type, notes, updated_at
      FROM daily_metrics_logs;
      DROP TABLE daily_metrics_logs;
      ALTER TABLE daily_metrics_logs_v2 RENAME TO daily_metrics_logs;
      CREATE INDEX IF NOT EXISTS idx_daily_metrics_creator ON daily_metrics_logs(creator_handle, log_date DESC, platform);
      COMMIT;
    `);
  } catch {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
  }
}

function runAdditiveMigrations(db: DatabaseSync) {
  ensureColumn(db, 'creation_batches', 'platform_mode', `TEXT NOT NULL DEFAULT 'x'`);
  ensureColumn(db, 'generation_items', 'target_platform', `TEXT NOT NULL DEFAULT 'x'`);
  ensureColumn(db, 'generation_items', 'image_source', `TEXT NOT NULL DEFAULT 'unconfigured'`);
  ensureColumn(db, 'studio_drafts', 'target_platform', `TEXT NOT NULL DEFAULT 'x'`);
  ensureColumn(db, 'studio_drafts', 'draft_title', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'studio_drafts', 'tags_json', `TEXT NOT NULL DEFAULT '[]'`);
  ensureColumn(db, 'studio_drafts', 'sync_group_id', `TEXT`);
  ensureColumn(db, 'daily_growth_logs', 'wechat_published_done', `INTEGER NOT NULL DEFAULT 0`);
  migrateDailyMetricsLogsIfNeeded(db);
}

export function getDb(): DatabaseSync {
  const targetPath = resolveDbPath();
  if (dbInstance && currentDbPath === targetPath) {
    return dbInstance;
  }

  if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  dbInstance = new DatabaseSync(targetPath);
  currentDbPath = targetPath;

  // 启用 WAL 模式以提升并发与持久化性能
  if (targetPath !== ':memory:') {
    dbInstance.exec('PRAGMA journal_mode = WAL;');
  }
  dbInstance.exec('PRAGMA foreign_keys = ON;');
  dbInstance.exec(SCHEMA_SQL);
  runAdditiveMigrations(dbInstance);

  // 初始化基础官方合规规则库（不预置私人账号数据）
  seedInitialData(dbInstance);

  return dbInstance;
}

export function resetDbForTests(dbPath = ':memory:'): DatabaseSync {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore
    }
  }
  dbInstance = new DatabaseSync(dbPath);
  currentDbPath = dbPath;
  dbInstance.exec('PRAGMA foreign_keys = ON;');
  dbInstance.exec(SCHEMA_SQL);
  seedInitialData(dbInstance);
  return dbInstance;
}
