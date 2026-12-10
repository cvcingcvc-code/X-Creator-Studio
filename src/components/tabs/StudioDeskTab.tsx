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
  Users
} from 'lucide-react';
import { StudioGoalType } from '@/types';

interface StudioDeskTabProps {
  creatorHandle: string;
  onGoToKnowledge: () => void;
  onRefreshStats?: () => void;
}

const GOAL_CARDS: Array<{
  id: StudioGoalType;
  label: string;
  desc: string;
  icon: any;
}> = [
  { id: 'exposure', label: '增加曝光', desc: '实战锐评强钩子、零外链', icon: TrendingUp },
  { id: 'engagement', label: '引导互动', desc: '拉高评论回复与真实讨论', icon: MessageSquare },
  { id: 'reply_value', label: '大 V 价值热评', desc: '45-95字增量评、拒水评', icon: MessageSquarePlus },
  { id: 'xhs_repurpose', label: '小红书科普分流', desc: '硬核科普转小红书收藏流', icon: BookMarked },
  { id: 'app_validation', label: '做 APP 蓄水', desc: '试探痛点、攒种子用户', icon: Smartphone },
  { id: 'custom', label: '自定义目标', desc: '输入本次特定目的', icon: Edit3 }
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

function evaluateReachHints(text: string, goalType: StudioGoalType): string[] {
  const clean = (text || '').trim();
  const hints: string[] = [];
  if (goalType === 'reply_value') {
    if (clean.length < 35) {
      hints.push(`仅 ${clean.length} 字，偏短易成水评，建议扩写至 45–95 字并补充实战细节`);
    }
    if (!/[？?]/.test(clean) && !/(踩坑|数据|测试|成本|对比|实战|实测)/.test(clean)) {
      hints.push('建议补充 1 个实战细节或结尾轻提问，更容易吸引主页点击');
    }
    return hints;
  }
  if (goalType !== 'xhs_repurpose') {
    if (/(?:https?:\/\/|t\.me\/)/i.test(clean)) {
      hints.push('主帖含外链会触发 X 算法降权，建议移至评论区首评');
    }
    const tags = clean.match(/#[\w\u4e00-\u9fa5]+/g) || [];
    if (tags.length > 2) {
      hints.push(`包含 ${tags.length} 个 #标签，建议精简至 0–2 个`);
    }
    if (!/[？?]/.test(clean)) {
      hints.push('结尾缺少互动问句，建议加一句开放提问“递话筒”拉高回复率');
    }
  }
  return hints;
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

  // 热点导入
  const [importText, setImportText] = useState('');
  const [sourceNote, setSourceNote] = useState('同事/Grok 搜集');
  const [importing, setImporting] = useState(false);
  const [importTip, setImportTip] = useState<string | null>(null);

  // 目标与生成
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const [quickIdeaText, setQuickIdeaText] = useState('');
  const [goalType, setGoalType] = useState<StudioGoalType>('engagement');
  const [goalDetail, setGoalDetail] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genNotice, setGenNotice] = useState<string | null>(null);
  const [gptPrompt, setGptPrompt] = useState<string | null>(null);

  // 复制提示状态
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedCommentId, setCopiedCommentId] = useState<string | null>(null);
  const [copiedGpt, setCopiedGpt] = useState(false);

  // 草稿在线编辑状态
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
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
    metric: 'mainPosts' | 'valueReplies' | 'xhsRepurposed' | 'unfollowed',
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
      alert('请先在上方选中一条热点，或在输入框粘贴大 V 原帖/想法后再复制专属 Prompt');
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
      alert('请先在左侧选中一条已导入的热点，或直接输入一条临时想法/热点');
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

  const handleCopyDraft = async (draft: any, openX = false) => {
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

    if (openX) {
      window.open(
        `https://x.com/intent/tweet?text=${encodeURIComponent(draft.mainText)}`,
        '_blank',
        'noopener,noreferrer'
      );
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
    setEditMainText(draft.mainText || '');
    setEditFirstComment(draft.firstComment || '');
  };

  const handleSaveEdit = async (draftId: string) => {
    if (!editMainText.trim()) {
      alert('推文正文不能为空');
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

  const visibleDrafts = drafts.filter(d =>
    draftView === 'published' ? d.status === 'published' : d.status !== 'published'
  );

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
            <div className="text-[11px] text-slate-400">待发文案池</div>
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
                    : '今日主帖已达建议上限'}
                </span>
              </div>
              <p className="text-[11px] opacity-90 leading-relaxed">{summary.cadence.advice}</p>
            </div>
          </div>

          {summary.cadence.status !== 'ready' && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setGoalType('reply_value')}
                className="rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 transition-colors"
              >
                切至大 V 价值热评 →
              </button>
              <button
                type="button"
                onClick={() => setGoalType('xhs_repurpose')}
                className="rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-[11px] text-slate-200 hover:text-white transition-colors"
              >
                转小红书科普
              </button>
            </div>
          )}
        </div>
      )}

      {/* Daily Growth Action Playbook (4 KPI Check-in Cards) */}
      {dailyGrowth && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="frost-card rounded-2xl p-3 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">今日高质量 X 主帖</span>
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
            <div className="text-[10px] text-slate-500">每天 1–2 条实战/锐评，严禁刷屏</div>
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
                  title="完成 1 条高价值大 V 热评"
                >
                  +1
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full"
                style={{
                  width: `${Math.min(100, (dailyGrowth.valueReplies.done / dailyGrowth.valueReplies.target) * 100)}%`
                }}
              />
            </div>
            <div className="text-[10px] text-slate-500">蓝标最强公域杠杆，每条 45–95 字</div>
          </div>

          <div className="frost-card rounded-2xl p-3 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">小红书科普分流</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-blue-300">
                  {dailyGrowth.xhsRepurposed.done} / {dailyGrowth.xhsRepurposed.target}
                </span>
                <button
                  type="button"
                  onClick={() => handleCheckin('xhsRepurposed', 1)}
                  className="rounded bg-blue-500/15 border border-blue-500/30 px-1.5 py-0.5 text-[10px] text-blue-300 hover:bg-blue-500/25"
                >
                  +1
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full"
                style={{
                  width: `${Math.min(100, (dailyGrowth.xhsRepurposed.done / dailyGrowth.xhsRepurposed.target) * 100)}%`
                }}
              />
            </div>
            <div className="text-[10px] text-slate-500">把硬核科普图沉淀到小红书收藏流</div>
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
              {dailyGrowth.unfollowed.warning || '每日温和清理 30 个无效互关（上限 45）'}
            </div>
          </div>
        </div>
      )}

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (5 cols): Import Hotspots + Pick Goal + Generate */}
        <div className="lg:col-span-5 space-y-4">
          {/* 1. 人工/他人热点一键导入 */}
          <div className="frost-card rounded-2xl p-4 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-orange-400" />
                <span>① 一键导入热点（他人搜集 / Grok 总结）</span>
              </h3>
            </div>

            <textarea
              rows={4}
              value={importText}
              onChange={e => setImportText(e.target.value)}
              placeholder="直接粘贴同事或 Grok 搜集好的热点文字；一次导入多条可用 --- 分隔..."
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
                <span>{importing ? '导入中...' : '入库热点'}</span>
              </button>
            </div>

            {importTip && (
              <div className="rounded-lg bg-cyan-500/10 border border-cyan-500/20 px-3 py-1.5 text-[11px] text-cyan-300">
                {importTip}
              </div>
            )}

            {/* Imported hotspot list */}
            {hotspots.length > 0 && (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 pt-1 border-t border-slate-800/70">
                <div className="text-[11px] text-slate-400">
                  点击选中一条热点用于创作（共 {hotspots.length} 条）：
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

          {/* 2. 选定运营目标并生成 */}
          <div className="frost-card rounded-2xl p-4 border border-slate-800 space-y-3.5">
            <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
              <Target className="h-4 w-4 text-cyan-400" />
              <span>② 选择本次目标并生成风格文案</span>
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
                      active
                        ? 'border-cyan-500/60 bg-cyan-500/15 text-white'
                        : 'border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Icon className={`h-3.5 w-3.5 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
                      <span>{g.label}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{g.desc}</div>
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={goalDetail}
              onChange={e => setGoalDetail(e.target.value)}
              placeholder={
                goalType === 'reply_value'
                  ? '补充你的实战经历/数据点（可选，系统将融入 45-95 字高价值评论）'
                  : goalType === 'xhs_repurpose'
                  ? '补充小红书目标人群或想突出的省钱/避坑点（可选）'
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
                goalType === 'reply_value'
                  ? '直接粘贴大 V 刚发 30 分钟内的热帖原文，一键生成 3 条 45-95 字高价值评论...'
                  : goalType === 'xhs_repurpose'
                  ? '直接粘贴你想转去小红书的 X 科普原帖或知识点...'
                  : '或者不选上方热点，直接在这里输入一句临时想法...'
              }
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />

            <button
              onClick={handleGenerate}
              disabled={generating}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 py-2.5 text-xs font-bold text-white shadow-lg shadow-cyan-600/20 hover:from-cyan-500 hover:to-blue-500 transition-all disabled:opacity-50"
            >
              <Sparkles className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
              <span>{generating ? '正在结合历史风格与防重规则创作...' : '生成 3 版待发文案'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyPromptDirectly}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/70 py-2 text-[11px] text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300 transition-colors"
            >
              {copiedGpt ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>
                {copiedGpt
                  ? '已复制专属 Prompt！直接粘贴到 ChatGPT / Grok 即可出稿'
                  : '免 Key 一键复制专属 Prompt（去 GPT / Grok 出稿）'}
              </span>
            </button>
          </div>

          {/* 3. 大 V 抢评雷达名单（每天 10 条高价值热评直达入口） */}
          <div className="frost-card rounded-2xl p-4 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Users className="h-4 w-4 text-emerald-400" />
                <span>③ 大 V 抢评雷达名单（蓝标借势曝光）</span>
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

        {/* RIGHT COLUMN (7 cols): Ready Drafts + One-Click Copy + Mark Published Log */}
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

            <span className="text-[11px] text-slate-400">
              点击“标记已发”后自动存入本地知识库，下次创作自动防重
            </span>
          </div>

          {genNotice && draftView === 'ready' && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2">
              <Info className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{genNotice}</span>
            </div>
          )}

          {visibleDrafts.length === 0 ? (
            <div className="frost-card rounded-2xl p-10 border border-dashed border-slate-800 text-center space-y-2">
              <Sparkles className="h-8 w-8 text-slate-600 mx-auto" />
              <div className="text-sm font-semibold text-slate-300">
                {draftView === 'published' ? '还没有已发布记录' : '当前没有待发文案'}
              </div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {draftView === 'published'
                  ? '在待发文案中一键复制并发送到 X 后，点旁边“标记已发”，这里就会自动沉淀你的发帖账本。'
                  : '在左侧粘贴一条热点（或输入想法），选定“引导互动 / 增加曝光 / 做 APP 蓄水”目标，点一下立即出稿。'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleDrafts.map(draft => {
                const isPublished = draft.status === 'published';
                const isBlocked = draft.complianceStatus === 'BLOCKED';
                const goalLabel = GOAL_CARDS.find(g => g.id === draft.goalType)?.label || '目标';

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
                        <span className="rounded-md bg-cyan-500/10 border border-cyan-500/25 px-2 py-0.5 text-[11px] font-medium text-cyan-300">
                          {goalLabel}
                        </span>
                        <span className="text-[11px] text-slate-300 font-medium">{draft.angle}</span>
                        {draft.status === 'copied' && (
                          <span className="rounded-md bg-blue-500/10 px-1.5 py-0.5 text-[10px] text-blue-300">
                            已复制
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-[10px]">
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
                        <textarea
                          rows={6}
                          value={editMainText}
                          onChange={e => setEditMainText(e.target.value)}
                          className="w-full rounded-xl border border-cyan-500/50 bg-slate-950 p-3 text-xs text-slate-100 focus:outline-none leading-relaxed"
                          placeholder="编辑主帖正文..."
                        />
                        <input
                          type="text"
                          value={editFirstComment}
                          onChange={e => setEditFirstComment(e.target.value)}
                          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500/50 focus:outline-none"
                          placeholder="编辑自带首评引导语（可选）..."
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
                        <div className="rounded-xl bg-slate-950 border border-slate-900 p-3.5 text-xs text-slate-100 whitespace-pre-wrap leading-relaxed">
                          {draft.mainText}
                        </div>

                        {/* First comment suggestion */}
                        {draft.firstComment && (
                          <div className="rounded-xl bg-slate-900/60 border border-slate-800/70 p-2.5 flex items-start justify-between gap-2 text-[11px]">
                            <div className="text-slate-300">
                              <span className="text-cyan-400 font-semibold">建议自带首评：</span>
                              {draft.firstComment}
                            </div>
                            <button
                              onClick={() => handleCopyComment(draft)}
                              className="shrink-0 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:text-cyan-300"
                            >
                              {copiedCommentId === draft.id ? '已复制' : '复制首评'}
                            </button>
                          </div>
                        )}
                      </>
                    )}

                    {/* X Reach Health Hints (实时曝光体检建议) */}
                    {(() => {
                      const reachHints = evaluateReachHints(draft.mainText, draft.goalType);
                      if (reachHints.length === 0 || isPublished) return null;
                      return (
                        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-2.5 text-[11px] text-cyan-200/90 space-y-1">
                          <div className="font-semibold text-cyan-300">X 曝光体检建议：</div>
                          {reachHints.map((hint, idx) => (
                            <div key={idx}>• {hint}</div>
                          ))}
                        </div>
                      );
                    })()}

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

                    {/* Action bar: One-click Copy + Edit + Open X + Mark Published */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
                      <div className="text-[10px] text-slate-500">
                        来源热点：{draft.hotspotTitle.slice(0, 26)}
                        {draft.publishedAt
                          ? ` · 已发布于 ${new Date(draft.publishedAt).toLocaleString()}`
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
                            <span>复制并打开 X</span>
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
