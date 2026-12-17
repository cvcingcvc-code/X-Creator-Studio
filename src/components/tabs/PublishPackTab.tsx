'use client';

import React, { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Flame,
  Shield,
  Sliders,
  Calendar,
  MessageSquare,
  BarChart3,
  Image as ImageIcon,
  Clock,
  Sparkles,
  BookOpen,
  Save,
  Layers,
  AlertTriangle,
  FileText,
  ChevronDown,
  ChevronUp,
  TrendingUp
} from 'lucide-react';
import { DAILY_CONTENT_PACKS, PublishPostItem } from '@/lib/content/daily-packs';
import {
  evaluatePlatformReachHealth,
  PLATFORM_ORDER,
  PLATFORM_SPECS
} from '@/lib/platforms/platform-specs';
import { PlatformId } from '@/types';
import type {
  DailyMetricsLog,
  OperationModeConfig,
  OperationModeType,
  PlatformReviewBundle
} from '@/lib/studio/growth-playbook.service';

interface PublishPackTabProps {
  creatorHandle: string;
}

const CONTENT_TYPES = ['趣味科普', '技术避坑', '技术科普', '实操应用', '个人思考', '开放讨论'];

function formatNullableMetric(value: number | null | undefined, suffix = ''): string {
  if (value === null || value === undefined) return '待获取';
  return `${value.toLocaleString()}${suffix}`;
}

export function PublishPackTab({ creatorHandle }: PublishPackTabProps) {
  const [selectedPackDate, setSelectedPackDate] = useState<string>(DAILY_CONTENT_PACKS[0].date);
  const activePack =
    DAILY_CONTENT_PACKS.find(p => p.date === selectedPackDate) || DAILY_CONTENT_PACKS[0];

  const [subView, setSubView] = useState<'posts' | 'plan' | 'review'>('posts');
  const [globalPlatform, setGlobalPlatform] = useState<'all' | PlatformId>('all');
  const [cardPlatform, setCardPlatform] = useState<Record<string, PlatformId>>({});
  const [postViewMode, setPostViewMode] = useState<Record<string, 'full' | 'short'>>({});
  const [showPlatformGuide, setShowPlatformGuide] = useState(false);
  const [syncProgress, setSyncProgress] = useState<Record<string, Partial<Record<PlatformId, boolean>>>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  // 运营档位状态
  const [modeConfig, setModeConfig] = useState<OperationModeConfig | null>(null);
  const [customMain, setCustomMain] = useState('5');
  const [customInteract, setCustomInteract] = useState('30');
  const [customCooldown, setCustomCooldown] = useState('2');
  const [savingMode, setSavingMode] = useState(false);

  // 数据复盘与三平台 ROI 状态
  const [metricsLogs, setMetricsLogs] = useState<DailyMetricsLog[]>([]);
  const [reviewSummary, setReviewSummary] = useState<PlatformReviewBundle | null>(null);
  const [roiPeriod, setRoiPeriod] = useState<'last7Days' | 'last14Days'>('last7Days');
  const [tablePlatformFilter, setTablePlatformFilter] = useState<'all' | PlatformId>('all');
  const [savingMetrics, setSavingMetrics] = useState(false);
  const [metricsSavedToast, setMetricsSavedToast] = useState('');

  const todayStr = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    logDate: todayStr,
    platform: 'x' as PlatformId,
    publishedCount: '',
    totalImpressions: '',
    verifiedImpressions: '',
    likes: '',
    bookmarks: '',
    replies: '',
    reposts: '',
    newFollowers: '',
    unfollowed: '',
    profileVisits: '',
    dmInquiries: '',
    potentialClients: '',
    productionMinutes: '',
    bestContentType: '',
    notes: ''
  });

  const syncStorageKey = `x_creator_pack_sync_${activePack.date}`;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(syncStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          setSyncProgress(parsed);
          return;
        }
      }
    } catch {
      // ignore localStorage read error
    }
    setSyncProgress(activePack.date === '2026-12-11' ? { 'post-01': { x: true } } : {});
  }, [syncStorageKey, activePack.date]);

  const toggleSyncStatus = (postId: string, platform: PlatformId) => {
    setSyncProgress(prev => {
      const next = {
        ...prev,
        [postId]: {
          ...(prev[postId] || {}),
          [platform]: !prev[postId]?.[platform]
        }
      };
      try {
        window.localStorage.setItem(syncStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage write error
      }
      return next;
    });
  };

  const handleGlobalPlatformChange = (next: 'all' | PlatformId) => {
    setGlobalPlatform(next);
    if (next !== 'all') {
      const mapped: Record<string, PlatformId> = {};
      for (const p of activePack.posts) {
        mapped[p.id] = next;
      }
      setCardPlatform(mapped);
    }
  };

  const loadGrowthAndReview = async () => {
    try {
      const res = await fetch(`/api/studio/growth?handle=${encodeURIComponent(creatorHandle)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.mode) {
        setModeConfig(data.mode);
        setCustomMain(String(data.mode.mainPostTarget));
        setCustomInteract(String(data.mode.interactionTarget));
        setCustomCooldown(String(data.mode.cooldownHours));
      }
      if (Array.isArray(data.metrics)) {
        setMetricsLogs(data.metrics);
      }
      if (data.review) {
        setReviewSummary(data.review);
      }
    } catch {
      // ignore network error
    }
  };

  useEffect(() => {
    loadGrowthAndReview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creatorHandle]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 2000);
  };

  const copyImageToClipboard = async (key: string, imageUrl: string) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('图片加载失败'));
        img.src = imageUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('无法创建画布');
      ctx.drawImage(img, 0, 0);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob || typeof ClipboardItem === 'undefined') {
        throw new Error('当前浏览器不支持一键复制图片');
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 2500);
    } catch {
      alert('当前浏览器限制了自动写入图片，请直接右键图片选择「复制图片」再 Ctrl+V 粘贴到目标平台。');
    }
  };

  const handleSwitchMode = async (mode: OperationModeType) => {
    setSavingMode(true);
    try {
      const res = await fetch('/api/studio/growth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creatorHandle,
          action: 'set_mode',
          mode,
          mainPostTarget: mode === 'custom' ? Number(customMain || 5) : undefined,
          interactionTarget: mode === 'custom' ? Number(customInteract || 30) : undefined,
          cooldownHours: mode === 'custom' ? Number(customCooldown || 2) : undefined
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.mode) setModeConfig(data.mode);
      }
    } finally {
      setSavingMode(false);
    }
  };

  const handleSaveMetrics = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMetrics(true);
    setMetricsSavedToast('');
    try {
      const res = await fetch('/api/studio/growth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creatorHandle,
          action: 'save_metrics',
          metrics: {
            logDate: form.logDate,
            platform: form.platform,
            publishedCount: form.publishedCount === '' ? null : Number(form.publishedCount),
            totalImpressions: form.totalImpressions === '' ? null : Number(form.totalImpressions),
            verifiedImpressions:
              form.verifiedImpressions === '' ? null : Number(form.verifiedImpressions),
            likes: form.likes === '' ? null : Number(form.likes),
            bookmarks: form.bookmarks === '' ? null : Number(form.bookmarks),
            replies: form.replies === '' ? null : Number(form.replies),
            reposts: form.reposts === '' ? null : Number(form.reposts),
            newFollowers: form.newFollowers === '' ? null : Number(form.newFollowers),
            unfollowed: form.unfollowed === '' ? null : Number(form.unfollowed),
            profileVisits: form.profileVisits === '' ? null : Number(form.profileVisits),
            dmInquiries: form.dmInquiries === '' ? null : Number(form.dmInquiries),
            potentialClients: form.potentialClients === '' ? null : Number(form.potentialClients),
            productionMinutes: form.productionMinutes === '' ? null : Number(form.productionMinutes),
            bestContentType: form.bestContentType,
            notes: form.notes
          }
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.metrics)) setMetricsLogs(data.metrics);
        if (data.review) setReviewSummary(data.review);
        setMetricsSavedToast(
          `已保存 ${form.logDate}【${PLATFORM_SPECS[form.platform].name}】真实运营记录（未填字段保持“待获取”）`
        );
      }
    } finally {
      setSavingMetrics(false);
    }
  };

  const mainPosts = activePack.posts.filter(p => !p.isBackup);
  const platformDoneCounts: Record<PlatformId, number> = {
    x: mainPosts.filter(p => syncProgress[p.id]?.x).length,
    xiaohongshu: mainPosts.filter(p => syncProgress[p.id]?.xiaohongshu).length,
    wechat: mainPosts.filter(p => syncProgress[p.id]?.wechat).length
  };

  const filteredMetricsLogs =
    tablePlatformFilter === 'all'
      ? metricsLogs
      : metricsLogs.filter(m => m.platform === tablePlatformFilter);

  const renderPostCard = (post: PublishPostItem) => {
    const activePlatform: PlatformId =
      globalPlatform === 'all' ? cardPlatform[post.id] || 'x' : globalPlatform;
    const mode = postViewMode[post.id] || 'full';
    const activeXText = mode === 'full' ? post.fullText : post.shortText;
    const xIntentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(activeXText)}`;
    const xhsFullCopy = `${post.xiaohongshu.body}\n\n${post.xiaohongshu.tags.join(' ')}`;
    const wechatFullCopy = `${post.wechat.markdownBody}\n\n---\n${post.wechat.closingCta}`;

    const health =
      activePlatform === 'x'
        ? evaluatePlatformReachHealth({ text: activeXText, platform: 'x', goalType: 'exposure' })
        : activePlatform === 'xiaohongshu'
        ? evaluatePlatformReachHealth({
            text: xhsFullCopy,
            platform: 'xiaohongshu',
            title: post.xiaohongshu.title,
            tags: post.xiaohongshu.tags
          })
        : evaluatePlatformReachHealth({
            text: wechatFullCopy,
            platform: 'wechat',
            title: post.wechat.title
          });

    const syncedCount = PLATFORM_ORDER.filter(p => syncProgress[post.id]?.[p]).length;

    return (
      <article
        key={post.id}
        className={`rounded-2xl border p-5 transition-all ${
          post.isBackup
            ? 'border-slate-700/70 bg-slate-900/50'
            : 'border-cyan-500/25 bg-slate-900/80 shadow-lg shadow-slate-950/50'
        }`}
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                  post.isBackup
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                }`}
              >
                {post.orderLabel}
              </span>
              <span className="rounded-md bg-blue-500/15 px-2 py-0.5 text-xs text-blue-300">
                {post.category}
              </span>
              <span className="text-xs text-slate-400">{post.coreTopic}</span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-white">{post.title}</h3>
          </div>

          {/* 3-Platform Sync Checkboxes + Timing */}
          <div className="flex flex-col items-end gap-1.5 text-[11px] text-slate-400">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-slate-500">同步进度 {syncedCount}/3：</span>
              {PLATFORM_ORDER.map(pid => {
                const done = Boolean(syncProgress[post.id]?.[pid]);
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => toggleSyncStatus(post.id, pid)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                      done
                        ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                        : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                    title={`点击标记 ${PLATFORM_SPECS[pid].shortName} 是否已手动发布`}
                  >
                    {done && <Check className="h-2.5 w-2.5" />}
                    <span>{PLATFORM_SPECS[pid].shortName}</span>
                  </button>
                );
              })}
            </div>
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <Clock className="h-3.5 w-3.5" />
              {activePlatform === 'x'
                ? post.tonightTime
                : activePlatform === 'xiaohongshu'
                ? `小红书建议窗口：${post.xiaohongshu.bestTime}`
                : `公众号建议窗口：${post.wechat.bestTime}`}
            </span>
          </div>
        </div>

        {/* Per-Card 3-Platform Tabs */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
            {PLATFORM_ORDER.map(pid => {
              const spec = PLATFORM_SPECS[pid];
              const isSelected = activePlatform === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => {
                    if (globalPlatform !== 'all') setGlobalPlatform('all');
                    setCardPlatform(prev => ({ ...prev, [post.id]: pid }));
                  }}
                  className={`rounded-lg px-3 py-1.5 font-semibold transition-all ${
                    isSelected
                      ? `${spec.badgeClass} border shadow-sm`
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {spec.name}
                </button>
              );
            })}
          </div>

          <span className="text-[11px] text-slate-400">
            配图规格：<strong className="text-slate-200">{PLATFORM_SPECS[activePlatform].imageRatio}</strong>
          </span>
        </div>

        {/* Hook Analysis Box */}
        <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-300">
              核心开头钩子 · {post.hookAnalysis.hookType}
            </span>
            <span className="font-medium text-amber-100">“{post.hookAnalysis.hookLine}”</span>
          </div>
          <div className="text-slate-400 leading-relaxed">
            <strong className="text-slate-300">为什么让人想点进来：</strong>
            {post.hookAnalysis.whyItWorks}
          </div>
        </div>

        {/* Platform-Specific Health Check Strip */}
        <div
          className={`mt-3 rounded-xl border px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 ${
            health.level === 'good'
              ? 'border-emerald-500/25 bg-emerald-500/5 text-emerald-300'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2">
            {health.level === 'good' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
            )}
            <div>
              <span className="font-semibold">{PLATFORM_SPECS[activePlatform].shortName} 平台规则体检：</span>
              {health.level === 'good'
                ? '格式、字数、标签与外链边界均符合该平台推荐偏好。'
                : health.hints.join(' ｜ ')}
            </div>
          </div>
          <span className="font-mono text-[10px] opacity-80">
            {health.charCount} 字 · {health.tagCount} 标签
          </span>
        </div>

        {/* PLATFORM 1: X (Twitter) */}
        {activePlatform === 'x' && (
          <div className={`mt-4 grid gap-5 ${post.imageUrl ? 'lg:grid-cols-12' : ''}`}>
            <div className={post.imageUrl ? 'lg:col-span-7 flex flex-col gap-3' : 'flex flex-col gap-3'}>
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setPostViewMode(prev => ({ ...prev, [post.id]: 'full' }))}
                    className={`rounded-md px-3 py-1 font-medium transition-colors ${
                      mode === 'full'
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    完整图文版 ({post.fullText.length} 字)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPostViewMode(prev => ({ ...prev, [post.id]: 'short' }))}
                    className={`rounded-md px-3 py-1 font-medium transition-colors ${
                      mode === 'short'
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    简短文字版 ({post.shortText.length} 字)
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-4 text-sm leading-relaxed text-slate-200 whitespace-pre-wrap select-all">
                {activeXText}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(`${post.id}-full`, post.fullText)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors"
                >
                  {copiedKey === `${post.id}-full` ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> 已复制完整版
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> 复制完整版
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => copyText(`${post.id}-short`, post.shortText)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors"
                >
                  {copiedKey === `${post.id}-short` ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" /> 已复制简短版
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> 复制简短版
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => copyText(`${post.id}-comment`, post.firstComment)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors"
                >
                  {copiedKey === `${post.id}-comment` ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" /> 已复制首评
                    </>
                  ) : (
                    <>
                      <MessageSquare className="h-3.5 w-3.5" /> 复制首评
                    </>
                  )}
                </button>

                <a
                  href={xIntentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                  title="仅预填到 X 发帖框，需本人审核并手动点击发布"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> 去 X 手动发布
                </a>
              </div>

              <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 space-y-2 text-xs">
                <div>
                  <span className="font-semibold text-cyan-300">首评文案：</span>
                  <span className="text-slate-300">{post.firstComment}</span>
                </div>
                <div className="space-y-1 text-slate-400">
                  <div className="font-semibold text-slate-300">评论区互动提示：</div>
                  {post.engagementTips.map((tip, idx) => (
                    <div key={idx}>• {tip}</div>
                  ))}
                </div>
              </div>
            </div>

            {post.imageUrl && (
              <div className="lg:col-span-5 flex flex-col gap-2.5">
                <div className="overflow-hidden rounded-xl border border-slate-700/80 bg-[#F9F9F6]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.imageUrl}
                    alt={post.title}
                    onClick={() => setPreviewImage({ url: post.imageUrl!, title: `${post.title}（X 4:3）` })}
                    className="w-full h-auto cursor-zoom-in object-contain hover:opacity-95 transition-opacity"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400 inline-flex items-center gap-1">
                    <ImageIcon className="h-3.5 w-3.5 text-cyan-400" /> X 4:3 横版配图
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyImageToClipboard(`${post.id}-img`, post.imageUrl!)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors"
                    >
                      {copiedKey === `${post.id}-img` ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> 已复制图片
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> 复制图片
                        </>
                      )}
                    </button>
                    <a
                      href={post.imageUrl}
                      download={`${post.id}-x-${activePack.date}.jpg`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 transition-colors"
                    >
                      <Download className="h-3.5 w-3.5" /> 下载
                    </a>
                  </div>
                </div>
                {post.imagePrompt && (
                  <details className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-[11px] text-slate-400">
                    <summary className="cursor-pointer font-medium text-slate-300">
                      查看可复用绘图提示词
                    </summary>
                    <p className="mt-1.5 leading-relaxed">{post.imagePrompt}</p>
                  </details>
                )}
              </div>
            )}
          </div>
        )}

        {/* PLATFORM 2: 小红书 (Xiaohongshu) */}
        {activePlatform === 'xiaohongshu' && (
          <div className="mt-4 grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-[10px] font-semibold text-rose-300">
                    小红书标题（{post.xiaohongshu.title.length} / 20 字）
                  </div>
                  <div className="text-sm font-bold text-white">{post.xiaohongshu.title}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(`${post.id}-xhs-title`, post.xiaohongshu.title)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25"
                >
                  {copiedKey === `${post.id}-xhs-title` ? (
                    <>
                      <Check className="h-3 w-3" /> 已复制标题
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> 复制标题
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-4 text-sm leading-relaxed text-slate-200 whitespace-pre-wrap select-all">
                {post.xiaohongshu.body}
                {'\n\n'}
                <span className="text-rose-300">{post.xiaohongshu.tags.join(' ')}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(`${post.id}-xhs-body`, xhsFullCopy)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition-colors"
                >
                  {copiedKey === `${post.id}-xhs-body` ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> 已复制正文+标签
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> 复制正文 + 标签
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => copyText(`${post.id}-xhs-comment`, post.xiaohongshu.pinnedComment)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors"
                >
                  {copiedKey === `${post.id}-xhs-comment` ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" /> 已复制置顶首评
                    </>
                  ) : (
                    <>
                      <MessageSquare className="h-3.5 w-3.5" /> 复制置顶首评
                    </>
                  )}
                </button>

                <a
                  href={PLATFORM_SPECS.xiaohongshu.publishUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/25 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> 去小红书创作平台
                </a>
              </div>

              <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 text-xs space-y-1">
                <div className="font-semibold text-rose-300">置顶首评（站内互动，零站外导流敏感词）：</div>
                <div className="text-slate-300 leading-relaxed">{post.xiaohongshu.pinnedComment}</div>
              </div>
            </div>

            {/* Right Column: Dedicated 3:4 Cover Card + Slide Plan + Inner Page Asset */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              {post.xiaohongshu.coverImageUrl && (
                <div className="rounded-xl border border-rose-500/35 bg-slate-950/80 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-rose-300">P1 专属 3:4 竖版封面卡（已生成）</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyImageToClipboard(`${post.id}-xhs-cover-img`, post.xiaohongshu.coverImageUrl!)}
                        className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                      >
                        {copiedKey === `${post.id}-xhs-cover-img` ? '已复制封面' : '复制封面'}
                      </button>
                      <a
                        href={post.xiaohongshu.coverImageUrl}
                        download={`${post.id}-xhs-cover-${activePack.date}.jpg`}
                        className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] text-rose-200 hover:bg-rose-500/25"
                      >
                        下载 3:4
                      </a>
                    </div>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.xiaohongshu.coverImageUrl}
                    alt={`${post.title} 小红书 3:4 封面`}
                    onClick={() =>
                      setPreviewImage({
                        url: post.xiaohongshu.coverImageUrl!,
                        title: `${post.title}（小红书 3:4 封面）`
                      })
                    }
                    className="w-full max-h-[340px] object-contain rounded-lg border border-slate-700 cursor-zoom-in bg-[#F9F9F6]"
                  />
                </div>
              )}

              <div className="rounded-xl border border-rose-500/25 bg-slate-950/80 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-rose-300">3:4 多图分镜规划</span>
                  <button
                    type="button"
                    onClick={() => copyText(`${post.id}-xhs-cover`, post.xiaohongshu.coverHeadline)}
                    className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:text-white"
                  >
                    {copiedKey === `${post.id}-xhs-cover` ? '已复制封面字' : '复制封面大字'}
                  </button>
                </div>

                {!post.xiaohongshu.coverImageUrl && (
                  <div className="rounded-lg border border-rose-500/20 bg-rose-950/20 p-3 text-sm font-bold text-white whitespace-pre-wrap leading-snug">
                    {post.xiaohongshu.coverHeadline}
                  </div>
                )}

                <div className="space-y-1.5 text-slate-300">
                  {post.xiaohongshu.slidePlan.map((step, i) => (
                    <div key={i} className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-2 leading-relaxed">
                      {step}
                    </div>
                  ))}
                </div>
              </div>

              {post.imageUrl && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">P2 原理对比内页图（4:3 可直接插入）</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyImageToClipboard(`${post.id}-xhs-img`, post.imageUrl!)}
                        className="rounded-md bg-slate-800 border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-700"
                      >
                        {copiedKey === `${post.id}-xhs-img` ? '已复制' : '复制内页图'}
                      </button>
                      <a
                        href={post.imageUrl}
                        download={`${post.id}-xhs-inner-${activePack.date}.jpg`}
                        className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                      >
                        下载
                      </a>
                    </div>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.imageUrl}
                    alt={post.title}
                    onClick={() => setPreviewImage({ url: post.imageUrl!, title: post.title })}
                    className="w-full h-auto rounded-lg border border-slate-700 cursor-zoom-in bg-[#F9F9F6]"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* PLATFORM 3: 微信公众号 (WeChat Official Account) */}
        {activePlatform === 'wechat' && (
          <div className="mt-4 grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-[10px] font-semibold text-emerald-300">
                      公众号主标题（{post.wechat.title.length} 字 · 搜一搜友好）
                    </div>
                    <div className="text-sm font-bold text-white">{post.wechat.title}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(`${post.id}-wx-title`, post.wechat.title)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
                  >
                    {copiedKey === `${post.id}-wx-title` ? (
                      <>
                        <Check className="h-3 w-3" /> 已复制标题
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> 复制主标题
                      </>
                    )}
                  </button>
                </div>
                <div className="text-[11px] text-slate-400">备选标题：{post.wechat.altTitle}</div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 flex flex-wrap items-start justify-between gap-2 text-xs">
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="font-semibold text-emerald-300">
                    推送摘要（{post.wechat.summary.length} / 120 字）：
                  </div>
                  <p className="text-slate-300 leading-relaxed">{post.wechat.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(`${post.id}-wx-summary`, post.wechat.summary)}
                  className="shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:text-white"
                >
                  {copiedKey === `${post.id}-wx-summary` ? '已复制摘要' : '复制摘要'}
                </button>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-4 text-xs sm:text-sm leading-relaxed text-slate-200 whitespace-pre-wrap max-h-[420px] overflow-y-auto select-all">
                {post.wechat.markdownBody}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(`${post.id}-wx-body`, wechatFullCopy)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                >
                  {copiedKey === `${post.id}-wx-body` ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> 已复制长文 (Markdown)
                    </>
                  ) : (
                    <>
                      <FileText className="h-3.5 w-3.5" /> 复制完整长文 (含文末引导)
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => copyText(`${post.id}-wx-cta`, post.wechat.closingCta)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors"
                >
                  {copiedKey === `${post.id}-wx-cta` ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" /> 已复制文末引导
                    </>
                  ) : (
                    <>
                      <MessageSquare className="h-3.5 w-3.5" /> 复制文末互动引导
                    </>
                  )}
                </button>

                <a
                  href={PLATFORM_SPECS.wechat.publishUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> 去公众号后台发布
                </a>
              </div>
            </div>

            {/* Right Column: Dedicated 2.35:1 Header Cover + Inline 4:3 Image */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              {post.wechat.coverImageUrl && (
                <div className="rounded-xl border border-emerald-500/35 bg-slate-950/80 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-emerald-300">2.35:1 专属头图封面（900×383）</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyImageToClipboard(`${post.id}-wx-cover-img`, post.wechat.coverImageUrl!)}
                        className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                      >
                        {copiedKey === `${post.id}-wx-cover-img` ? '已复制头图' : '复制头图'}
                      </button>
                      <a
                        href={post.wechat.coverImageUrl}
                        download={`${post.id}-wechat-cover-${activePack.date}.jpg`}
                        className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/25"
                      >
                        下载 2.35:1
                      </a>
                    </div>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.wechat.coverImageUrl}
                    alt={`${post.title} 公众号头图`}
                    onClick={() =>
                      setPreviewImage({
                        url: post.wechat.coverImageUrl!,
                        title: `${post.title}（公众号 2.35:1 头图）`
                      })
                    }
                    className="w-full h-auto rounded-lg border border-slate-700 cursor-zoom-in bg-[#F9F9F6]"
                  />
                </div>
              )}

              <div className="rounded-xl border border-emerald-500/25 bg-slate-950/80 p-3.5 space-y-2 text-xs">
                <div className="font-bold text-emerald-300">封面与文末排版建议</div>
                <p className="text-slate-300 leading-relaxed">{post.wechat.coverSuggestion}</p>
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-1 text-[11px] text-slate-400">
                  <div className="font-semibold text-slate-300">文末留言/在看引导：</div>
                  <p className="text-slate-300 leading-relaxed">{post.wechat.closingCta}</p>
                </div>
              </div>

              {post.imageUrl && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">文内高清配图（4:3 原图直插）</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyImageToClipboard(`${post.id}-wx-inline-img`, post.imageUrl!)}
                        className="rounded-md bg-slate-800 border border-slate-700 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                      >
                        {copiedKey === `${post.id}-wx-inline-img` ? '已复制' : '复制'}
                      </button>
                      <a
                        href={post.imageUrl}
                        download={`${post.id}-wechat-inline-${activePack.date}.jpg`}
                        className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/25"
                      >
                        下载
                      </a>
                    </div>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.imageUrl}
                    alt={post.title}
                    onClick={() => setPreviewImage({ url: post.imageUrl!, title: post.title })}
                    className="w-full h-auto rounded-lg border border-slate-700 cursor-zoom-in bg-[#F9F9F6]"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Date Pack Switcher + Operation Mode Switcher */}
      <section className="rounded-2xl border border-cyan-500/25 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-cyan-950/30 p-5 shadow-xl space-y-4">
        {/* Date Switcher Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-cyan-400" /> 按日期切换发布包：
            </span>
            {DAILY_CONTENT_PACKS.map(pack => {
              const selected = pack.date === activePack.date;
              return (
                <button
                  key={pack.date}
                  type="button"
                  onClick={() => setSelectedPackDate(pack.date)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                    selected
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200 shadow-sm'
                      : 'border-slate-800 bg-slate-950/80 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span className="font-mono">{pack.date}</span>
                  <span>· {pack.dayLabel || '内容包'}</span>
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-slate-500">
            共归档 {DAILY_CONTENT_PACKS.length} 期三平台内容包
          </span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/20 border border-cyan-500/30 px-2.5 py-0.5 text-xs font-semibold text-cyan-300">
                <Sparkles className="h-3.5 w-3.5" /> {activePack.date} · {activePack.dayLabel || '三平台发布包'}
              </span>
              {modeConfig && (
                <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                  {modeConfig.label} · 14 天实验第 {modeConfig.experimentCurrentDay}/{modeConfig.experimentDays} 天
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">{activePack.theme}</h1>
            <p className="text-xs text-slate-400">
              一源多发：每篇均已原生适配 <strong className="text-cyan-300">X（4:3）</strong> +{' '}
              <strong className="text-rose-300">小红书（3:4 封面卡）</strong> +{' '}
              <strong className="text-emerald-300">微信公众号（2.35:1 头图）</strong>，均需本人审核后手动发布。
            </p>
          </div>

          {/* 3-tier Operation Mode Buttons */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/80 p-1">
              <button
                type="button"
                disabled={savingMode}
                onClick={() => handleSwitchMode('steady')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  modeConfig?.mode === 'steady'
                    ? 'bg-blue-500/25 text-blue-200 border border-blue-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Shield className="h-3.5 w-3.5" /> 稳健模式 (2篇 / 10互动)
              </button>
              <button
                type="button"
                disabled={savingMode}
                onClick={() => handleSwitchMode('sprint')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  !modeConfig || modeConfig.mode === 'sprint'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Flame className="h-3.5 w-3.5" /> 冲刺模式 (5篇 / 30互动)
              </button>
              <button
                type="button"
                disabled={savingMode}
                onClick={() => handleSwitchMode('custom')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  modeConfig?.mode === 'custom'
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" /> 自定义模式
              </button>
            </div>

            {modeConfig?.mode === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <label className="inline-flex items-center gap-1">
                  主帖
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={customMain}
                    onChange={e => setCustomMain(e.target.value)}
                    className="w-14 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center text-white"
                  />
                </label>
                <label className="inline-flex items-center gap-1">
                  互动参考
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={customInteract}
                    onChange={e => setCustomInteract(e.target.value)}
                    className="w-14 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center text-white"
                  />
                </label>
                <label className="inline-flex items-center gap-1">
                  冷却(h)
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={24}
                    value={customCooldown}
                    onChange={e => setCustomCooldown(e.target.value)}
                    className="w-14 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center text-white"
                  />
                </label>
                <button
                  type="button"
                  disabled={savingMode}
                  onClick={() => handleSwitchMode('custom')}
                  className="rounded-lg bg-emerald-600 px-3 py-1 font-medium text-white hover:bg-emerald-500"
                >
                  保存档位
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sub-navigation inside Publish Pack */}
        <div className="flex flex-wrap gap-2 border-t border-slate-800/80 pt-4">
          <button
            type="button"
            onClick={() => setSubView('posts')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium transition-colors ${
              subView === 'posts'
                ? 'bg-cyan-600 text-white'
                : 'border border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <BookOpen className="h-4 w-4" /> 本期 5 主帖 + 2 备用（X / 小红书 / 公众号）
          </button>
          <button
            type="button"
            onClick={() => setSubView('plan')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium transition-colors ${
              subView === 'plan'
                ? 'bg-cyan-600 text-white'
                : 'border border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Calendar className="h-4 w-4" /> 30 条互动思路 & 未来 14 天选题池
          </button>
          <button
            type="button"
            onClick={() => setSubView('review')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium transition-colors ${
              subView === 'review'
                ? 'bg-cyan-600 text-white'
                : 'border border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="h-4 w-4" /> 分平台真实数据录入 & 7/14 天 ROI 对比
          </button>
        </div>
      </section>

      {/* View 1: Today's 5 Posts + 2 Backups */}
      {subView === 'posts' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300 mr-1">
                  <Layers className="h-3.5 w-3.5 text-cyan-400" /> 平台视角：
                </span>
                <button
                  type="button"
                  onClick={() => handleGlobalPlatformChange('all')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    globalPlatform === 'all'
                      ? 'bg-slate-100 text-slate-950'
                      : 'border border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  三平台单卡自由切换
                </button>
                {PLATFORM_ORDER.map(pid => {
                  const spec = PLATFORM_SPECS[pid];
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => handleGlobalPlatformChange(pid)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        globalPlatform === pid
                          ? `${spec.badgeClass} border`
                          : 'border border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      批量看 {spec.shortName} ({platformDoneCounts[pid]}/{mainPosts.length})
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowPlatformGuide(v => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-300 hover:text-cyan-300"
              >
                <span>三平台内容制作规范对比</span>
                {showPlatformGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            {showPlatformGuide && (
              <div className="grid gap-3 md:grid-cols-3 pt-2 border-t border-slate-800/80">
                {PLATFORM_ORDER.map(pid => {
                  const spec = PLATFORM_SPECS[pid];
                  return (
                    <div
                      key={pid}
                      className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className={`rounded-md border px-2 py-0.5 font-bold ${spec.badgeClass}`}>
                          {spec.name}
                        </span>
                        <span className="text-[10px] text-slate-400">{spec.imageRatio}</span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">{spec.positioning}</p>
                      <div className="text-[11px] text-slate-400">
                        <strong className="text-slate-300">篇幅：</strong>
                        {spec.idealLengthLabel}
                      </div>
                      <div className="space-y-1 text-[11px] text-slate-400">
                        {spec.contentFormula.map((rule, i) => (
                          <div key={i}>• {rule}</div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {activePack.posts.map(renderPostCard)}
        </div>
      )}

      {/* View 2: 30 Interaction Opportunities & 14-day Topic Pool */}
      {subView === 'plan' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-white">
                {activePack.date} 30 条真实互动机会与回复思路（参考目标）
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                优先寻找活跃蓝标账号 30 分钟内的新帖，先阅读原文再结合自己的真实理解写 45–95 字有信息增量的回复。
              </p>
            </div>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {activePack.interactionBuckets.map((b, i) => (
                <div key={i} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-cyan-300">{b.topic}</span>
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs text-slate-200">
                      参考 {b.targetCount} 条
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    <strong className="text-slate-300">怎么找：</strong>
                    {b.howToFind}
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    <strong className="text-emerald-300">回复思路：</strong>
                    {b.replyAngle}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-white">未来 14 天选题池（40% 原理 / 30% 实操 / 20% 思考 / 10% 项目商业）</h2>
              <p className="text-xs text-slate-400 mt-1">
                完整覆盖 Embedding、Attention、Transformer、RAG、向量数据库、Agent、Memory、MCP、Tool Calling、模型训练、LoRA、量化、GPU/CUDA、本地模型与自动化；每条选题均可做 X + 小红书 + 公众号一源三发。
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 px-3">天数</th>
                    <th className="py-2.5 px-3">内容比例归属</th>
                    <th className="py-2.5 px-3">当日核心主题</th>
                    <th className="py-2.5 px-3">核心覆盖知识点</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {activePack.fourteenDayPlan.map(item => (
                    <tr key={item.day} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-3 font-mono font-semibold text-cyan-300">
                        Day {item.day}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-slate-200">
                          {item.ratioGroup}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-white">{item.theme}</td>
                      <td className="py-2.5 px-3 text-slate-400">{item.keywords}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* View 3: Per-Platform Real Metrics & 7/14-Day ROI Comparison */}
      {subView === 'review' && (
        <div className="space-y-6">
          {/* Aggregate 7-day & 14-day Summary Cards */}
          <div className="grid gap-4 lg:grid-cols-2">
            {[
              { title: '全平台近 7 天汇总', data: reviewSummary?.last7Days },
              { title: '全平台近 14 天汇总', data: reviewSummary?.last14Days }
            ].map((block, idx) => (
              <div key={idx} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">{block.title}</h3>
                  <span className="text-xs text-slate-400">
                    已录入 {block.data?.recordedDays ?? 0} 天真实记录
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-slate-400">实际发布数</div>
                    <div className="mt-1 text-base font-bold text-white">
                      {formatNullableMetric(block.data?.totalPublished, ' 篇')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-slate-400">总曝光 / 阅读</div>
                    <div className="mt-1 text-base font-bold text-cyan-300">
                      {formatNullableMetric(block.data?.totalImpressions)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-slate-400">每小时曝光 ROI</div>
                    <div className="mt-1 text-base font-bold text-amber-300">
                      {formatNullableMetric(block.data?.impressionsPerHour, '/h')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-slate-400">总互动 / 互动率</div>
                    <div className="mt-1 text-sm font-bold text-emerald-300">
                      {formatNullableMetric(block.data?.totalEngagements)}
                      {block.data?.engagementRatePct != null ? ` (${block.data.engagementRatePct}%)` : ''}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-slate-400">净增粉丝 / 潜在客户</div>
                    <div className="mt-1 text-base font-bold text-white">
                      {formatNullableMetric(block.data?.netFollowers)} /{' '}
                      {formatNullableMetric(block.data?.totalPotentialClients)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-slate-400">最佳内容类型</div>
                    <div className="mt-1 text-sm font-bold text-blue-300">
                      {block.data?.topContentType || '待获取'}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* 3-Platform Side-by-Side ROI Comparison Board */}
          <section className="rounded-2xl border border-cyan-500/25 bg-slate-900/80 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-cyan-400" />
                  <span>三平台 ROI 横向对比看板（X vs 小红书 vs 微信公众号）</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  仅依据真实录入数据自动计算单篇均曝光、互动率与单位耗时 ROI；缺项严格显示“待获取”。
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setRoiPeriod('last7Days')}
                  className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                    roiPeriod === 'last7Days'
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  近 7 天对比
                </button>
                <button
                  type="button"
                  onClick={() => setRoiPeriod('last14Days')}
                  className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                    roiPeriod === 'last14Days'
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  近 14 天对比
                </button>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {PLATFORM_ORDER.map(pid => {
                const spec = PLATFORM_SPECS[pid];
                const stats = reviewSummary?.byPlatform?.[pid]?.[roiPeriod];
                return (
                  <div
                    key={pid}
                    className="rounded-2xl border border-slate-800 bg-slate-950/75 p-4 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
                      <span className={`rounded-md border px-2 py-0.5 font-bold ${spec.badgeClass}`}>
                        {spec.name}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        已录 {stats?.recordedDays ?? 0} 天
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-2.5">
                        <div className="text-[10px] text-slate-400">发布 / 总曝光</div>
                        <div className="mt-0.5 font-bold text-white">
                          {formatNullableMetric(stats?.totalPublished, '篇')} ·{' '}
                          {formatNullableMetric(stats?.totalImpressions)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-2.5">
                        <div className="text-[10px] text-slate-400">单篇均曝光</div>
                        <div className="mt-0.5 font-bold text-cyan-300">
                          {formatNullableMetric(stats?.impressionsPerPost)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-2.5">
                        <div className="text-[10px] text-slate-400">总互动 / 互动率</div>
                        <div className="mt-0.5 font-bold text-emerald-300">
                          {formatNullableMetric(stats?.totalEngagements)}
                          {stats?.engagementRatePct != null ? ` (${stats.engagementRatePct}%)` : ''}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-2.5">
                        <div className="text-[10px] text-slate-400">净增粉 / 潜在客户</div>
                        <div className="mt-0.5 font-bold text-white">
                          {formatNullableMetric(stats?.netFollowers)} /{' '}
                          {formatNullableMetric(stats?.totalPotentialClients)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5">
                        <div className="text-[10px] text-amber-300">每小时曝光 ROI</div>
                        <div className="mt-0.5 font-bold text-amber-200">
                          {formatNullableMetric(stats?.impressionsPerHour, ' /h')}
                        </div>
                      </div>
                      <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5">
                        <div className="text-[10px] text-amber-300">每小时互动 ROI</div>
                        <div className="mt-0.5 font-bold text-amber-200">
                          {formatNullableMetric(stats?.engagementsPerHour, ' /h')}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/60">
                      <span>总投入耗时：{formatNullableMetric(stats?.totalProductionMinutes, ' 分')}</span>
                      <span>最优：{stats?.topContentType || '待获取'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Daily Real Metrics Form (Per-Platform) */}
          <form
            onSubmit={handleSaveMetrics}
            className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">录入分平台真实运营数据</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  同一天可分别录入 X、小红书、微信公众号三个平台的数据互不覆盖；没有可靠数据的字段直接留空，绝不虚构。
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
                {PLATFORM_ORDER.map(pid => {
                  const spec = PLATFORM_SPECS[pid];
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => setForm(f => ({ ...f, platform: pid }))}
                      className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                        form.platform === pid
                          ? `${spec.badgeClass} border`
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {spec.shortName}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">日期</span>
                <input
                  type="date"
                  value={form.logDate}
                  onChange={e => setForm(f => ({ ...f, logDate: e.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                />
              </label>
              {[
                { key: 'publishedCount', label: '实际发布数' },
                {
                  key: 'totalImpressions',
                  label: form.platform === 'wechat' ? '总阅读 / 曝光量' : '总曝光量'
                },
                {
                  key: 'verifiedImpressions',
                  label: form.platform === 'x' ? '认证用户曝光' : '搜索来源曝光'
                },
                { key: 'likes', label: form.platform === 'wechat' ? '点赞 / 在看' : '点赞' },
                { key: 'bookmarks', label: '收藏' },
                { key: 'replies', label: '评论 / 留言' },
                { key: 'reposts', label: '转发 / 分享' },
                { key: 'newFollowers', label: '新增关注' },
                { key: 'unfollowed', label: '取关人数' },
                { key: 'profileVisits', label: '主页访问量' },
                { key: 'dmInquiries', label: '私信 / 后台咨询' },
                { key: 'potentialClients', label: '潜在商业客户' },
                { key: 'productionMinutes', label: '该平台制作耗时(分)' }
              ].map(field => (
                <label key={field.key} className="space-y-1">
                  <span className="text-slate-400">{field.label}</span>
                  <input
                    type="number"
                    min={0}
                    placeholder="待获取"
                    value={(form as any)[field.key]}
                    onChange={e => setForm(f => ({ ...f, [field.key]: e.target.value }))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white placeholder-slate-600"
                  />
                </label>
              ))}
              <label className="space-y-1">
                <span className="text-slate-400">表现最好内容类型</span>
                <select
                  value={form.bestContentType}
                  onChange={e => setForm(f => ({ ...f, bestContentType: e.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                >
                  <option value="">待获取</option>
                  {CONTENT_TYPES.map(t => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <input
                type="text"
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                placeholder={`当日【${PLATFORM_SPECS[form.platform].shortName}】复盘备注（例如：哪篇封面点击最高、下次怎么调开头）`}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500"
              />
              <button
                type="submit"
                disabled={savingMetrics}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingMetrics
                  ? '保存中...'
                  : `保存【${PLATFORM_SPECS[form.platform].shortName}】真实记录`}
              </button>
            </div>
            {metricsSavedToast && (
              <div className="text-xs text-emerald-300">{metricsSavedToast}</div>
            )}
          </form>

          {/* Historical Metrics Table with Platform Filter */}
          {metricsLogs.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3 overflow-x-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">分平台每日运营记录台账</h3>
                <div className="flex items-center gap-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTablePlatformFilter('all')}
                    className={`rounded-lg px-2.5 py-1 font-medium ${
                      tablePlatformFilter === 'all'
                        ? 'bg-slate-200 text-slate-950'
                        : 'border border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    全部 ({metricsLogs.length})
                  </button>
                  {PLATFORM_ORDER.map(pid => (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => setTablePlatformFilter(pid)}
                      className={`rounded-lg border px-2.5 py-1 font-medium ${
                        tablePlatformFilter === pid
                          ? PLATFORM_SPECS[pid].badgeClass
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      {PLATFORM_SPECS[pid].shortName} (
                      {metricsLogs.filter(m => m.platform === pid).length})
                    </button>
                  ))}
                </div>
              </div>

              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 px-2">日期</th>
                    <th className="py-2 px-2">平台</th>
                    <th className="py-2 px-2">发布</th>
                    <th className="py-2 px-2">曝光/阅读</th>
                    <th className="py-2 px-2">赞/藏/评/转</th>
                    <th className="py-2 px-2">新粉/取关</th>
                    <th className="py-2 px-2">耗时(分)</th>
                    <th className="py-2 px-2">私信/客户</th>
                    <th className="py-2 px-2">最佳类型</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredMetricsLogs.map(m => (
                    <tr key={m.id}>
                      <td className="py-2 px-2 font-mono text-cyan-300">{m.logDate}</td>
                      <td className="py-2 px-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            PLATFORM_SPECS[m.platform || 'x'].badgeClass
                          }`}
                        >
                          {PLATFORM_SPECS[m.platform || 'x'].shortName}
                        </span>
                      </td>
                      <td className="py-2 px-2">{formatNullableMetric(m.publishedCount)}</td>
                      <td className="py-2 px-2">{formatNullableMetric(m.totalImpressions)}</td>
                      <td className="py-2 px-2">
                        {formatNullableMetric(m.likes)} / {formatNullableMetric(m.bookmarks)} /{' '}
                        {formatNullableMetric(m.replies)} / {formatNullableMetric(m.reposts)}
                      </td>
                      <td className="py-2 px-2">
                        {formatNullableMetric(m.newFollowers)} / {formatNullableMetric(m.unfollowed)}
                      </td>
                      <td className="py-2 px-2">{formatNullableMetric(m.productionMinutes)}</td>
                      <td className="py-2 px-2">
                        {formatNullableMetric(m.dmInquiries)} /{' '}
                        {formatNullableMetric(m.potentialClients)}
                      </td>
                      <td className="py-2 px-2">{m.bestContentType || '待获取'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Lightbox Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 cursor-zoom-out"
        >
          <div className="max-w-4xl w-full space-y-2" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-semibold">{previewImage.title}</span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="rounded-lg bg-slate-800 px-3 py-1 hover:bg-slate-700"
              >
                关闭
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImage.url}
              alt={previewImage.title}
              className="w-full max-h-[82vh] object-contain rounded-xl border border-slate-700 bg-[#F9F9F6]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
