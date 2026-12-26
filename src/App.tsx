import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { DEFAULT_BIG_BOARD_IDS, PROSPECTS } from './data/prospects';
import { NBA_DRAFT_LOTTERY } from './data/nbaTeams';
import type {
  DraftTradeRecord,
  MockDraftSelection,
  NBATeamSlot,
  PositionFilter,
  SortOption,
  ViewMode,
} from './types';
import { selectCpuProspect } from './utils/draftTrade';
import { TopNav } from './components/TopNav';
import { ProspectCard } from './components/ProspectCard';
import { ProspectProfile } from './components/ProspectProfile';
import { BigBoardView } from './components/BigBoardView';
import { CombineView } from './components/CombineView';
import { CompareView } from './components/CompareView';
import { MockDraftView } from './components/MockDraftView';
import { RostersView } from './components/RostersView';

const POSITION_FILTERS: PositionFilter[] = [
  'ALL',
  'PG',
  'SG',
  'SF',
  'PF',
  'C',
];

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'name', label: 'Alphabetical (A to Z)' },
  { value: 'rating', label: 'Draft Grade' },
  { value: 'draftRank', label: 'Draft Projection' },
  { value: 'vertical', label: 'Max Vertical' },
  { value: 'laneAgility', label: 'Lane Agility' },
  { value: 'nil', label: 'NIL Valuation' },
  { value: 'height', label: 'Height' },
];

const STORAGE_KEYS = {
  board: 'courtgrid_big_board_v2_cbb',
  compare: 'courtgrid_compare_v2_cbb',
  mock: 'courtgrid_mock_draft_v2_cbb',
  mockSlots: 'courtgrid_mock_slots_v1_cbb',
  mockTrades: 'courtgrid_mock_trades_v1_cbb',
  mockSettings: 'courtgrid_mock_settings_v1_cbb',
};

export type SimSpeed = 'instant' | 'fast' | 'normal';

interface MockSettingsState {
  controlAll: boolean;
  userTeams: string[];
  needsWeight: number;
  simSpeed: SimSpeed;
}

const DEFAULT_MOCK_SETTINGS: MockSettingsState = {
  controlAll: true,
  userTeams: ['WAS'],
  needsWeight: 55,
  simSpeed: 'fast',
};

const PAGE_SIZE = 36;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [view, setView] = useState<ViewMode>('prospects');
  const [selectedProspectId, setSelectedProspectId] = useState<string>('tyran-stokes');
  const [selectedRosterTeamId, setSelectedRosterTeamId] = useState<string | null>(null);
  const [profileReturnView, setProfileReturnView] = useState<ViewMode>('prospects');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [posFilter, setPosFilter] = useState<PositionFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('name');
  const [currentPage, setCurrentPage] = useState(1);
  const [toast, setToast] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const [boardIds, setBoardIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.board, DEFAULT_BIG_BOARD_IDS)
  );
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.compare, ['tyran-stokes', 'jordan-smith-jr'])
  );
  const [mockSelections, setMockSelections] = useState<MockDraftSelection[]>(() =>
    readStorage<MockDraftSelection[]>(STORAGE_KEYS.mock, [])
  );
  const [mockSlots, setMockSlots] = useState<NBATeamSlot[]>(() =>
    readStorage<NBATeamSlot[]>(STORAGE_KEYS.mockSlots, NBA_DRAFT_LOTTERY)
  );
  const [mockTrades, setMockTrades] = useState<DraftTradeRecord[]>(() =>
    readStorage<DraftTradeRecord[]>(STORAGE_KEYS.mockTrades, [])
  );
  const [mockSettings, setMockSettings] = useState<MockSettingsState>(() =>
    readStorage<MockSettingsState>(STORAGE_KEYS.mockSettings, DEFAULT_MOCK_SETTINGS)
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.board, JSON.stringify(boardIds));
    } catch {
      // ignore storage quota errors
    }
  }, [boardIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.compare, JSON.stringify(compareIds));
    } catch {
      // ignore
    }
  }, [compareIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.mock, JSON.stringify(mockSelections));
    } catch {
      // ignore
    }
  }, [mockSelections]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.mockSlots, JSON.stringify(mockSlots));
    } catch {
      // ignore
    }
  }, [mockSlots]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.mockTrades, JSON.stringify(mockTrades));
    } catch {
      // ignore
    }
  }, [mockTrades]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.mockSettings, JSON.stringify(mockSettings));
    } catch {
      // ignore
    }
  }, [mockSettings]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeQuery, searchInput, posFilter, sortBy]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  }, []);

  const handleNavigate = (nextView: ViewMode) => {
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenProfile = (id: string, fromTeamId?: string) => {
    setSelectedProspectId(id);
    if (fromTeamId) {
      setSelectedRosterTeamId(fromTeamId);
      setProfileReturnView('rosters');
    } else {
      setProfileReturnView('prospects');
    }
    setView('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleBoard = (id: string) => {
    const target = PROSPECTS.find((p) => p.id === id);
    if (!target) return;
    setBoardIds((prev) => {
      if (prev.includes(id)) {
        showToast(`Removed ${target.name} from Big Board`);
        return prev.filter((item) => item !== id);
      }
      showToast(`Added ${target.name} to Big Board`);
      return [...prev, id];
    });
  };

  const handleMoveBoardItem = (id: string, direction: 'up' | 'down') => {
    setBoardIds((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
      return copy;
    });
  };

  const handleResetBoard = () => {
    setBoardIds(DEFAULT_BIG_BOARD_IDS);
    showToast('Big Board reset to consensus top 10');
  };

  const handleToggleCompare = (id: string) => {
    const target = PROSPECTS.find((p) => p.id === id);
    if (!target) return;
    setCompareIds((prev) => {
      if (prev.includes(id)) {
        showToast(`Removed ${target.name} from comparison`);
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 3) {
        showToast(`Replaced oldest comparison slot with ${target.name}`);
        return [...prev.slice(1), id];
      }
      showToast(`Added ${target.name} to comparison`);
      return [...prev, id];
    });
  };

  const handleSetCompareSlot = (slotIndex: number, prospectId: string) => {
    setCompareIds((prev) => {
      const filtered = prev.filter((id) => id !== prospectId);
      const next = [...filtered];
      while (next.length <= slotIndex) {
        next.push('');
      }
      next[slotIndex] = prospectId;
      return next.filter(Boolean).slice(0, 3);
    });
  };

  const handleMakePick = useCallback((prospectId: string) => {
    setMockSelections((prev) => {
      if (prev.length >= mockSlots.length) return prev;
      const nextPick = prev.length + 1;
      return [...prev, { pick: nextPick, prospectId }];
    });
  }, [mockSlots.length]);

  const handleAutoDraft = () => {
    setMockSelections((prev) => {
      const drafted = new Set(prev.map((s) => s.prospectId));
      const updated = [...prev];
      const pool = [...PROSPECTS].sort((a, b) => a.draftRank - b.draftRank);

      while (updated.length < mockSlots.length) {
        const slot = mockSlots[updated.length];
        const available = pool.filter((p) => !drafted.has(p.id));
        if (available.length === 0) break;

        const chosen =
          selectCpuProspect(slot, available, mockSettings.needsWeight) ??
          available[0];
        drafted.add(chosen.id);
        updated.push({ pick: slot.pick, prospectId: chosen.id });
      }
      return updated;
    });
    showToast('Simulated remaining lottery picks');
  };

  const handleSimToUserPick = () => {
    if (mockSettings.controlAll) {
      handleAutoDraft();
      return;
    }
    setMockSelections((prev) => {
      const drafted = new Set(prev.map((s) => s.prospectId));
      const updated = [...prev];
      const pool = [...PROSPECTS].sort((a, b) => a.draftRank - b.draftRank);

      while (updated.length < mockSlots.length) {
        const slot = mockSlots[updated.length];
        if (mockSettings.userTeams.includes(slot.abbr)) {
          break;
        }
        const available = pool.filter((p) => !drafted.has(p.id));
        if (available.length === 0) break;
        const chosen =
          selectCpuProspect(slot, available, mockSettings.needsWeight) ??
          available[0];
        drafted.add(chosen.id);
        updated.push({ pick: slot.pick, prospectId: chosen.id });
      }
      return updated;
    });
  };

  const handleExecuteTrade = useCallback(
    (params: {
      userTeamAbbr: string;
      partnerTeamAbbr: string;
      userPicksToSend: number[];
      partnerPicksToSend: number[];
      userGaveLabels: string[];
      partnerGaveLabels: string[];
    }) => {
      const {
        userTeamAbbr,
        partnerTeamAbbr,
        userPicksToSend,
        partnerPicksToSend,
        userGaveLabels,
        partnerGaveLabels,
      } = params;

      const userTemplate = NBA_DRAFT_LOTTERY.find((t) => t.abbr === userTeamAbbr);
      const partnerTemplate = NBA_DRAFT_LOTTERY.find((t) => t.abbr === partnerTeamAbbr);
      if (!userTemplate || !partnerTemplate) return;

      setMockSlots((prev) =>
        prev.map((slot) => {
          if (userPicksToSend.includes(slot.pick)) {
            const origAbbr = slot.originalAbbr ?? slot.abbr;
            return {
              ...partnerTemplate,
              pick: slot.pick,
              originalPick: slot.originalPick ?? slot.pick,
              originalAbbr: origAbbr !== partnerTemplate.abbr ? origAbbr : undefined,
            };
          }
          if (partnerPicksToSend.includes(slot.pick)) {
            const origAbbr = slot.originalAbbr ?? slot.abbr;
            return {
              ...userTemplate,
              pick: slot.pick,
              originalPick: slot.originalPick ?? slot.pick,
              originalAbbr: origAbbr !== userTemplate.abbr ? origAbbr : undefined,
            };
          }
          return slot;
        })
      );

      setMockTrades((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fromTeamAbbr: userTeamAbbr,
          toTeamAbbr: partnerTeamAbbr,
          fromTeamGave: userGaveLabels,
          toTeamGave: partnerGaveLabels,
        },
      ]);

      showToast(`Trade completed: ${userTeamAbbr} and ${partnerTeamAbbr}`);
    },
    [showToast]
  );

  const handleUndoPick = () => {
    setMockSelections((prev) => {
      if (prev.length === 0) return prev;
      return prev.slice(0, -1);
    });
    showToast('Undid last lottery pick');
  };

  const handleResetDraft = () => {
    setMockSelections([]);
    setMockSlots(NBA_DRAFT_LOTTERY);
    setMockTrades([]);
    showToast('Mock Draft reset');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveQuery(searchInput.trim());
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const filteredProspects = useMemo(() => {
    const q = (activeQuery || searchInput).trim().toLowerCase();
    return PROSPECTS.filter((p) => {
      if (posFilter !== 'ALL' && p.position !== posFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.school.toLowerCase().includes(q) ||
        p.schoolAbbr.toLowerCase().includes(q) ||
        p.hometown.toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        p.classYear.toLowerCase().includes(q) ||
        p.nbaRole.toLowerCase().includes(q) ||
        p.nbaComp.toLowerCase().includes(q) ||
        p.conference.toLowerCase().includes(q)
      );
    }).sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'draftRank':
          return a.draftRank - b.draftRank;
        case 'vertical':
          return b.metrics.maxVerticalInches - a.metrics.maxVerticalInches;
        case 'laneAgility':
          return a.metrics.laneAgilitySeconds - b.metrics.laneAgilitySeconds;
        case 'nil':
          return b.nilValuationMillions - a.nilValuationMillions;
        case 'height':
          return b.metrics.heightInches - a.metrics.heightInches;
        case 'rating':
        default:
          return b.compositeRating - a.compositeRating;
      }
    });
  }, [activeQuery, searchInput, posFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProspects.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageEnd = Math.min(pageStart + PAGE_SIZE, filteredProspects.length);
  const paginatedProspects = useMemo(
    () => filteredProspects.slice(pageStart, pageEnd),
    [filteredProspects, pageStart, pageEnd]
  );

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(clamped);
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const selectedProspect =
    PROSPECTS.find((p) => p.id === selectedProspectId) ?? PROSPECTS[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6f9] text-slate-900">
      <TopNav activeView={view} onNavigate={handleNavigate} />

      <main className="flex-1">
        {view === 'prospects' && (
          <>
            {/* Hero Search Banner */}
            <section className="bg-[#141f2e] text-white border-b border-slate-800">
              <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16 text-center">
                <h1 className="font-display text-5xl sm:text-6xl font-extrabold tracking-tight leading-[1.02] text-balance">
                  View NBA <span className="text-blue-400">Prospects</span>
                </h1>
                <p className="mt-3 text-sm sm:text-base text-slate-300 max-w-xl mx-auto">
                  Your number 1 CBB roster and player evaluation tool.
                </p>

                <form
                  onSubmit={handleSearchSubmit}
                  className="mt-7 max-w-2xl mx-auto bg-white/5 border border-white/15 rounded-xl p-2 flex items-center gap-2 focus-within:border-blue-400 transition-colors"
                >
                  <Search className="w-5 h-5 text-slate-400 ml-2.5 shrink-0" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      if (e.target.value === '') {
                        setActiveQuery('');
                      }
                    }}
                    placeholder="Search any player"
                    aria-label="Search prospects"
                    className="flex-1 min-w-0 bg-transparent text-white placeholder:text-slate-400 text-sm sm:text-base py-2.5 px-1 focus:outline-none"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setActiveQuery('');
                      }}
                      aria-label="Clear search"
                      className="p-2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-xs sm:text-sm font-bold tracking-wide text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    SEARCH
                  </button>
                </form>

                {/* Inline summary metadata */}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs sm:text-sm text-slate-400">
                  <span>
                    <strong className="text-white font-mono-data">
                      {PROSPECTS.length.toLocaleString()}
                    </strong>{' '}
                    ranked 2026/27 CBB prospects
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span>
                    <strong className="text-white font-mono-data">{boardIds.length}</strong> saved on your Big Board
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => handleNavigate('mockdraft')}
                    className="text-blue-400 hover:text-blue-300 font-semibold underline underline-offset-4 cursor-pointer"
                  >
                    Launch Mock Draft
                  </button>
                </div>
              </div>
            </section>

            {/* Directory Content */}
            <div ref={resultsRef} className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
              {/* Full Directory & Filter Bar */}
              <section>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 mb-6">
                  <div className="flex items-center gap-1 p-1 bg-slate-200/75 rounded-lg overflow-x-auto max-w-full">
                    {POSITION_FILTERS.map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setPosFilter(pos)}
                        className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          posFilter === pos
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {pos === 'ALL' ? 'All Positions' : pos}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4">
                    <span className="text-xs font-mono-data text-slate-500 whitespace-nowrap">
                      {filteredProspects.length === 0
                        ? '0 players'
                        : `Showing ${pageStart + 1} to ${pageEnd} of ${filteredProspects.length.toLocaleString()} players`}
                    </span>

                    <label className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="whitespace-nowrap">Sort by</span>
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortOption)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {SORT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                {filteredProspects.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
                    <h3 className="text-lg font-bold text-slate-900">No prospects found</h3>
                    <p className="text-sm text-slate-500 mt-1">
                      Try searching another name, school, conference, or clearing your position filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setActiveQuery('');
                        setPosFilter('ALL');
                      }}
                      className="mt-4 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {paginatedProspects.map((prospect) => (
                        <ProspectCard
                          key={prospect.id}
                          prospect={prospect}
                          isOnBoard={boardIds.includes(prospect.id)}
                          isComparing={compareIds.includes(prospect.id)}
                          onOpenProfile={handleOpenProfile}
                          onToggleBoard={handleToggleBoard}
                          onToggleCompare={handleToggleCompare}
                        />
                      ))}
                    </div>

                    {totalPages > 1 && (
                      <div className="mt-8 pt-5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <span className="text-xs font-mono-data text-slate-500">
                          Page {safePage} of {totalPages}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handlePageChange(safePage - 1)}
                            disabled={safePage === 1}
                            className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-md transition-colors cursor-pointer disabled:cursor-default"
                          >
                            <ChevronLeft className="w-4 h-4" />
                            Previous
                          </button>

                          <button
                            type="button"
                            onClick={() => handlePageChange(1)}
                            disabled={safePage === 1}
                            className={`px-3 py-2 text-xs font-mono-data font-semibold rounded-md border transition-colors cursor-pointer ${
                              safePage === 1
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            1
                          </button>

                          {safePage > 2 && safePage < totalPages && (
                            <span className="px-3 py-2 text-xs font-mono-data font-semibold rounded-md bg-slate-900 text-white border border-slate-900">
                              {safePage}
                            </span>
                          )}

                          {totalPages > 2 && (
                            <span className="text-xs text-slate-400 px-1">…</span>
                          )}

                          <button
                            type="button"
                            onClick={() => handlePageChange(totalPages)}
                            disabled={safePage === totalPages}
                            className={`px-3 py-2 text-xs font-mono-data font-semibold rounded-md border transition-colors cursor-pointer ${
                              safePage === totalPages
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {totalPages}
                          </button>

                          <button
                            type="button"
                            onClick={() => handlePageChange(safePage + 1)}
                            disabled={safePage === totalPages}
                            className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-md transition-colors cursor-pointer disabled:cursor-default"
                          >
                            Next
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>
            </div>
          </>
        )}

        {view === 'rosters' && (
          <RostersView
            prospects={PROSPECTS}
            selectedTeamId={selectedRosterTeamId}
            onSelectTeam={setSelectedRosterTeamId}
            onOpenProfile={handleOpenProfile}
          />
        )}

        {view === 'profile' && (
          <ProspectProfile
            prospect={selectedProspect}
            allProspects={PROSPECTS}
            isOnBoard={boardIds.includes(selectedProspect.id)}
            isComparing={compareIds.includes(selectedProspect.id)}
            onBack={() => handleNavigate(profileReturnView)}
            backLabel={profileReturnView === 'rosters' ? 'Back to Roster' : 'Prospects'}
            onToggleBoard={handleToggleBoard}
            onToggleCompare={handleToggleCompare}
            onOpenMockDraft={() => handleNavigate('mockdraft')}
          />
        )}

        {view === 'bigboard' && (
          <BigBoardView
            prospects={PROSPECTS}
            boardIds={boardIds}
            onOpenProfile={handleOpenProfile}
            onMoveBoardItem={handleMoveBoardItem}
            onRemoveBoardItem={handleToggleBoard}
            onResetBoard={handleResetBoard}
            onBrowseProspects={() => handleNavigate('prospects')}
          />
        )}

        {view === 'combine' && (
          <CombineView prospects={PROSPECTS} onOpenProfile={handleOpenProfile} />
        )}

        {view === 'compare' && (
          <CompareView
            prospects={PROSPECTS}
            compareIds={compareIds}
            onSetCompareSlot={handleSetCompareSlot}
            onRemoveCompare={handleToggleCompare}
            onOpenProfile={handleOpenProfile}
          />
        )}

        {view === 'mockdraft' && (
          <MockDraftView
            prospects={PROSPECTS}
            slots={mockSlots}
            selections={mockSelections}
            trades={mockTrades}
            settings={mockSettings}
            onUpdateSettings={setMockSettings}
            onMakePick={handleMakePick}
            onAutoDraft={handleAutoDraft}
            onSimToUserPick={handleSimToUserPick}
            onExecuteTrade={handleExecuteTrade}
            onUndoPick={handleUndoPick}
            onResetDraft={handleResetDraft}
            onOpenProfile={handleOpenProfile}
          />
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-display text-lg font-extrabold text-slate-900">
              prospect<span className="text-blue-600">guru</span>
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>2026/27 CBB &amp; 2027 NBA Draft Index</span>
          </div>

          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavigate('prospects')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Prospects
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('rosters')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Rosters
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('bigboard')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Big Board
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('combine')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Combine
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('mockdraft')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Mock Draft
            </button>
          </div>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
