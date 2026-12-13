import React from 'react';
import {
  Bell,
  Globe,
  RefreshCw,
  Sprout,
  UserCircle2,
} from 'lucide-react';
import type { DataSourceType, Language, MainView, UserProfile } from '../types/mandi';
import type { AppStrings } from '../i18n/translations';

interface WorkspaceToolbarProps {
  s: AppStrings;
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  dataSource: DataSourceType;
  totalReported?: number;
  latestReportedDate?: string;
  isLoading: boolean;
  onRefresh: () => void;
  activeView: MainView;
  onSelectView: (view: MainView) => void;
  profile: UserProfile | null;
  unreadCount: number;
}

const LANGUAGE_OPTIONS: Array<{ id: Language; label: string }> = [
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'te', label: 'తెలుగు' },
];

export const WorkspaceToolbar: React.FC<WorkspaceToolbarProps> = ({
  s,
  language,
  onChangeLanguage,
  dataSource,
  totalReported,
  latestReportedDate,
  isLoading,
  onRefresh,
  activeView,
  onSelectView,
  profile,
  unreadCount,
}) => {
  const hasBoard = dataSource === 'live';

  return (
    <section
      aria-label="Workspace Toolbar"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 space-y-2.5"
    >
      {/* Secondary Workspace Navigation + Language Switcher */}
      <div className="bg-white border border-[#DCE4D9] rounded-2xl p-2.5 sm:px-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectView('compare')}
            className={`min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'compare'
                ? 'bg-[#166534]/12 text-[#0B2017] font-semibold'
                : 'text-stone-600 hover:bg-[#E9EFE6] hover:text-stone-950'
            }`}
          >
            {s.nav.compare}
          </button>
          <button
            type="button"
            onClick={() => onSelectView('trends')}
            className={`min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'trends'
                ? 'bg-[#166534]/12 text-[#0B2017] font-semibold'
                : 'text-stone-600 hover:bg-[#E9EFE6] hover:text-stone-950'
            }`}
          >
            {s.nav.trends}
          </button>
          <button
            type="button"
            onClick={() => onSelectView('buyers')}
            className={`min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'buyers'
                ? 'bg-[#166534]/12 text-[#0B2017] font-semibold'
                : 'text-stone-600 hover:bg-[#E9EFE6] hover:text-stone-950'
            }`}
          >
            {s.nav.buyers}
          </button>
          <button
            type="button"
            onClick={() => onSelectView('activity')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'activity'
                ? 'bg-[#166534]/12 text-[#0B2017] font-semibold'
                : 'text-stone-600 hover:bg-[#E9EFE6] hover:text-stone-950'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{s.nav.activity}</span>
            {unreadCount > 0 && (
              <span className="font-mono-num text-xs font-bold text-[#166534]">
                ({unreadCount})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onSelectView('profile')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'profile'
                ? 'bg-[#166534]/12 text-[#0B2017] font-semibold'
                : 'text-stone-600 hover:bg-[#E9EFE6] hover:text-stone-950'
            }`}
          >
            <UserCircle2 className="w-3.5 h-3.5" />
            <span>{profile ? profile.displayName.split(' ')[0] : s.nav.profile}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center p-1 bg-[#E9EFE6] rounded-xl"
          >
            <span className="pl-2 pr-1 text-stone-500 hidden sm:inline-flex items-center">
              <Globe className="w-3.5 h-3.5" />
            </span>
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeLanguage(opt.id)}
                  aria-pressed={active}
                  className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#0B2017] shadow-xs font-semibold'
                      : 'text-stone-600 hover:text-stone-950'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Warm Humanised Market Board Strip */}
      <div className="bg-white border border-[#DCE4D9] rounded-2xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="mt-0.5 p-1.5 rounded-xl shrink-0 bg-[#166534]/12 text-[#166534]">
            <Sprout className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-[#0B2017] flex flex-wrap items-center gap-x-2">
              <span>{hasBoard ? s.toolbar.liveBannerTitle : s.toolbar.unavailableBannerTitle}</span>
              {latestReportedDate && (
                <span className="font-mono-num text-[11px] font-medium text-stone-600">
                  · {latestReportedDate}
                  {typeof totalReported === 'number' && totalReported > 0
                    ? ` · ${totalReported.toLocaleString('en-IN')} market rates`
                    : ''}
                </span>
              )}
            </div>
            <p className="text-xs text-stone-600 mt-0.5">
              {hasBoard ? s.toolbar.liveBannerDesc : s.toolbar.unavailableBannerDesc}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 border border-[#C8D4C3] hover:bg-[#E9EFE6] rounded-xl whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{s.toolbar.refresh}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
