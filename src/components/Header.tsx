import React from 'react';
import { Camera, Home, Mic, Sprout, Truck } from 'lucide-react';
import type { MainView } from '../types/mandi';
import type { AppStrings } from '../i18n/translations';

export const KISANSETU_LOGO_SRC =
  '/assets/aistudio/KisanSetu__Connecting_Farmers__Empowering_India_f037f13b.png';

interface HeaderProps {
  s: AppStrings;
  activeView: MainView;
  onSelectView: (view: MainView) => void;
  onOpenVoiceAgent: () => void;
}

export const KisanSetuLogoMark: React.FC<{ className?: string }> = ({
  className = 'w-10 h-10',
}) => (
  <img
    src={KISANSETU_LOGO_SRC}
    alt="KisanSetu logo"
    className={`${className} rounded-full object-cover ring-2 ring-[#166534]/20 bg-white`}
  />
);

export const Header: React.FC<HeaderProps> = ({
  s,
  activeView,
  onSelectView,
  onOpenVoiceAgent,
}) => {
  const isMarketSection =
    activeView === 'markets' || activeView === 'compare' || activeView === 'trends';

  const desktopLinks: Array<{ id: MainView; label: string; active: boolean }> = [
    { id: 'home', label: s.nav.home, active: activeView === 'home' },
    { id: 'markets', label: s.nav.markets, active: isMarketSection },
    { id: 'crop_doctor', label: s.nav.cropDoctor, active: activeView === 'crop_doctor' },
    { id: 'transport', label: s.nav.transport, active: activeView === 'transport' },
    { id: 'profit', label: s.nav.profit, active: activeView === 'profit' },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#DCE4D9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Official KisanSetu Circular Logo + Single-Line Wordmark */}
          <button
            type="button"
            onClick={() => onSelectView('home')}
            className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] rounded-xl py-1 group"
          >
            <KisanSetuLogoMark className="w-10 h-10 shrink-0 transition-transform duration-200 group-hover:scale-[1.04]" />
            <span className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-[#0B2017] leading-none">
              {s.brandName}
            </span>
          </button>

          {/* Zone 2: 5 Concise Navigation Links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600"
          >
            {desktopLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => onSelectView(link.id)}
                className={`py-2 whitespace-nowrap shrink-0 border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] ${
                  link.active
                    ? 'border-[#166534] text-[#0B2017] font-semibold'
                    : 'border-transparent text-stone-600 hover:text-stone-950 hover:border-[#C5D3C0]'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Voice CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenVoiceAgent}
              className="min-h-[40px] inline-flex items-center gap-2 pl-2.5 pr-4 py-1.5 text-xs sm:text-sm font-semibold text-white bg-[#166534] hover:bg-[#0B2017] rounded-full transition-organic whitespace-nowrap shrink-0 shadow-xs hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#166534]"
            >
              <span className="w-6 h-6 rounded-full bg-[#F5B731] text-[#0B2017] flex items-center justify-center shrink-0">
                <Mic className="w-3.5 h-3.5" />
              </span>
              <span>{s.nav.voiceCta}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation (compact <= 60px, >= 44px touch targets) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/96 backdrop-blur-md border-t border-[#DCE4D9]"
      >
        <div className="grid grid-cols-5 h-[60px]">
          <button
            type="button"
            onClick={() => onSelectView('home')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 ${
              activeView === 'home' ? 'text-[#166534] font-semibold' : 'text-stone-600'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] leading-none truncate max-w-full">{s.nav.home}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectView('markets')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 ${
              isMarketSection ? 'text-[#166534] font-semibold' : 'text-stone-600'
            }`}
          >
            <Sprout className="w-5 h-5" />
            <span className="text-[10px] leading-none truncate max-w-full">{s.nav.markets}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectView('crop_doctor')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 ${
              activeView === 'crop_doctor' ? 'text-[#166534] font-semibold' : 'text-stone-600'
            }`}
          >
            <Camera className="w-5 h-5" />
            <span className="text-[10px] leading-none truncate max-w-full">{s.nav.cropDoctor}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectView('transport')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 ${
              activeView === 'transport' ? 'text-[#166534] font-semibold' : 'text-stone-600'
            }`}
          >
            <Truck className="w-5 h-5" />
            <span className="text-[10px] leading-none truncate max-w-full">{s.nav.transport}</span>
          </button>
          <button
            type="button"
            onClick={onOpenVoiceAgent}
            className="min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 text-[#166534] font-semibold"
          >
            <Mic className="w-5 h-5" />
            <span className="text-[10px] leading-none truncate max-w-full">{s.nav.voiceCta}</span>
          </button>
        </div>
      </nav>
    </>
  );
};
