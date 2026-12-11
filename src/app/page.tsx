'use client';

import React, { useState, useEffect } from 'react';
import { Lock } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { SnowParticles } from '@/components/SnowParticles';
import { PublishPackTab } from '@/components/tabs/PublishPackTab';
import { StudioDeskTab } from '@/components/tabs/StudioDeskTab';
import { KnowledgeTab } from '@/components/tabs/KnowledgeTab';
import { OriginalityTab } from '@/components/tabs/OriginalityTab';
import { SearchRadarTab } from '@/components/tabs/SearchRadarTab';
import { FactoryTab } from '@/components/tabs/FactoryTab';
import { ComplianceTab } from '@/components/tabs/ComplianceTab';
import {
  getStoredPasscode,
  setStoredPasscode,
  installStudioFetchInterceptor,
  PASSCODE_REQUIRED_EVENT
} from '@/lib/client/studio-auth';

const HANDLE_STORAGE_KEY = 'x_creator_studio_active_handle';

export default function Home() {
  const [activeTab, setActiveTab] = useState('pack');
  const [creatorHandle, setCreatorHandle] = useState('@kiYuanly');
  const [totalPosts, setTotalPosts] = useState(0);
  const [factoryTopic, setFactoryTopic] = useState('');
  const [showPasscodeModal, setShowPasscodeModal] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [hasPasscode, setHasPasscode] = useState(false);
  const [authVersion, setAuthVersion] = useState(0);

  useEffect(() => {
    installStudioFetchInterceptor();
    setHasPasscode(Boolean(getStoredPasscode()));

    const onPasscodeRequired = () => {
      setPasscodeInput(getStoredPasscode());
      setShowPasscodeModal(true);
    };
    window.addEventListener(PASSCODE_REQUIRED_EVENT, onPasscodeRequired);

    try {
      const saved = window.localStorage.getItem(HANDLE_STORAGE_KEY);
      if (saved && saved.trim()) {
        setCreatorHandle(saved.startsWith('@') ? saved.trim() : `@${saved.trim()}`);
      }
    } catch {}

    return () => {
      window.removeEventListener(PASSCODE_REQUIRED_EVENT, onPasscodeRequired);
    };
  }, []);

  const handleChangeCreatorHandle = (nextHandle: string) => {
    const normalized = nextHandle.startsWith('@') ? nextHandle : `@${nextHandle}`;
    setCreatorHandle(normalized);
    try {
      window.localStorage.setItem(HANDLE_STORAGE_KEY, normalized);
    } catch {}
  };

  const refreshStats = async (handle = creatorHandle) => {
    try {
      const res = await fetch(`/api/knowledge/posts?handle=${encodeURIComponent(handle)}`);
      const data = await res.json();
      setTotalPosts(data.total || 0);
    } catch {}
  };

  useEffect(() => {
    refreshStats(creatorHandle);
  }, [creatorHandle, authVersion]);

  const handleSavePasscode = (e: React.FormEvent) => {
    e.preventDefault();
    setStoredPasscode(passcodeInput);
    setHasPasscode(Boolean(passcodeInput.trim()));
    setShowPasscodeModal(false);
    setAuthVersion(v => v + 1);
  };

  const handleUseTopicInFactory = (topicTitle: string) => {
    setFactoryTopic(topicTitle);
    setActiveTab('factory');
  };

  return (
    <div className="relative min-h-screen bg-[#0b0f19] text-slate-100 flex flex-col">
      {/* Winter Frost Particles */}
      <SnowParticles />

      {/* Top Navigation */}
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        creatorHandle={creatorHandle}
        onChangeHandle={handleChangeCreatorHandle}
        totalPosts={totalPosts}
        hasPasscode={hasPasscode}
        onOpenPasscodeModal={() => {
          setPasscodeInput(getStoredPasscode());
          setShowPasscodeModal(true);
        }}
      />

      {/* Main Content Workspace */}
      <main key={authVersion} className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'pack' && <PublishPackTab creatorHandle={creatorHandle} />}

        {activeTab === 'desk' && (
          <StudioDeskTab
            creatorHandle={creatorHandle}
            onGoToKnowledge={() => setActiveTab('knowledge')}
            onRefreshStats={() => refreshStats(creatorHandle)}
          />
        )}

        {activeTab === 'knowledge' && (
          <KnowledgeTab
            creatorHandle={creatorHandle}
            onRefreshStats={() => refreshStats(creatorHandle)}
          />
        )}

        {activeTab === 'originality' && (
          <OriginalityTab creatorHandle={creatorHandle} />
        )}

        {activeTab === 'search' && (
          <SearchRadarTab onUseTopicInFactory={handleUseTopicInFactory} />
        )}

        {activeTab === 'factory' && (
          <FactoryTab
            creatorHandle={creatorHandle}
            initialTopic={factoryTopic}
          />
        )}

        {activeTab === 'compliance' && (
          <ComplianceTab creatorHandle={creatorHandle} />
        )}
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-slate-800/60 bg-slate-950/80 backdrop-blur-md py-4 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>X-Creator-Studio · 独立创作者智能运营工作台</span>
          <span>遵循 X 官方自动化政策与合规准则 · 默认人工终审确认 · 私人数据仅本地/私有库保存</span>
        </div>
      </footer>

      {/* Optional Passcode Unlock Modal (for public deployments with STUDIO_ACCESS_PASSCODE) */}
      {showPasscodeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSavePasscode}
            className="frost-card w-full max-w-md rounded-2xl border border-cyan-500/30 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Lock className="h-4 w-4 text-cyan-400" />
                <span>服务端访问口令验证</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowPasscodeModal(false)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              服务端已启用 <code className="text-cyan-300">STUDIO_ACCESS_PASSCODE</code> 保护。口令仅保存在当前浏览器会话（sessionStorage），关闭标签页自动清除。
            </p>
            <input
              type="password"
              value={passcodeInput}
              onChange={e => setPasscodeInput(e.target.value)}
              placeholder="请输入访问口令（留空保存可清除）"
              autoFocus
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasscodeModal(false)}
                className="rounded-xl px-4 py-2 text-xs text-slate-400 hover:text-white"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
              >
                保存并重新加载
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
