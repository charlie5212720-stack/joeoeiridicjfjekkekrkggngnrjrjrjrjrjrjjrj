import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { ViewMode } from '../types';

interface TopNavProps {
  activeView: ViewMode;
  onNavigate: (view: ViewMode) => void;
}

const NAV_ITEMS: { label: string; view: ViewMode }[] = [
  { label: 'Prospects', view: 'prospects' },
  { label: 'Rosters', view: 'rosters' },
  { label: 'Big Board', view: 'bigboard' },
  { label: 'Combine', view: 'combine' },
  { label: 'Compare', view: 'compare' },
];

export function TopNav({ activeView, onNavigate }: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isNavActive = (view: ViewMode) => {
    if (view === 'prospects' && activeView === 'profile') return true;
    return activeView === view;
  };

  const handleSelect = (view: ViewMode) => {
    onNavigate(view);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#141f2e] text-white border-b border-white/10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('prospects')}
          className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-white hover:text-blue-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
        >
          prospect<span className="text-blue-400">guru</span>
        </button>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item.view);
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => handleSelect(item.view)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-400 ${
                  active ? 'text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 -bottom-[17px] h-0.5 bg-blue-400 transition-opacity duration-150 ${
                    active ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action + mobile menu button */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('mockdraft')}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 active:bg-emerald-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
          >
            Mock Draft
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 -mr-2 text-slate-200 hover:text-white rounded-md transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden bg-[#0f1824] border-t border-white/10 px-4 py-2"
        >
          <div className="flex flex-col divide-y divide-white/5">
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(item.view);
              return (
                <button
                  key={item.view}
                  type="button"
                  onClick={() => handleSelect(item.view)}
                  className={`min-h-[44px] py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center ${
                    active ? 'text-blue-400' : 'text-slate-200 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
