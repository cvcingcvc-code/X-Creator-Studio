'use client';

import React, { useState, useEffect } from 'react';
import {
  Flame,
  Target,
  Sparkles,
  Copy,
  Check,
  CheckCircle2,
  Send,
  Trash2,
  Plus,
  BookOpen,
  MessageSquare,
  TrendingUp,
  Smartphone,
  Edit3,
  ClipboardCheck,
  Info,
  Save,
  RotateCcw,
  AlertTriangle,
  Clock,
  MessageSquarePlus,
  BookMarked,
  ExternalLink,
  UserPlus,
  Users,
  Layers,
  FileText
} from 'lucide-react';
import { PlatformId, StudioGoalType } from '@/types';
import {
  evaluatePlatformReachHealth,
  inferPlatformFromGoal,
  PLATFORM_ORDER,
  PLATFORM_SPECS
} from '@/lib/platforms/platform-specs';

interface StudioDeskTabProps {
  creatorHandle: string;
  onGoToKnowledge: () => void;
  onRefreshStats?: () => void;
}

const GOAL_CARDS: Array<{
  id: StudioGoalType;
  label: string;
  desc: string;
  platformBadge: string;
  icon: any;
  highlight?: boolean;
}> = [
  {
    id: 'tri_platform_sync',
    label: '三平台一源多发',
    desc: '一次同步产出 X + 小红书 + 公众号',
    platformBadge: '三平台同步',
    icon: Layers,
    highlight: true
  },
  {
    id: 'exposure',
    label: 'X 增加曝光',
    desc: '实战锐评强钩子、零外链',
    platformBadge: 'X',
    icon: TrendingUp
  },
  {
    id: 'engagement',
    label: 'X 引导互动',
    desc: '拉高评论回复与真实讨论',
    platformBadge: 'X',
    icon: MessageSquare
  },
  {
    id: 'reply_value',
    label: 'X 大 V 价值热评',
    desc: '45-95字增量评、拒水评',
    platformBadge: 'X',
    icon: MessageSquarePlus
  },
  {
    id: 'xhs_repurpose',
    label: '小红书科普图文',
    desc: '≤20字标题 + 3:4分镜 + 清单',
    platformBadge: '小红书',
    icon: BookMarked
  },
  {
    id: 'wechat_deep',
    label: '公众号深度长文',
    desc: '搜一搜标题 + 摘要 + 结构化长文',
    platformBadge: '公众号',
    icon: FileText
  },
  {
    id: 'app_validation',
    label: '做 APP 蓄水',
    desc: '试探痛点、攒种子用户',
    platformBadge: 'X',
    icon: Smartphone
  },
  {
    id: 'custom',
    label: '自定义目标',
    desc: '按下方自选平台定制表达',
    platformBadge: '自选',
    icon: Edit3
  }
];

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function StudioDeskTab({
  creatorHandle,
  onGoToKnowledge,
  onRefreshStats
}: StudioDeskTabProps) {
  const [summary, setSummary] = useState<any>(null);
  const [dailyGrowth, setDailyGrowth] = useState<any>(null);
  const [replyTargets, setReplyTargets] = useState<any[]>([]);
  const [newTargetHandle, setNewTargetHandle] = useState('');
  const [newTargetNote, setNewTargetNote] = useState('');
  const [addingTarget, setAddingTarget] = useState(false);
  const [hotspots, setHotspots] = useState<any[]>([]);
  const [drafts, setDrafts] = useState<any[]>([]);
  const [draftView, setDraftView] = useState<'ready' | 'published'>('ready');
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>('all');

  // 热点导入
  const [importText, setImportText] = useState('');
  const [sourceNote, setSourceNote] = useState('同事/Grok 搜集');
  const [importing, setImporting] = useState(false);
  const [importTip, setImportTip] = useState<string | null>(null);

  // 目标与生成
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const [quickIdeaText, setQuickIdeaText] = useState('');
  const [goalType, setGoalType] = useState<StudioGoalType>('tri_platform_sync');
  const [customPlatform, setCustomPlatform] = useState<PlatformId>('x');
  const [goalDetail, setGoalDetail] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genNotice, setGenNotice] = useState<string | null>(null);
  const [gptPrompt, setGptPrompt] = useState<string | null>(null);

  // 复制提示状态
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedTitleId, setCopiedTitleId] = useState<string | null>(null);
  const [copiedCommentId, setCopiedCommentId] = useState<string | null>(null);
  const [copiedGpt, setCopiedGpt] = useState(false);

  // 草稿在线编辑状态
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editMainText, setEditMainText] = useState('');
  const [editFirstComment, setEditFirstComment] = useState('');
  const [savingDraftId, setSavingDraftId] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [hsRes, drRes, grRes] = await Promise.all([
        fetch(`/api/studio/hotspots?handle=${encodeURIComponent(creatorHandle)}`),
        fetch(`/api/studio/drafts?handle=${encodeURIComponent(creatorHandle)}`),
        fetch(`/api/studio/growth?handle=${encodeURIComponent(creatorHandle)}`)
      ]);
      const hsData = await hsRes.json();
      const drData = await drRes.json();
      const grData = await grRes.json();

      setHotspots(hsData.hotspots || []);
      setDrafts(drData.drafts || []);
      setSummary(drData.summary || hsData.summary || null);
      if (grData.daily) setDailyGrowth(grData.daily);
      if (grData.targets) setReplyTargets(grData.targets);
      if (onRefreshStats) onRefreshStats();
    } catch (err) {
      console.error('加载创作台失败:', err);
    }
  };

  const handleCheckin = async (
    metric: 'mainPosts' | 'valueReplies' | 'xhsRepurposed' | 'wechatPublished' | 'unfollowed',
    delta: number
  ) => {
    try {
      const res = await fetch('/api/studio/growth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ creatorHandle, action: 'checkin', metric, delta })
      });
      const data = await res.json();
      if (data.success && data.daily) {
        setDailyGrowth(data.daily);
      }
    } catch {}
  };

  const handleAddReplyTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTargetHandle.trim()) return;
    setAddingTarget(true);
    try {
      const res = await fetch('/api/studio/growth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creatorHandle,
          action: 'add_target',
          targetHandle: newTargetHandle.trim(),
          note: newTargetNote.trim()
        })
      });
      const data = await res.json();
      if (data.success && data.targets) {
        setReplyTargets(data.targets);
        setNewTargetHandle('');
        setNewTargetNote('');
      } else {
        alert(data.error || '添加失败');
      }
    } catch (err: any) {
      alert(`添加失败：${err.message}`);
    } finally {
      setAddingTarget(false);
    }
  };

  const handleDeleteReplyTarget = async (id: string) => {
    await fetch(`/api/studio/growth?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    loadAll();
  };

  const handleCopyPromptDirectly = async () => {
    const selected = hotspots.find(h => h.id === selectedHotspotId);
    const useText = quickIdeaText.trim() || selected?.content || '';
    if (!useText) {
      alert('请先在上方选中一条热点，或在输入框粘贴素材/大 V 原帖后再复制专属 Prompt');
      return;
    }
    try {
      const res = await fetch('/api/studio/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creatorHandle,
          hotspotTitle: quickIdeaText.trim() ? undefined : selected?.title,
          hotspotText: useText,
          targetPlatform: goalType === 'custom' ? customPlatform : undefined,
          goalType,
          goalDetail: goalDetail.trim()
        })
      });
      const data = await res.json();
      if (data.success && data.prompt) {
        setGptPrompt(data.prompt);
        await copyTextSafely(data.prompt);
        setCopiedGpt(true);
        setTimeout(() => setCopiedGpt(false), 2000);
      } else {
        alert(data.error || '生成专属 Prompt 失败');
      }
    } catch (err: any) {
      alert(`请求失败：${err.message}`);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creatorHandle]);

  const handleImportHotspots = async () => {
    if (!importText.trim()) return;
    setImporting(true);
    setImportTip(null);
    try {
      const res = await fetch('/api/studio/hotspots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creatorHandle,
          rawText: importText.trim(),
          sourceNote: sourceNote.trim() || '人工导入'
        })
      });
      const data = await res.json();
      if (data.success) {
        setImportText('');
        setImportTip(
          `已导入 ${data.imported?.length || 0} 条热点${
            data.skippedDuplicates ? `（跳过 ${data.skippedDuplicates} 条重复）` : ''
          }`
        );
        if (data.imported?.length > 0) {
          setSelectedHotspotId(data.imported[0].id);
        }
        await loadAll();
      } else {
        setImportTip(`导入失败：${data.error}`);
      }
    } catch (err: any) {
      setImportTip(`网络异常：${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  const handleDeleteHotspot = async (id: string) => {
    await fetch(`/api/studio/hotspots?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (selectedHotspotId === id) setSelectedHotspotId(null);
    loadAll();
  };

  const handleGenerate = async () => {
    const selected = hotspots.find(h => h.id === selectedHotspotId);
    const useText = quickIdeaText.trim() || selected?.content || '';
    if (!useText) {
      alert('请先在左侧选中一条已导入的热点，或直接输入一条临时想法/知识点');
      return;
    }

    setGenerating(true);
    setGenNotice(null);
    try {
      const res = await fetch('/api/studio/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creatorHandle,
          hotspotId: quickIdeaText.trim() ? undefined : selected?.id,
          hotspotTitle: quickIdeaText.trim() ? undefined : selected?.title,
          hotspotText: useText,
          targetPlatform: goalType === 'custom' ? customPlatform : undefined,
          goalType,
          goalDetail: goalDetail.trim(),
          count: 3
        })
      });
      const data = await res.json();
      if (data.success) {
        setGenNotice(data.notice || null);
        setGptPrompt(data.gptBridgePrompt || null);
        setDraftView('ready');
        if (goalType === 'tri_platform_sync') {
          setPlatformFilter('all');
        }
        await loadAll();
      } else {
        alert(`生成失败：${data.error}`);
      }
    } catch (err: any) {
      alert(`生成请求异常：${err.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyDraft = async (draft: any, openPlatform = false) => {
    const platform: PlatformId = draft.targetPlatform || inferPlatformFromGoal(draft.goalType);
    const ok = await copyTextSafely(draft.mainText);
    if (ok) {
      setCopiedId(draft.id);
      setTimeout(() => setCopiedId(prev => (prev === draft.id ? null : prev)), 2000);
    }

    await fetch('/api/studio/drafts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId: draft.id, action: 'copy' })
    });
    loadAll();

    if (openPlatform) {
      const targetUrl =
        platform === 'x'
          ? `https://x.com/intent/tweet?text=${encodeURIComponent(draft.mainText)}`
          : PLATFORM_SPECS[platform].publishUrl;
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleCopyTitle = async (draft: any) => {
    if (!draft.title) return;
    const ok = await copyTextSafely(draft.title);
    if (ok) {
      setCopiedTitleId(draft.id);
      setTimeout(() => setCopiedTitleId(prev => (prev === draft.id ? null : prev)), 2000);
    }
  };

  const handleCopyComment = async (draft: any) => {
    if (!draft.firstComment) return;
    const ok = await copyTextSafely(draft.firstComment);
    if (ok) {
      setCopiedCommentId(draft.id);
      setTimeout(() => setCopiedCommentId(prev => (prev === draft.id ? null : prev)), 2000);
    }
  };

  const handleMarkPublished = async (draft: any) => {
    const res = await fetch('/api/studio/drafts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId: draft.id, action: 'publish' })
    });
    const data = await res.json();
    if (!data.success) {
      alert(data.error || '标记失败');
      return;
    }
    loadAll();
  };

  const handleUnpublish = async (draftId: string) => {
    const res = await fetch('/api/studio/drafts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId, action: 'unpublish' })
    });
    const data = await res.json();
    if (!data.success) {
      alert(data.error || '撤回失败');
      return;
    }
    loadAll();
  };

  const handleStartEdit = (draft: any) => {
    setEditingDraftId(draft.id);
    setEditTitle(draft.title || '');
    setEditMainText(draft.mainText || '');
    setEditFirstComment(draft.firstComment || '');
  };

  const handleSaveEdit = async (draftId: string) => {
    if (!editMainText.trim()) {
      alert('正文不能为空');
      return;
    }
    setSavingDraftId(draftId);
    try {
      const res = await fetch('/api/studio/drafts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          draftId,
          action: 'edit',
          title: editTitle,
          mainText: editMainText,
          firstComment: editFirstComment
        })
      });
      const data = await res.json();
      if (data.success) {
        setEditingDraftId(null);
        await loadAll();
      } else {
        alert(data.error || '保存失败');
      }
    } catch (err: any) {
      alert(`保存编辑失败：${err.message}`);
    } finally {
      setSavingDraftId(null);
    }
  };

  const handleDeleteDraft = async (id: string) => {
    await fetch(`/api/studio/drafts?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    loadAll();
  };

  const statusFilteredDrafts = drafts.filter(d =>
    draftView === 'published' ? d.status === 'published' : d.status !== 'published'
  );

  const visibleDrafts = statusFilteredDrafts.filter(d => {
    if (platformFilter === 'all') return true;
    const p: PlatformId = d.targetPlatform || inferPlatformFromGoal(d.goalType);
    return p === platformFilter;
  });

  const platformCounts: Record<PlatformId, number> = {
    x: statusFilteredDrafts.filter(d => (d.targetPlatform || inferPlatformFromGoal(d.goalType)) === 'x').length,
    xiaohongshu: statusFilteredDrafts.filter(
      d => (d.targetPlatform || inferPlatformFromGoal(d.goalType)) === 'xiaohongshu'
    ).length,
    wechat: statusFilteredDrafts.filter(
      d => (d.targetPlatform || inferPlatformFromGoal(d.goalType)) === 'wechat'
    ).length
  };

  return (
    <div className="space-y-5">
      {/* Top compact status bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="frost-card rounded-2xl p-3.5 border border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-400">文本生成引擎</div>
            <div className="text-xs font-bold text-white mt-0.5">
              {summary?.llmConfigured
                ? `${summary.llmProvider} (${summary.llmModel})`
                : '未配置 DEEPSEEK_API_KEY'}
            </div>
          </div>
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              summary?.llmConfigured ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
            }`}
          />
        </div>

        <button
          onClick={onGoToKnowledge}
          className="frost-card rounded-2xl p-3.5 border border-slate-800 hover:border-cyan-500/40 transition-colors flex items-center justify-between text-left"
        >
          <div>
            <div className="text-[11px] text-slate-400">我的历史风格样本</div>
            <div className="text-xs font-bold text-white mt-0.5">
              {summary?.styleSamplesCount || 0} 篇
              <span className="ml-1.5 text-[10px] font-normal text-cyan-400">
                {(summary?.styleSamplesCount || 0) === 0 ? '去导入历史帖子 →' : '管理风格库 →'}
              </span>
            </div>
          </div>
          <BookOpen className="h-4 w-4 text-cyan-400" />
        </button>

        <div className="frost-card rounded-2xl p-3.5 border border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-400">三平台待发文案池</div>
            <div className="text-base font-mono font-bold text-cyan-300">
              {summary?.readyDraftsCount || 0} 条
            </div>
          </div>
          <Sparkles className="h-4 w-4 text-cyan-400" />
        </div>

        <div className="frost-card rounded-2xl p-3.5 border border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-400">已发布防重账本</div>
            <div className="text-base font-mono font-bold text-emerald-400">
              {summary?.publishedDraftsCount || 0} 条
            </div>
          </div>
          <ClipboardCheck className="h-4 w-4 text-emerald-400" />
        </div>
      </div>

      {/* X Publish Cadence Guard Banner */}
      {summary?.cadence && (
        <div
          className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            summary.cadence.status === 'ready'
              ? 'border-emerald-500/25 bg-emerald-500/5 text-emerald-200'
              : summary.cadence.status === 'cooldown'
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <Clock
              className={`h-4 w-4 shrink-0 mt-0.5 ${
                summary.cadence.status === 'ready'
                  ? 'text-emerald-400'
                  : summary.cadence.status === 'cooldown'
                  ? 'text-amber-400'
                  : 'text-rose-400'
              }`}
            />
            <div className="space-y-0.5">
              <div className="font-semibold flex flex-wrap items-center gap-2">
                <span>
                  X 主帖发帖节奏护栏：今日主帖 {summary.cadence.publishedTodayCount} / {summary.cadence.recommendedDailyMax} 条
                </span>
                <span className="rounded-full bg-slate-900/70 px-2 py-0.5 text-[10px] font-mono">
                  {summary.cadence.status === 'ready'
                    ? '黄金发布窗口'
                    : summary.cadence.status === 'cooldown'
                    ? `冷却中 · 建议间隔 ${summary.cadence.cooldownHours}h`
                    : '今日 X 主帖已达建议上限'}
                </span>
              </div>
              <p className="text-[11px] opacity-90 leading-relaxed">{summary.cadence.advice}</p>
            </div>
          </div>

          {summary.cadence.status !== 'ready' && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setGoalType('reply_value')}
                className="rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 transition-colors"
              >
                大 V 价值热评 →
              </button>
              <button
                type="button"
                onClick={() => setGoalType('xhs_repurpose')}
                className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200 hover:bg-rose-500/20 transition-colors"
              >
                转小红书
              </button>
              <button
                type="button"
                onClick={() => setGoalType('wechat_deep')}
                className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20 transition-colors"
              >
                沉淀公众号
              </button>
            </div>
          )}
        </div>
      )}

      {/* Daily Growth Action Playbook (5 KPI Check-in Cards across X + XHS + WeChat) */}
      {dailyGrowth && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="frost-card rounded-2xl p-3 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">今日 X 主帖</span>
              <span className="font-mono font-bold text-cyan-300">
                {dailyGrowth.mainPosts.done} / {dailyGrowth.mainPosts.target}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  dailyGrowth.mainPosts.done > dailyGrowth.mainPosts.target ? 'bg-rose-500' : 'bg-cyan-500'
                }`}
                style={{
                  width: `${Math.min(100, (dailyGrowth.mainPosts.done / dailyGrowth.mainPosts.target) * 100)}%`
                }}
              />
            </div>
            <div className="text-[10px] text-slate-500">实战锐评 + 一图看懂</div>
          </div>

          <div className="frost-card rounded-2xl p-3 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">大 V 价值热评</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-emerald-400">
                  {dailyGrowth.valueReplies.done} / {dailyGrowth.valueReplies.target}
                </span>
                <button
                  type="button"
                  onClick={() => handleCheckin('valueReplies', 1)}
                  className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-500/25"
                >
                  +1
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full"
                style={{
                  width: `${Math.min(100, (dailyGrowth.valueReplies.done / Math.max(dailyGrowth.valueReplies.target, 1)) * 100)}%`
                }}
              />
            </div>
            <div className="text-[10px] text-slate-500">每条 45–95 字增量回复</div>
          </div>

          <div className="frost-card rounded-2xl p-3 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">小红书图文同步</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-rose-300">
                  {dailyGrowth.xhsRepurposed.done} / {dailyGrowth.xhsRepurposed.target}
                </span>
                <button
                  type="button"
                  onClick={() => handleCheckin('xhsRepurposed', 1)}
                  className="rounded bg-rose-500/15 border border-rose-500/30 px-1.5 py-0.5 text-[10px] text-rose-300 hover:bg-rose-500/25"
                >
                  +1
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-rose-500 rounded-full"
                style={{
                  width: `${Math.min(100, (dailyGrowth.xhsRepurposed.done / dailyGrowth.xhsRepurposed.target) * 100)}%`
                }}
              />
            </div>
            <div className="text-[10px] text-slate-500">3:4 收藏流科普对比卡</div>
          </div>

          <div className="frost-card rounded-2xl p-3 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">公众号深度沉淀</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-emerald-300">
                  {dailyGrowth.wechatPublished?.done ?? 0} / {dailyGrowth.wechatPublished?.target ?? 1}
                </span>
                <button
                  type="button"
                  onClick={() => handleCheckin('wechatPublished', 1)}
                  className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-500/25"
                >
                  +1
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-400 rounded-full"
                style={{
                  width: `${Math.min(
                    100,
                    ((dailyGrowth.wechatPublished?.done ?? 0) / (dailyGrowth.wechatPublished?.target ?? 1)) * 100
                  )}%`
                }}
              />
            </div>
            <div className="text-[10px] text-slate-500">搜一搜长尾 + 商业信任</div>
          </div>

          <div
            className={`frost-card rounded-2xl p-3 border space-y-2 ${
              dailyGrowth.unfollowed.warning ? 'border-rose-500/40 bg-rose-950/15' : 'border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">温和洗粉取关</span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`font-mono font-bold ${
                    dailyGrowth.unfollowed.warning ? 'text-rose-400' : 'text-amber-300'
                  }`}
                >
                  {dailyGrowth.unfollowed.done} / {dailyGrowth.unfollowed.target}
                </span>
                <button
                  type="button"
                  onClick={() => handleCheckin('unfollowed', 5)}
                  disabled={dailyGrowth.unfollowed.done >= dailyGrowth.unfollowed.safeMax}
                  className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] text-amber-300 hover:bg-amber-500/25 disabled:opacity-40"
                >
                  +5
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  dailyGrowth.unfollowed.warning ? 'bg-rose-500' : 'bg-amber-500'
                }`}
                style={{
                  width: `${Math.min(100, (dailyGrowth.unfollowed.done / dailyGrowth.unfollowed.target) * 100)}%`
                }}
              />
            </div>
            <div className={`text-[10px] ${dailyGrowth.unfollowed.warning ? 'text-rose-300 font-semibold' : 'text-slate-500'}`}>
              {dailyGrowth.unfollowed.warning || '每日温和清理 ≤ 45 人'}
            </div>
          </div>
        </div>
      )}

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (5 cols): Import Hotspots + Pick Goal/Platform + Generate */}
        <div className="lg:col-span-5 space-y-4">
          {/* 1. 人工/他人热点一键导入 */}
          <div className="frost-card rounded-2xl p-4 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-orange-400" />
                <span>① 一键导入素材/热点（一次输入，三平台复用）</span>
              </h3>
            </div>

            <textarea
              rows={4}
              value={importText}
              onChange={e => setImportText(e.target.value)}
              placeholder="直接粘贴热点、知识点或大 V 观点；一次导入多条可用 --- 分隔..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500/50 focus:outline-none leading-relaxed"
            />

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={sourceNote}
                onChange={e => setSourceNote(e.target.value)}
                placeholder="来源备注（如：同事搜集 / Grok）"
                className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-300 focus:border-cyan-500/40 focus:outline-none"
              />
              <button
                onClick={handleImportHotspots}
                disabled={importing || !importText.trim()}
                className="flex items-center gap-1 rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-40 transition-colors"
              >
                <Plus className="h-3.5 w-3.5 text-cyan-400" />
                <span>{importing ? '导入中...' : '入库素材'}</span>
              </button>
            </div>

            {importTip && (
              <div className="rounded-lg bg-cyan-500/10 border border-cyan-500/20 px-3 py-1.5 text-[11px] text-cyan-300">
                {importTip}
              </div>
            )}

            {hotspots.length > 0 && (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 pt-1 border-t border-slate-800/70">
                <div className="text-[11px] text-slate-400">
                  点击选中一条素材用于创作（共 {hotspots.length} 条）：
                </div>
                {hotspots.map(hs => {
                  const isSelected = selectedHotspotId === hs.id;
                  return (
                    <div
                      key={hs.id}
                      onClick={() => {
                        setSelectedHotspotId(hs.id);
                        setQuickIdeaText('');
                      }}
                      className={`cursor-pointer rounded-xl border p-2.5 text-xs transition-all flex items-start justify-between gap-2 ${
                        isSelected
                          ? 'border-cyan-500/60 bg-cyan-500/10'
                          : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.2 text-[10px] ${
                              hs.status === 'used'
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : 'bg-orange-500/10 text-orange-300'
                            }`}
                          >
                            {hs.status === 'used' ? '已发过' : '待写'}
                          </span>
                          <span className="font-medium text-slate-200 truncate">{hs.title}</span>
                        </div>
                        <div className="text-[10px] text-slate-500">{hs.sourceNote}</div>
                      </div>
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          handleDeleteHotspot(hs.id);
                        }}
                        className="text-slate-500 hover:text-rose-400 shrink-0"
                        title="删除热点"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. 选择同步模式或单平台目标并生成 */}
          <div className="frost-card rounded-2xl p-4 border border-slate-800 space-y-3.5">
            <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
              <Target className="h-4 w-4 text-cyan-400" />
              <span>② 选择三平台同步或单平台精作</span>
            </h3>

            <div className="grid grid-cols-2 gap-2">
              {GOAL_CARDS.map(g => {
                const Icon = g.icon;
                const active = goalType === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGoalType(g.id)}
                    className={`rounded-xl border p-2.5 text-left transition-all ${
                      g.highlight ? 'col-span-2' : ''
                    } ${
                      active
                        ? g.highlight
                          ? 'border-cyan-400/70 bg-gradient-to-r from-cyan-500/20 via-rose-500/10 to-emerald-500/20 text-white'
                          : 'border-cyan-500/60 bg-cyan-500/15 text-white'
                        : 'border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 text-xs font-semibold">
                      <span className="flex items-center gap-1.5">
                        <Icon className={`h-3.5 w-3.5 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
                        <span>{g.label}</span>
                      </span>
                      <span className="rounded bg-slate-950/70 px-1.5 py-0.5 text-[9px] text-slate-300">
                        {g.platformBadge}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{g.desc}</div>
                  </button>
                );
              })}
            </div>

            {goalType === 'custom' && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">目标平台：</span>
                {PLATFORM_ORDER.map(pid => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setCustomPlatform(pid)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                      customPlatform === pid
                        ? PLATFORM_SPECS[pid].badgeClass
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    {PLATFORM_SPECS[pid].shortName}
                  </button>
                ))}
              </div>
            )}

            <input
              type="text"
              value={goalDetail}
              onChange={e => setGoalDetail(e.target.value)}
              placeholder={
                goalType === 'tri_platform_sync'
                  ? '补充想强调的真实案例、痛点或目标受众（将同步融入 X / 小红书 / 公众号）'
                  : goalType === 'reply_value'
                  ? '补充你的实战经历/数据点（可选，将融入 45-95 字高价值评论）'
                  : goalType === 'xhs_repurpose'
                  ? '补充小红书目标人群或想突出的省钱/避坑点（可选）'
                  : goalType === 'wechat_deep'
                  ? '补充希望展开的案例、搜一搜关键词或文末引导方向（可选）'
                  : goalType === 'app_validation'
                  ? '补充 APP 方向（可选，如：帮独立开发者做内容防重的小工具）'
                  : '补充本次具体目标或想引导的观点（可选）'
              }
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />

            <textarea
              rows={2}
              value={quickIdeaText}
              onChange={e => setQuickIdeaText(e.target.value)}
              placeholder={
                goalType === 'tri_platform_sync'
                  ? '直接粘贴 1 条核心素材或知识点，一键产出 X + 小红书 + 公众号三套原生文案...'
                  : goalType === 'reply_value'
                  ? '直接粘贴大 V 刚发 30 分钟内的热帖原文，一键生成 3 条 45-95 字高价值评论...'
                  : goalType === 'xhs_repurpose'
                  ? '直接粘贴你想转成小红书图文笔记的原帖或知识点...'
                  : goalType === 'wechat_deep'
                  ? '直接粘贴想扩写沉淀成微信公众号长文的主题或大纲...'
                  : '或者不选上方素材，直接在这里输入一句临时想法...'
              }
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />

            <button
              onClick={handleGenerate}
              disabled={generating}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 py-2.5 text-xs font-bold text-white shadow-lg shadow-cyan-600/20 hover:from-cyan-500 hover:to-blue-500 transition-all disabled:opacity-50"
            >
              <Sparkles className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
              <span>
                {generating
                  ? '正在结合历史风格与各平台规则创作...'
                  : goalType === 'tri_platform_sync'
                  ? '一键同步生成三平台文案（X + 小红书 + 公众号）'
                  : '生成 3 版待发文案'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCopyPromptDirectly}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/70 py-2 text-[11px] text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300 transition-colors"
            >
              {copiedGpt ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>
                {copiedGpt
                  ? '已复制专属 Prompt！直接粘贴到 ChatGPT / Claude / Grok 出稿'
                  : goalType === 'tri_platform_sync'
                  ? '免 Key 复制「三平台一源多发」专属 Prompt'
                  : '免 Key 一键复制专属 Prompt（去 GPT / Grok 出稿）'}
              </span>
            </button>
          </div>

          {/* 3. 大 V 抢评雷达名单 */}
          <div className="frost-card rounded-2xl p-4 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Users className="h-4 w-4 text-emerald-400" />
                <span>③ X 大 V 抢评雷达名单（蓝标借势曝光）</span>
              </h3>
              <span className="text-[10px] text-slate-500 font-mono">{replyTargets.length} 个账号</span>
            </div>

            <form onSubmit={handleAddReplyTarget} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newTargetHandle}
                onChange={e => setNewTargetHandle(e.target.value)}
                placeholder="@大V账号 或粘贴主页链接"
                className="w-40 flex-1 rounded-xl border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500/50 focus:outline-none"
              />
              <input
                type="text"
                value={newTargetNote}
                onChange={e => setNewTargetNote(e.target.value)}
                placeholder="领域备注"
                className="w-24 rounded-xl border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300 placeholder-slate-500 focus:border-cyan-500/50 focus:outline-none"
              />
              <button
                type="submit"
                disabled={addingTarget || !newTargetHandle.trim()}
                className="flex items-center gap-1 rounded-xl bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-40"
              >
                <UserPlus className="h-3.5 w-3.5 text-emerald-400" />
                <span>加入</span>
              </button>
            </form>

            {replyTargets.length === 0 ? (
              <p className="text-[11px] text-slate-500 leading-relaxed">
                把你常关注的 10–15 个 AI / 独立开发大 V 加进来，每天顺着列表点开看 30 分钟内新帖，切「大 V 价值热评」模式抢前排评论。
              </p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {replyTargets.map(t => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/50 px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="font-mono text-cyan-300 font-semibold truncate">{t.targetHandle}</span>
                      {t.note && <span className="text-[10px] text-slate-400 truncate">{t.note}</span>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={t.profileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-200 hover:text-cyan-300"
                        title="去 X 查看最新帖"
                      >
                        <span>看新帖</span>
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setGoalType('reply_value')}
                        className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-500/25"
                      >
                        写热评
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReplyTarget(t.id)}
                        className="text-slate-500 hover:text-rose-400"
                        title="移除"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols): Ready Drafts + Platform Filter + One-Click Copy + Mark Published */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1">
              <button
                onClick={() => setDraftView('ready')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  draftView === 'ready'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                ③ 待发文案 ({drafts.filter(d => d.status !== 'published').length})
              </button>
              <button
                onClick={() => setDraftView('published')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  draftView === 'published'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                已发布记录 ({drafts.filter(d => d.status === 'published').length})
              </button>
            </div>

            {/* Platform Filter Pills */}
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={() => setPlatformFilter('all')}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  platformFilter === 'all'
                    ? 'bg-slate-200 text-slate-950'
                    : 'border border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                全部 ({statusFilteredDrafts.length})
              </button>
              {PLATFORM_ORDER.map(pid => (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setPlatformFilter(pid)}
                  className={`rounded-lg border px-2.5 py-1 font-medium transition-colors ${
                    platformFilter === pid
                      ? PLATFORM_SPECS[pid].badgeClass
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {PLATFORM_SPECS[pid].shortName} ({platformCounts[pid]})
                </button>
              ))}
            </div>
          </div>

          {genNotice && draftView === 'ready' && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <Info className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{genNotice}</span>
              </div>
              {gptPrompt && (
                <button
                  type="button"
                  onClick={async () => {
                    await copyTextSafely(gptPrompt);
                    setCopiedGpt(true);
                    setTimeout(() => setCopiedGpt(false), 2000);
                  }}
                  className="shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
                >
                  {copiedGpt ? '已复制 Prompt' : '复制 Prompt'}
                </button>
              )}
            </div>
          )}

          {visibleDrafts.length === 0 ? (
            <div className="frost-card rounded-2xl p-10 border border-dashed border-slate-800 text-center space-y-2">
              <Sparkles className="h-8 w-8 text-slate-600 mx-auto" />
              <div className="text-sm font-semibold text-slate-300">
                {draftView === 'published' ? '当前筛选下还没有已发布记录' : '当前筛选下没有待发文案'}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {draftView === 'published'
                  ? '一键复制并手动发布到 X / 小红书 / 公众号后，点“标记已发”，这里会自动沉淀你的全平台发布账本。'
                  : '在左侧选中素材或粘贴想法，推荐直接点「三平台一源多发」，一次同步产出 X + 小红书 + 公众号三套原生草稿。'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleDrafts.map(draft => {
                const isPublished = draft.status === 'published';
                const isBlocked = draft.complianceStatus === 'BLOCKED';
                const platform: PlatformId =
                  draft.targetPlatform || inferPlatformFromGoal(draft.goalType);
                const spec = PLATFORM_SPECS[platform];
                const goalLabel = GOAL_CARDS.find(g => g.id === draft.goalType)?.label || '目标';
                const health = evaluatePlatformReachHealth({
                  text: draft.mainText,
                  platform,
                  goalType: draft.goalType,
                  title: draft.title,
                  tags: draft.tags
                });

                return (
                  <div
                    key={draft.id}
                    className={`frost-card rounded-2xl p-4 border transition-all space-y-3 ${
                      isPublished
                        ? 'border-emerald-500/25 bg-emerald-950/10'
                        : isBlocked
                        ? 'border-rose-500/40 bg-rose-950/10'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {/* Header badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${spec.badgeClass}`}>
                          {spec.shortName}
                        </span>
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                          {goalLabel}
                        </span>
                        {draft.syncGroupId && (
                          <span className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] text-indigo-300">
                            一源三发组
                          </span>
                        )}
                        <span className="text-[11px] text-slate-300 font-medium">{draft.angle}</span>
                        {draft.status === 'copied' && (
                          <span className="rounded-md bg-blue-500/10 px-1.5 py-0.5 text-[10px] text-blue-300">
                            已复制
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span className="text-slate-500 font-mono">{health.charCount}字</span>
                        <span
                          className={`rounded-full px-2 py-0.5 border ${
                            draft.originalityStatus === 'passed'
                              ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
                              : 'border-amber-500/20 bg-amber-500/10 text-amber-300'
                          }`}
                        >
                          原创 {draft.originalityScore}%
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 border font-semibold ${
                            draft.complianceStatus === 'PASS'
                              ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                              : draft.complianceStatus === 'FLAGGED'
                              ? 'border-amber-500/20 bg-amber-500/10 text-amber-400'
                              : 'border-rose-500/30 bg-rose-500/20 text-rose-400'
                          }`}
                        >
                          {draft.complianceStatus === 'PASS'
                            ? '合规通过'
                            : draft.complianceStatus === 'FLAGGED'
                            ? '需复核'
                            : '高危拦截'}
                        </span>
                      </div>
                    </div>

                    {/* Main copy (supports inline editing + re-audit) */}
                    {editingDraftId === draft.id ? (
                      <div className="space-y-2.5">
                        {platform !== 'x' && (
                          <input
                            type="text"
                            value={editTitle}
                            onChange={e => setEditTitle(e.target.value)}
                            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-500/50 focus:outline-none"
                            placeholder={
                              platform === 'xiaohongshu'
                                ? '编辑小红书标题（建议 ≤ 20 字）...'
                                : '编辑公众号主标题（建议 15–28 字）...'
                            }
                          />
                        )}
                        <textarea
                          rows={platform === 'wechat' ? 10 : 6}
                          value={editMainText}
                          onChange={e => setEditMainText(e.target.value)}
                          className="w-full rounded-xl border border-cyan-500/50 bg-slate-950 p-3 text-xs text-slate-100 focus:outline-none leading-relaxed"
                          placeholder="编辑正文..."
                        />
                        <input
                          type="text"
                          value={editFirstComment}
                          onChange={e => setEditFirstComment(e.target.value)}
                          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500/50 focus:outline-none"
                          placeholder={
                            platform === 'wechat'
                              ? '编辑公众号推送摘要（≤ 120 字）...'
                              : '编辑自带首评 / 置顶评论引导语（可选）...'
                          }
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingDraftId(null)}
                            className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(draft.id)}
                            disabled={savingDraftId === draft.id}
                            className="flex items-center gap-1 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
                          >
                            <Save className="h-3.5 w-3.5" />
                            <span>{savingDraftId === draft.id ? '保存并重审中...' : '保存并重跑查重与合规'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {draft.title && (
                          <div className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <span className="text-[10px] text-slate-400 mr-1.5">
                                {platform === 'xiaohongshu'
                                  ? `标题 (${draft.title.length}/20)`
                                  : `标题 (${draft.title.length}字)`}
                              </span>
                              <span className="font-bold text-white">{draft.title}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyTitle(draft)}
                              className="shrink-0 rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-200 hover:text-cyan-300"
                            >
                              {copiedTitleId === draft.id ? '已复制' : '复制标题'}
                            </button>
                          </div>
                        )}

                        <div className="rounded-xl bg-slate-950 border border-slate-900 p-3.5 text-xs text-slate-100 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
                          {draft.mainText}
                        </div>

                        {Array.isArray(draft.tags) && draft.tags.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            {draft.tags.map((tag: string, i: number) => (
                              <span
                                key={i}
                                className="rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 text-slate-300"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}

                        {draft.firstComment && (
                          <div className="rounded-xl bg-slate-900/60 border border-slate-800/70 p-2.5 flex items-start justify-between gap-2 text-[11px]">
                            <div className="text-slate-300">
                              <span className="text-cyan-400 font-semibold">
                                {platform === 'wechat' ? '建议公众号摘要：' : '建议自带首评：'}
                              </span>
                              {draft.firstComment}
                            </div>
                            <button
                              onClick={() => handleCopyComment(draft)}
                              className="shrink-0 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:text-cyan-300"
                            >
                              {copiedCommentId === draft.id
                                ? '已复制'
                                : platform === 'wechat'
                                ? '复制摘要'
                                : '复制首评'}
                            </button>
                          </div>
                        )}
                      </>
                    )}

                    {/* Platform-Specific Reach Health Hints */}
                    {health.hints.length > 0 && !isPublished && (
                      <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-2.5 text-[11px] text-cyan-200/90 space-y-1">
                        <div className="font-semibold text-cyan-300">
                          {spec.shortName} 平台规则与曝光体检建议（配图规格：{spec.imageRatio}）：
                        </div>
                        {health.hints.map((hint, idx) => (
                          <div key={idx}>• {hint}</div>
                        ))}
                      </div>
                    )}

                    {/* Compliance notes detail */}
                    {draft.complianceNotes && draft.complianceNotes.length > 0 && (
                      <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5 text-[11px] text-amber-200 space-y-1">
                        <div className="font-semibold flex items-center gap-1 text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>合规审核提醒（点击“编辑”修改后将自动重审）：</span>
                        </div>
                        {draft.complianceNotes.map((note: string, idx: number) => (
                          <div key={idx}>• {note}</div>
                        ))}
                      </div>
                    )}

                    {/* Action bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
                      <div className="text-[10px] text-slate-500">
                        素材：{draft.hotspotTitle.slice(0, 24)} · 配图：{spec.imageRatio}
                        {draft.publishedAt
                          ? ` · 已发于 ${new Date(draft.publishedAt).toLocaleString()}`
                          : ''}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!isPublished && editingDraftId !== draft.id && (
                          <button
                            onClick={() => handleStartEdit(draft)}
                            className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white transition-colors"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>编辑</span>
                          </button>
                        )}

                        <button
                          onClick={() => handleCopyDraft(draft, false)}
                          className="flex items-center gap-1 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-colors"
                        >
                          {copiedId === draft.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              <span>已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>一键复制</span>
                            </>
                          )}
                        </button>

                        {!isPublished && !isBlocked && (
                          <button
                            onClick={() => handleCopyDraft(draft, true)}
                            className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs text-slate-200 hover:text-white transition-colors"
                          >
                            <Send className="h-3.5 w-3.5 text-cyan-400" />
                            <span>复制并打开{spec.shortName}</span>
                          </button>
                        )}

                        {isPublished ? (
                          <div className="flex items-center gap-1.5">
                            <span className="flex items-center gap-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>已记录入库</span>
                            </span>
                            <button
                              onClick={() => handleUnpublish(draft.id)}
                              className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs text-slate-300 hover:text-amber-300 transition-colors"
                              title="撤回到待发文案池"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>撤回</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleMarkPublished(draft)}
                            disabled={isBlocked}
                            className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                              isBlocked
                                ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                : 'bg-emerald-600 text-white hover:bg-emerald-500'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>标记已发 ✓</span>
                          </button>
                        )}

                        <button
                          onClick={() => handleDeleteDraft(draft.id)}
                          className="rounded-lg p-1.5 text-slate-500 hover:text-rose-400 transition-colors"
                          title="删除"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
