import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Pause,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import { NBA_DRAFT_LOTTERY } from '../data/nbaTeams';
import type {
  DraftTradeRecord,
  MockDraftSelection,
  NBATeamSlot,
  PositionFilter,
  Prospect,
} from '../types';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import { evaluateDraftPick, type PickGradeResult } from '../utils/pickGrade';
import {
  evaluateTradeProposal,
  generateIncomingTradeOffers,
  getFutureFirstValue,
  getFutureSecondValue,
  getPickValue,
  selectCpuProspect,
  type IncomingTradeOffer,
} from '../utils/draftTrade';

export type SimSpeed = 'instant' | 'fast' | 'normal';

export interface MockDraftSettings {
  controlAll: boolean;
  userTeams: string[];
  needsWeight: number;
  simSpeed: SimSpeed;
}

interface MockDraftViewProps {
  prospects: Prospect[];
  slots: NBATeamSlot[];
  selections: MockDraftSelection[];
  trades: DraftTradeRecord[];
  settings: MockDraftSettings;
  onUpdateSettings: (next: MockDraftSettings) => void;
  onMakePick: (prospectId: string) => void;
  onAutoDraft: () => void;
  onSimToUserPick: () => void;
  onExecuteTrade: (params: {
    userTeamAbbr: string;
    partnerTeamAbbr: string;
    userPicksToSend: number[];
    partnerPicksToSend: number[];
    userGaveLabels: string[];
    partnerGaveLabels: string[];
  }) => void;
  onUndoPick: () => void;
  onResetDraft: () => void;
  onOpenProfile: (id: string) => void;
}

interface ActiveGradeModal {
  slot: NBATeamSlot;
  prospect: Prospect;
  grade: PickGradeResult;
}

type QueueSortOption = 'rank' | 'fit' | 'score' | 'height';
type LeftTab = 'board' | 'needs' | 'trades';
type MobileSectionTab = 'players' | 'board' | 'needs' | 'trades';

const POS_FILTERS: PositionFilter[] = ['ALL', 'PG', 'SG', 'SF', 'PF', 'C'];
const PICK_CLOCK_SECONDS = 300;

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function NbaTeamBadge({
  slot,
  size = 'sm',
}: {
  slot: NBATeamSlot;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [slot.abbr, slot.logoUrl]);

  if (size === 'xs') {
    if (failed || !slot.logoUrl) {
      return (
        <span className="font-display text-[11px] font-extrabold text-slate-900 leading-none">
          {slot.abbr}
        </span>
      );
    }
    return (
      <img
        src={slot.logoUrl}
        alt={`${slot.team} logo`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-5 h-5 mx-auto object-contain"
      />
    );
  }

  const frameSize =
    size === 'lg'
      ? 'w-12 h-12 sm:w-16 sm:h-16 rounded-xl p-1.5 sm:p-2'
      : size === 'md'
        ? 'w-11 h-11 rounded-xl p-1.5'
        : 'w-9 h-9 rounded-lg p-1.5';

  if (failed || !slot.logoUrl) {
    return (
      <span
        className={`inline-flex items-center justify-center ${frameSize} text-white font-display font-extrabold text-xs shrink-0 shadow-xs`}
        style={{
          background: `linear-gradient(135deg, ${slot.color} 0%, ${slot.secondaryColor} 100%)`,
        }}
      >
        {slot.abbr}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center ${frameSize} bg-white border border-slate-200/80 shrink-0 shadow-xs`}
    >
      <img
        src={slot.logoUrl}
        alt={`${slot.team} logo`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain"
      />
    </span>
  );
}

export function MockDraftView({
  prospects,
  slots,
  selections,
  trades,
  settings,
  onUpdateSettings,
  onMakePick,
  onAutoDraft,
  onSimToUserPick,
  onExecuteTrade,
  onUndoPick,
  onResetDraft,
  onOpenProfile,
}: MockDraftViewProps) {
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState<PositionFilter>('ALL');
  const [queueSort, setQueueSort] = useState<QueueSortOption>('rank');
  const [leftTab, setLeftTab] = useState<LeftTab>('board');
  const [mobileSection, setMobileSection] = useState<MobileSectionTab>('players');
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [expandedProspectId, setExpandedProspectId] = useState<string | null>(null);

  const [gradeModal, setGradeModal] = useState<ActiveGradeModal | null>(null);
  const [screenshotOpen, setScreenshotOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [copiedBoard, setCopiedBoard] = useState(false);

  const [clockSeconds, setClockSeconds] = useState(PICK_CLOCK_SECONDS);
  const [clockPaused, setClockPaused] = useState(false);
  const [cpuSimRunning, setCpuSimRunning] = useState(false);

  // Trade modal state
  const [tradeUserAbbr, setTradeUserAbbr] = useState<string>('');
  const [tradePartnerAbbr, setTradePartnerAbbr] = useState<string>('');
  const [tradeUserPicks, setTradeUserPicks] = useState<number[]>([]);
  const [tradePartnerPicks, setTradePartnerPicks] = useState<number[]>([]);
  const [tradeUserFuture1st, setTradeUserFuture1st] = useState(false);
  const [tradeUserFuture2nd, setTradeUserFuture2nd] = useState(false);
  const [tradePartnerFuture1st, setTradePartnerFuture1st] = useState(false);
  const [tradePartnerFuture2nd, setTradePartnerFuture2nd] = useState(false);
  const [tradeFeedback, setTradeFeedback] = useState<string | null>(null);
  const [recentlyDraftedPicks, setRecentlyDraftedPicks] = useState<Set<number>>(new Set());

  const prevSelectionKeysRef = useRef<Set<string>>(
    new Set(selections.map((s) => `${s.pick}:${s.prospectId}`))
  );
  const boardScrollRef = useRef<HTMLDivElement>(null);

  const draftedIds = useMemo(
    () => new Set(selections.map((s) => s.prospectId)),
    [selections]
  );

  // Detect newly selected prospects and trigger slide-in + highlight sweep
  useEffect(() => {
    const currentKeys = new Set(selections.map((s) => `${s.pick}:${s.prospectId}`));
    const newlyAddedPicks: number[] = [];

    for (const sel of selections) {
      const key = `${sel.pick}:${sel.prospectId}`;
      if (!prevSelectionKeysRef.current.has(key)) {
        newlyAddedPicks.push(sel.pick);
      }
    }

    prevSelectionKeysRef.current = currentKeys;

    if (newlyAddedPicks.length === 0) {
      if (selections.length === 0) {
        setRecentlyDraftedPicks(new Set());
      }
      return;
    }

    setRecentlyDraftedPicks(new Set(newlyAddedPicks));

    // Gently keep the latest pick visible inside the desktop Draft Order scroll container
    const newestPick = newlyAddedPicks[newlyAddedPicks.length - 1];
    const scrollContainer = boardScrollRef.current;
    if (scrollContainer && leftTab === 'board') {
      const rowEl = scrollContainer.querySelector<HTMLElement>(
        `[data-draft-pick="${newestPick}"]`
      );
      if (rowEl) {
        const cRect = scrollContainer.getBoundingClientRect();
        const rRect = rowEl.getBoundingClientRect();
        if (rRect.top < cRect.top || rRect.bottom > cRect.bottom) {
          scrollContainer.scrollTo({
            top: Math.max(0, rowEl.offsetTop - scrollContainer.clientHeight / 2 + rowEl.clientHeight / 2),
            behavior: 'smooth',
          });
        }
      }
    }

    const timer = window.setTimeout(() => {
      setRecentlyDraftedPicks(new Set());
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [selections, leftTab]);

  const currentPickIndex = selections.length;
  const isComplete = currentPickIndex >= slots.length;
  const onTheClock = isComplete ? null : slots[currentPickIndex];

  const isUserTurn = useMemo(() => {
    if (!onTheClock) return false;
    if (settings.controlAll) return true;
    return settings.userTeams.includes(onTheClock.abbr);
  }, [onTheClock, settings]);

  // Reset pick clock whenever pick changes
  useEffect(() => {
    setClockSeconds(PICK_CLOCK_SECONDS);
  }, [currentPickIndex]);

  useEffect(() => {
    if (isComplete || clockPaused) return;
    const id = window.setInterval(() => {
      setClockSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isComplete, clockPaused]);

  // Timed CPU simulation loop when user enables Sim and CPU is on the clock
  useEffect(() => {
    if (!cpuSimRunning) return;
    if (isComplete || !onTheClock || isUserTurn) {
      setCpuSimRunning(false);
      return;
    }

    if (settings.simSpeed === 'instant') {
      onSimToUserPick();
      setCpuSimRunning(false);
      return;
    }

    const delayMs = settings.simSpeed === 'fast' ? 500 : 1200;
    const timer = window.setTimeout(() => {
      const availablePool = prospects.filter((p) => !draftedIds.has(p.id));
      const chosen = selectCpuProspect(onTheClock, availablePool, settings.needsWeight);
      if (chosen) {
        onMakePick(chosen.id);
      } else {
        setCpuSimRunning(false);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    cpuSimRunning,
    isComplete,
    onTheClock,
    isUserTurn,
    settings.simSpeed,
    settings.needsWeight,
    prospects,
    draftedIds,
    onMakePick,
    onSimToUserPick,
  ]);

  // Precompute grades for every pick made so far
  const pickGrades = useMemo(() => {
    const map = new Map<number, PickGradeResult>();
    const alreadyDrafted = new Set<string>();

    for (const sel of selections) {
      const slot = slots.find((s) => s.pick === sel.pick);
      const prospect = prospects.find((p) => p.id === sel.prospectId);
      if (!slot || !prospect) continue;

      let bestAvailScore = 0;
      for (const candidate of prospects) {
        if (!alreadyDrafted.has(candidate.id) && candidate.compositeRating > bestAvailScore) {
          bestAvailScore = candidate.compositeRating;
        }
      }
      map.set(slot.pick, evaluateDraftPick(slot, prospect, bestAvailScore));
      alreadyDrafted.add(prospect.id);
    }
    return map;
  }, [selections, slots, prospects]);

  const draftSummary = useMemo(() => {
    if (pickGrades.size === 0) return null;
    const entries = [...pickGrades.entries()];
    const avgScore = Math.round(
      entries.reduce((sum, [, g]) => sum + g.score, 0) / entries.length
    );

    const scoreToGrade = (s: number) => {
      if (s >= 91) return 'A+';
      if (s >= 86) return 'A';
      if (s >= 81) return 'A-';
      if (s >= 76) return 'B+';
      if (s >= 71) return 'B';
      if (s >= 66) return 'B-';
      if (s >= 60) return 'C+';
      if (s >= 52) return 'C';
      return 'D';
    };

    const userEntries = settings.controlAll
      ? entries
      : entries.filter(([pick]) => {
          const slot = slots.find((s) => s.pick === pick);
          return slot && settings.userTeams.includes(slot.abbr);
        });
    const userAvgScore =
      userEntries.length > 0
        ? Math.round(
            userEntries.reduce((sum, [, g]) => sum + g.score, 0) / userEntries.length
          )
        : avgScore;

    let bestPick: { pick: number; score: number; letter: string } | null = null;
    let bestFit: { pick: number; fitScore: number } | null = null;
    for (const [pick, g] of entries) {
      if (!bestPick || g.score > bestPick.score) {
        bestPick = { pick, score: g.score, letter: g.letter };
      }
      if (!bestFit || g.fitScore > bestFit.fitScore) {
        bestFit = { pick, fitScore: g.fitScore };
      }
    }

    const bestPickSel = selections.find((s) => s.pick === bestPick?.pick);
    const bestPickPlayer = prospects.find((p) => p.id === bestPickSel?.prospectId);
    const bestFitSel = selections.find((s) => s.pick === bestFit?.pick);
    const bestFitPlayer = prospects.find((p) => p.id === bestFitSel?.prospectId);

    return {
      letter: scoreToGrade(avgScore),
      score: avgScore,
      userLetter: scoreToGrade(userAvgScore),
      userScore: userAvgScore,
      hasUserSubset: !settings.controlAll && userEntries.length > 0,
      bestPickPlayer,
      bestPick,
      bestFitPlayer,
      bestFit,
    };
  }, [pickGrades, selections, prospects, settings, slots]);

  const bestAvailableScore = useMemo(() => {
    let best = 0;
    for (const p of prospects) {
      if (!draftedIds.has(p.id) && p.compositeRating > best) {
        best = p.compositeRating;
      }
    }
    return best;
  }, [prospects, draftedIds]);

  const warRoomTargets = useMemo(() => {
    if (!onTheClock) return [];
    const pool = prospects
      .filter((p) => !draftedIds.has(p.id))
      .sort((a, b) => a.draftRank - b.draftRank)
      .slice(0, 12);

    return pool
      .map((prospect) => ({
        prospect,
        preview: evaluateDraftPick(onTheClock, prospect, bestAvailableScore),
      }))
      .sort((a, b) => b.preview.score - a.preview.score)
      .slice(0, 3);
  }, [onTheClock, prospects, draftedIds, bestAvailableScore]);

  const remainingSlots = useMemo(
    () => slots.slice(currentPickIndex),
    [slots, currentPickIndex]
  );

  const incomingOffers = useMemo(() => {
    if (!onTheClock || !isUserTurn || remainingSlots.length < 2) return [];
    return generateIncomingTradeOffers(onTheClock, remainingSlots, selections.length);
  }, [onTheClock, isUserTurn, remainingSlots, selections.length]);

  const available = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = prospects.filter((p) => {
      if (draftedIds.has(p.id)) return false;
      if (posFilter !== 'ALL' && p.position !== posFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.school.toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        p.nbaRole.toLowerCase().includes(q)
      );
    });

    if (queueSort === 'score') {
      return list.sort((a, b) => b.compositeRating - a.compositeRating);
    }
    if (queueSort === 'height') {
      return list.sort((a, b) => b.metrics.heightInches - a.metrics.heightInches);
    }
    if (queueSort === 'fit' && onTheClock) {
      return list.sort((a, b) => {
        const aFit = evaluateDraftPick(onTheClock, a, bestAvailableScore).fitScore;
        const bFit = evaluateDraftPick(onTheClock, b, bestAvailableScore).fitScore;
        return bFit - aFit || a.draftRank - b.draftRank;
      });
    }
    return list.sort((a, b) => a.draftRank - b.draftRank);
  }, [prospects, draftedIds, query, posFilter, queueSort, onTheClock, bestAvailableScore]);

  const displayedAvailable = available.slice(0, 60);

  const handleDraftWithGrade = (prospect: Prospect) => {
    if (!onTheClock || !isUserTurn) return;
    const grade = evaluateDraftPick(onTheClock, prospect, bestAvailableScore);
    const slotSnapshot = onTheClock;
    onMakePick(prospect.id);
    setGradeModal({ slot: slotSnapshot, prospect, grade });
  };

  const unpickedTeams = useMemo(() => {
    const map = new Map<string, NBATeamSlot>();
    for (const s of remainingSlots) {
      if (!map.has(s.abbr)) {
        map.set(s.abbr, s);
      }
    }
    return [...map.values()];
  }, [remainingSlots]);

  const openTradeRoom = (presetOffer?: IncomingTradeOffer) => {
    if (!onTheClock || unpickedTeams.length < 2) return;
    const defaultUser = onTheClock.abbr;
    const defaultPartner =
      presetOffer?.partnerSlot.abbr ??
      unpickedTeams.find((t) => t.abbr !== defaultUser)?.abbr ??
      '';

    setTradeUserAbbr(defaultUser);
    setTradePartnerAbbr(defaultPartner);
    setTradeUserPicks([onTheClock.pick]);
    setTradePartnerPicks(presetOffer ? presetOffer.partnerPicks : []);
    setTradeUserFuture1st(false);
    setTradeUserFuture2nd(false);
    setTradePartnerFuture1st(presetOffer ? presetOffer.includeFutureFirst : false);
    setTradePartnerFuture2nd(presetOffer ? presetOffer.includeFutureSecond : false);
    setTradeFeedback(null);
    setTradeOpen(true);
  };

  const handleAcceptIncomingOffer = (offer: IncomingTradeOffer) => {
    if (!onTheClock) return;
    const userGave = [`Pick #${onTheClock.pick}`];
    const partnerGave = [
      ...offer.partnerPicks.map((p) => `Pick #${p}`),
      ...(offer.includeFutureFirst ? ['2028 1st Round'] : []),
      ...(offer.includeFutureSecond ? ['2028 2nd Round'] : []),
    ];
    onExecuteTrade({
      userTeamAbbr: onTheClock.abbr,
      partnerTeamAbbr: offer.partnerSlot.abbr,
      userPicksToSend: [onTheClock.pick],
      partnerPicksToSend: offer.partnerPicks,
      userGaveLabels: userGave,
      partnerGaveLabels: partnerGave,
    });
  };

  const tradeUserTeamSlot = useMemo(
    () => unpickedTeams.find((t) => t.abbr === tradeUserAbbr) ?? unpickedTeams[0] ?? null,
    [unpickedTeams, tradeUserAbbr]
  );

  const tradePartnerTeamSlot = useMemo(
    () =>
      unpickedTeams.find((t) => t.abbr === tradePartnerAbbr && t.abbr !== tradeUserAbbr) ??
      unpickedTeams.find((t) => t.abbr !== tradeUserAbbr) ??
      null,
    [unpickedTeams, tradePartnerAbbr, tradeUserAbbr]
  );

  const userOwnedRemainingPicks = useMemo(
    () => remainingSlots.filter((s) => s.abbr === tradeUserTeamSlot?.abbr).map((s) => s.pick),
    [remainingSlots, tradeUserTeamSlot]
  );

  const partnerOwnedRemainingPicks = useMemo(
    () =>
      remainingSlots.filter((s) => s.abbr === tradePartnerTeamSlot?.abbr).map((s) => s.pick),
    [remainingSlots, tradePartnerTeamSlot]
  );

  const tradeEval = useMemo(() => {
    if (!tradeUserTeamSlot || !tradePartnerTeamSlot) return null;
    return evaluateTradeProposal({
      userTeamName: tradeUserTeamSlot.team,
      partnerTeamName: tradePartnerTeamSlot.team,
      userPicks: tradeUserPicks,
      partnerPicks: tradePartnerPicks,
      userFutureFirst: tradeUserFuture1st,
      userFutureSecond: tradeUserFuture2nd,
      partnerFutureFirst: tradePartnerFuture1st,
      partnerFutureSecond: tradePartnerFuture2nd,
      userBasePick: tradeUserTeamSlot.pick,
      partnerBasePick: tradePartnerTeamSlot.pick,
    });
  }, [
    tradeUserTeamSlot,
    tradePartnerTeamSlot,
    tradeUserPicks,
    tradePartnerPicks,
    tradeUserFuture1st,
    tradeUserFuture2nd,
    tradePartnerFuture1st,
    tradePartnerFuture2nd,
  ]);

  const handleSubmitCustomTrade = () => {
    if (!tradeEval || !tradeUserTeamSlot || !tradePartnerTeamSlot) return;
    if (!tradeEval.accepted) {
      setTradeFeedback(tradeEval.reason);
      return;
    }

    const userGave = [
      ...tradeUserPicks.map((p) => `Pick #${p}`),
      ...(tradeUserFuture1st ? ['2028 1st Round'] : []),
      ...(tradeUserFuture2nd ? ['2028 2nd Round'] : []),
    ];
    const partnerGave = [
      ...tradePartnerPicks.map((p) => `Pick #${p}`),
      ...(tradePartnerFuture1st ? ['2028 1st Round'] : []),
      ...(tradePartnerFuture2nd ? ['2028 2nd Round'] : []),
    ];

    onExecuteTrade({
      userTeamAbbr: tradeUserTeamSlot.abbr,
      partnerTeamAbbr: tradePartnerTeamSlot.abbr,
      userPicksToSend: tradeUserPicks,
      partnerPicksToSend: tradePartnerPicks,
      userGaveLabels: userGave,
      partnerGaveLabels: partnerGave,
    });
    setTradeOpen(false);
  };

  useEffect(() => {
    if (!gradeModal && !screenshotOpen && !setupOpen && !tradeOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGradeModal(null);
        setScreenshotOpen(false);
        setSetupOpen(false);
        setTradeOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gradeModal, screenshotOpen, setupOpen, tradeOpen]);

  const handleCopyBoardText = async () => {
    const lines = [
      `prospectguru 2027 NBA Mock Draft (${selections.length}/${slots.length})`,
      ...(draftSummary ? [`Class Avg: ${draftSummary.letter} (${draftSummary.score})`] : []),
      '',
      ...slots.map((slot) => {
        const sel = selections.find((s) => s.pick === slot.pick);
        const prospect = sel ? prospects.find((p) => p.id === sel.prospectId) : null;
        const pGrade = pickGrades.get(slot.pick);
        const via = slot.originalAbbr ? ` (From ${slot.originalAbbr})` : '';
        if (!prospect) return `${slot.pick}. ${slot.abbr}${via}: Open`;
        return `${slot.pick}. ${slot.abbr}${via}: ${prospect.name} (${prospect.school}, ${prospect.position}) · ${pGrade?.letter ?? ''}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedBoard(true);
      window.setTimeout(() => setCopiedBoard(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const toggleTeamControl = (abbr: string) => {
    const nextTeams = settings.userTeams.includes(abbr)
      ? settings.userTeams.filter((t) => t !== abbr)
      : [...settings.userTeams, abbr];
    onUpdateSettings({
      ...settings,
      controlAll: false,
      userTeams: nextTeams.length > 0 ? nextTeams : [abbr],
    });
  };

  const controlLabel = settings.controlAll
    ? 'All 14 Teams'
    : settings.userTeams.join(', ');

  const needsLogicLabel =
    settings.needsWeight >= 75
      ? 'Team Needs Focus'
      : settings.needsWeight <= 30
        ? 'Best Player Available'
        : 'Balanced Needs & Value';

  // Sync desktop left tab when user switches mobile section tab
  const handleSelectMobileSection = (tab: MobileSectionTab) => {
    setMobileSection(tab);
    if (tab === 'board' || tab === 'needs' || tab === 'trades') {
      setLeftTab(tab);
    }
  };

  // Shared inner content for Draft Order / Team Needs / Trades
  const renderLeftPanelBody = (activeTab: LeftTab) => (
    <>
      {activeTab === 'board' &&
        slots.map((slot) => {
          const sel = selections.find((s) => s.pick === slot.pick);
          const prospect = sel ? prospects.find((p) => p.id === sel.prospectId) : null;
          const pGrade = pickGrades.get(slot.pick);
          const isClock = onTheClock?.pick === slot.pick;
          const isJustDrafted = Boolean(prospect && recentlyDraftedPicks.has(slot.pick));

          return (
            <div
              key={slot.pick}
              data-draft-pick={slot.pick}
              className="relative overflow-hidden px-4 py-3 flex items-center gap-3 min-h-[58px] transition-colors"
              style={
                isClock
                  ? {
                      background: `linear-gradient(90deg, ${slot.color}18 0%, ${slot.secondaryColor}08 55%, #ffffff 100%)`,
                    }
                  : undefined
              }
            >
              {isJustDrafted && (
                <div
                  aria-hidden="true"
                  className="animate-pick-highlight absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(90deg, ${slot.color}24 0%, rgba(16, 185, 129, 0.14) 55%, rgba(255, 255, 255, 0) 100%)`,
                  }}
                />
              )}

              <span className="relative z-10 font-mono-data text-xs font-bold text-slate-400 w-5 shrink-0">
                {slot.pick}
              </span>

              <div className="relative z-10 shrink-0">
                <NbaTeamBadge slot={slot} size="sm" />
              </div>

              <div className="relative z-10 min-w-0 flex-1">
                {prospect ? (
                  <button
                    key={`${slot.pick}-${prospect.id}`}
                    type="button"
                    onClick={() => onOpenProfile(prospect.id)}
                    className={`text-left group cursor-pointer max-w-full py-0.5 ${
                      isJustDrafted ? 'animate-pick-slide-in' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-bold text-blue-600 group-hover:underline truncate">
                        {prospect.name}
                      </span>
                      {isJustDrafted && (
                        <span className="text-[10px] font-bold text-emerald-700 shrink-0">
                          Selected
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {slot.abbr}
                      {slot.originalAbbr ? ` (From ${slot.originalAbbr})` : ''} ·{' '}
                      {prospect.school} · {prospect.position} ·{' '}
                      {prospect.metrics.heightDisplay}
                    </div>
                  </button>
                ) : (
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                      <span className="truncate">{slot.team}</span>
                      {slot.originalAbbr && (
                        <span className="text-[11px] font-medium text-emerald-700 shrink-0">
                          From {slot.originalAbbr}
                        </span>
                      )}
                      {isClock && (
                        <span className="text-[11px] font-bold text-blue-600 shrink-0">
                          On Clock
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {slot.teamGaps[0] ?? slot.primaryNeed}
                    </div>
                  </div>
                )}
              </div>

              {prospect && pGrade && (
                <button
                  key={`grade-${slot.pick}-${prospect.id}`}
                  type="button"
                  onClick={() => setGradeModal({ slot, prospect, grade: pGrade })}
                  title="View pick grade breakdown"
                  className={`relative z-10 inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 py-1 rounded-lg border font-mono-data text-xs font-extrabold transition-opacity hover:opacity-85 shrink-0 cursor-pointer ${
                    isJustDrafted ? 'animate-pick-slide-in ' : ''
                  }${pGrade.toneClass}`}
                >
                  <span>{pGrade.letter}</span>
                  <span className="font-semibold opacity-75">{pGrade.score}</span>
                </button>
              )}
            </div>
          );
        })}

      {activeTab === 'needs' &&
        NBA_DRAFT_LOTTERY.map((baseTeam) => {
          const ownedSlots = slots.filter((s) => s.abbr === baseTeam.abbr);
          const picksMade = ownedSlots.map((s) => {
            const sel = selections.find((x) => x.pick === s.pick);
            const p = sel ? prospects.find((pr) => pr.id === sel.prospectId) : null;
            return { pick: s.pick, prospect: p, grade: pickGrades.get(s.pick) };
          });

          return (
            <div key={baseTeam.abbr} className="px-4 py-3.5 space-y-1.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <NbaTeamBadge slot={baseTeam} size="sm" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {baseTeam.team}
                  </div>
                  <div className="text-xs font-mono-data text-slate-500">
                    {ownedSlots.length > 0
                      ? `Picks: ${ownedSlots.map((s) => `#${s.pick}`).join(', ')}`
                      : 'No lottery picks remaining'}
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-700 font-medium">
                Top Need: {baseTeam.primaryNeed}
              </div>
              <div className="text-xs text-slate-500">Gap: {baseTeam.teamGaps[0]}</div>

              {picksMade.some((pm) => pm.prospect) && (
                <div className="pt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {picksMade
                    .filter((pm) => pm.prospect)
                    .map((pm) => (
                      <span key={pm.pick} className="text-emerald-700 font-semibold">
                        #{pm.pick} {pm.prospect?.name} ({pm.grade?.letter})
                      </span>
                    ))}
                </div>
              )}
            </div>
          );
        })}

      {activeTab === 'trades' &&
        (trades.length === 0 ? (
          <div className="p-8 text-center">
            <div className="text-sm font-bold text-slate-800">No trades completed yet</div>
            <p className="text-xs text-slate-500 mt-1">
              Tap Propose Trade or respond to incoming offers when on the clock to swap lottery picks.
            </p>
            <button
              type="button"
              disabled={isComplete || unpickedTeams.length < 2}
              onClick={() => openTradeRoom()}
              className="mt-4 min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-blue-700 disabled:opacity-40 rounded-xl transition-colors cursor-pointer"
            >
              Open Trade Room
            </button>
          </div>
        ) : (
          trades.map((tr) => (
            <div key={tr.id} className="px-4 py-3.5 space-y-1.5">
              <div className="text-xs font-bold text-slate-900">
                {tr.fromTeamAbbr} &amp; {tr.toTeamAbbr} Trade
              </div>
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-slate-800">{tr.fromTeamAbbr}</span> sent{' '}
                {tr.fromTeamGave.join(', ')}
              </div>
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-slate-800">{tr.toTeamAbbr}</span> sent{' '}
                {tr.toTeamGave.join(', ')}
              </div>
            </div>
          ))
        ))}
    </>
  );

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-8 overflow-x-hidden">
      {/* Header & Touch-Friendly Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 pb-4 sm:pb-5 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            2027 NBA Mock Draft
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-slate-600">
            <span>{controlLabel}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>{needsLogicLabel}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="font-mono-data">
              {selections.length}/{slots.length} Picks
            </span>
          </div>
        </div>

        {/* Mobile: 2x3 balanced control grid (>=44px tap height); Desktop: single horizontal row */}
        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl sm:rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Setup</span>
          </button>
          <button
            type="button"
            onClick={() => openTradeRoom()}
            disabled={isComplete || unpickedTeams.length < 2}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-xl sm:rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Trade</span>
          </button>
          <button
            type="button"
            onClick={() => setScreenshotOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl sm:rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-slate-600 shrink-0" />
            <span>Board</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCpuSimRunning(false);
              onUndoPick();
            }}
            disabled={selections.length === 0}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[36px] px-2.5 sm:px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-xl sm:rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default"
          >
            <Undo2 className="w-3.5 h-3.5 shrink-0" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCpuSimRunning(false);
              setGradeModal(null);
              onResetDraft();
            }}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[36px] px-2.5 sm:px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl sm:rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Reset</span>
          </button>

          {!isComplete && !isUserTurn ? (
            <button
              type="button"
              onClick={() => setCpuSimRunning((r) => !r)}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[36px] px-2.5 sm:px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-xl sm:rounded-lg transition-all whitespace-nowrap cursor-pointer shadow-xs"
            >
              {cpuSimRunning ? (
                <>
                  <Pause className="w-3.5 h-3.5 shrink-0" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 shrink-0" />
                  <span>Sim Pick</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCpuSimRunning(false);
                onAutoDraft();
              }}
              disabled={isComplete}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[36px] px-2.5 sm:px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-slate-900 to-blue-700 hover:from-slate-800 hover:to-blue-600 disabled:opacity-40 rounded-xl sm:rounded-lg transition-all whitespace-nowrap cursor-pointer disabled:cursor-default shadow-xs"
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>Auto Draft</span>
            </button>
          )}
        </div>
      </div>

      {/* Live 14-Pick Lottery Progress Grid (7x2 clean grid on iPhone with zero horizontal overflow, 14x1 on desktop) */}
      <div className="mt-4 sm:mt-5 bg-white border border-slate-200 rounded-xl p-2 shadow-xs">
        <div className="grid grid-cols-7 lg:grid-cols-14 gap-1 sm:gap-1.5">
          {slots.map((slot) => {
            const sel = selections.find((s) => s.pick === slot.pick);
            const prospect = sel ? prospects.find((p) => p.id === sel.prospectId) : null;
            const pGrade = pickGrades.get(slot.pick);
            const isClock = onTheClock?.pick === slot.pick;
            const isMine = !settings.controlAll && settings.userTeams.includes(slot.abbr);
            const isJustDrafted = Boolean(prospect && recentlyDraftedPicks.has(slot.pick));

            return (
              <button
                key={slot.pick}
                type="button"
                disabled={!prospect || !pGrade}
                onClick={() => {
                  if (prospect && pGrade) {
                    setGradeModal({ slot, prospect, grade: pGrade });
                  }
                }}
                title={
                  prospect && pGrade
                    ? `#${slot.pick} ${slot.abbr}: ${prospect.name} (${pGrade.letter})`
                    : `#${slot.pick} ${slot.team}`
                }
                className={`relative rounded-lg px-0.5 sm:px-1.5 py-1.5 sm:py-2 text-center transition-all border overflow-hidden ${
                  isJustDrafted ? 'animate-ticker-reveal ring-2 ring-emerald-500/30 border-emerald-400 bg-emerald-50/50 cursor-pointer' :
                  isClock
                    ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/70'
                    : prospect
                      ? 'border-slate-200 hover:border-slate-300 bg-slate-50/60 cursor-pointer'
                      : isMine
                        ? 'border-blue-200 bg-blue-50/30 cursor-default'
                        : 'border-slate-100 bg-white opacity-75 cursor-default'
                }`}
              >
                {isJustDrafted && (
                  <div
                    aria-hidden="true"
                    className="animate-pick-highlight absolute inset-0 pointer-events-none bg-emerald-400/20"
                  />
                )}
                <div
                  className="absolute inset-x-0 top-0 h-0.5"
                  style={{
                    background: `linear-gradient(90deg, ${slot.color} 0%, ${slot.secondaryColor} 100%)`,
                  }}
                />
                <div className="relative z-10 font-mono-data text-[9px] sm:text-[10px] font-bold text-slate-500">
                  #{slot.pick}
                </div>
                <div className="relative z-10 mt-0.5 sm:mt-1 flex items-center justify-center">
                  <NbaTeamBadge slot={slot} size="xs" />
                </div>
                <div className="relative z-10 font-display text-[9px] sm:text-[10px] font-bold text-slate-800 mt-0.5 truncate">
                  {slot.abbr}
                </div>
                <div className="relative z-10 mt-0.5 text-[9px] sm:text-[10px] font-semibold truncate">
                  {pGrade ? (
                    <span className="text-emerald-700 font-mono-data">{pGrade.letter}</span>
                  ) : isClock ? (
                    <span className="text-blue-700">Clock</span>
                  ) : isMine ? (
                    <span className="text-blue-600">You</span>
                  ) : (
                    <span className="text-slate-300">Open</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Latest Pick Live Ticker Strip (animates on every new selection across mobile & desktop) */}
        {(() => {
          const lastSel = selections[selections.length - 1];
          const lastSlot = lastSel ? slots.find((s) => s.pick === lastSel.pick) : null;
          const lastProspect = lastSel
            ? prospects.find((p) => p.id === lastSel.prospectId)
            : null;
          const lastGrade = lastSel ? pickGrades.get(lastSel.pick) : null;
          if (!lastSel || !lastSlot || !lastProspect || !lastGrade) return null;

          const isFresh = recentlyDraftedPicks.has(lastSel.pick);

          return (
            <div
              key={`latest-${lastSel.pick}-${lastProspect.id}`}
              className="relative mt-2 pt-2 border-t border-slate-100 overflow-hidden rounded-lg"
            >
              {isFresh && (
                <div
                  aria-hidden="true"
                  className="animate-pick-highlight absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(90deg, ${lastSlot.color}20 0%, rgba(16, 185, 129, 0.14) 60%, rgba(255, 255, 255, 0) 100%)`,
                  }}
                />
              )}
              <div
                className={`relative z-10 px-2 py-1 flex items-center justify-between gap-2.5 ${
                  isFresh ? 'animate-pick-slide-in' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap shrink-0">
                    Pick #{lastSlot.pick}
                  </span>
                  <NbaTeamBadge slot={lastSlot} size="xs" />
                  <span className="text-xs font-bold text-slate-700 shrink-0">
                    {lastSlot.abbr}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 shrink-0">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenProfile(lastProspect.id)}
                    className="flex items-center gap-2 min-w-0 text-left group cursor-pointer"
                  >
                    <PlayerPortrait prospect={lastProspect} variant="circle" size="sm" />
                    <span className="text-xs sm:text-sm font-bold text-blue-600 group-hover:underline truncate">
                      {lastProspect.name}
                    </span>
                    <span className="hidden sm:inline text-xs text-slate-500 truncate">
                      {lastProspect.school} · {lastProspect.position}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setGradeModal({
                      slot: lastSlot,
                      prospect: lastProspect,
                      grade: lastGrade,
                    })
                  }
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono-data text-xs font-extrabold shrink-0 cursor-pointer ${lastGrade.toneClass}`}
                >
                  <span>{lastGrade.letter}</span>
                  <span className="opacity-75 font-semibold">{lastGrade.score}</span>
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Immersive Fading Team Gradient War Room Stage */}
      {onTheClock ? (
        <section className="relative mt-4 sm:mt-5 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div
            className="absolute inset-x-0 top-0 h-52 sm:h-60 pointer-events-none"
            aria-hidden="true"
            style={{
              background: `linear-gradient(100deg, ${onTheClock.color}46 0%, ${onTheClock.color}20 54%, ${onTheClock.secondaryColor}2e 100%)`,
              maskImage:
                'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 48%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 48%, transparent 100%)',
            }}
          />
          <div
            className="absolute inset-x-0 top-0 h-1.5 pointer-events-none"
            aria-hidden="true"
            style={{
              background: `linear-gradient(90deg, ${onTheClock.color} 0%, ${onTheClock.secondaryColor} 100%)`,
            }}
          />

          <div className="relative z-10 p-4 sm:p-7">
            {/* Compact Header Row with Inline Clock on Mobile */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <NbaTeamBadge slot={onTheClock} size="lg" />

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-600">
                      <span className="text-blue-700 font-bold">On the Clock</span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono-data">
                        Pick #{onTheClock.pick}/{slots.length}
                      </span>
                      {onTheClock.originalAbbr && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-emerald-700 font-semibold">
                            From {onTheClock.originalAbbr}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
                        ·
                      </span>
                      <span
                        className={`hidden sm:inline ${
                          isUserTurn ? 'text-slate-900 font-bold' : 'text-amber-700 font-bold'
                        }`}
                      >
                        {isUserTurn
                          ? 'Your Selection'
                          : cpuSimRunning
                            ? 'CPU Simulating Pick'
                            : 'CPU Controlled Pick'}
                      </span>
                    </div>
                    <h2 className="font-display text-xl sm:text-4xl font-extrabold tracking-tight text-slate-950 leading-tight mt-0.5 text-balance">
                      {onTheClock.team}
                    </h2>
                    <p className="hidden sm:block text-sm text-slate-600 mt-1">
                      {onTheClock.schemeNote}
                    </p>
                  </div>
                </div>

                {/* Compact Pick Clock visible on mobile right side */}
                <div className="lg:hidden bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 shrink-0">
                  <div className="text-right">
                    <div className="text-[10px] font-semibold text-slate-500 leading-none">
                      Clock
                    </div>
                    <div className="font-mono-data text-sm font-bold text-slate-900 leading-tight mt-0.5">
                      {formatClock(clockSeconds)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setClockPaused((p) => !p)}
                    aria-label={clockPaused ? 'Resume draft clock' : 'Pause draft clock'}
                    className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    {clockPaused ? (
                      <Play className="w-3.5 h-3.5" />
                    ) : (
                      <Pause className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Desktop Needs + Pick Clock */}
              <div className="hidden lg:flex items-center gap-6 shrink-0">
                <div>
                  <div className="text-xs font-semibold text-slate-500">Top Team Needs</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    {onTheClock.primaryNeed}
                  </div>
                  <div className="text-xs text-slate-600">{onTheClock.secondaryNeed}</div>
                </div>

                <div className="w-px h-10 bg-slate-200/80" aria-hidden="true" />

                <div className="bg-white/90 border border-slate-200 rounded-xl px-3.5 py-2 flex items-center gap-3">
                  <Clock className="w-4 h-4 text-slate-400" />
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">Pick Clock</div>
                    <div className="font-mono-data text-base font-bold text-slate-900 leading-tight">
                      {formatClock(clockSeconds)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setClockPaused((p) => !p)}
                    aria-label={clockPaused ? 'Resume draft clock' : 'Pause draft clock'}
                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                  >
                    {clockPaused ? (
                      <Play className="w-3.5 h-3.5" />
                    ) : (
                      <Pause className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Mobile Summary Line + Expandable Team Needs & Gaps (keeps iPhone viewport tight) */}
            <div className="lg:hidden mt-3 pt-3 border-t border-slate-200/70">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 text-xs">
                  <span className="font-semibold text-slate-500">Gap: </span>
                  <span className="font-semibold text-slate-800">
                    {onTheClock.teamGaps[0] ?? onTheClock.primaryNeed}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDetailsOpen((o) => !o)}
                  className="inline-flex items-center gap-1 min-h-[36px] px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-50/70 rounded-lg shrink-0 cursor-pointer"
                >
                  <span>{mobileDetailsOpen ? 'Hide Needs' : 'Team Needs'}</span>
                  {mobileDetailsOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {mobileDetailsOpen && (
                <div className="mt-2.5 space-y-2 text-xs text-slate-700 bg-slate-50/90 rounded-xl p-3 border border-slate-200/80">
                  <div>
                    <span className="font-bold text-slate-900">Primary Need:</span>{' '}
                    {onTheClock.primaryNeed}
                  </div>
                  <div>
                    <span className="font-bold text-slate-900">Secondary Need:</span>{' '}
                    {onTheClock.secondaryNeed}
                  </div>
                  <div className="pt-1 border-t border-slate-200/70 space-y-1">
                    <div className="font-bold text-slate-900">All Roster Gaps:</div>
                    {onTheClock.teamGaps.map((gap, idx) => (
                      <div key={gap} className="flex items-baseline gap-1.5">
                        <span className="font-mono-data text-[11px] font-bold text-slate-400">
                          0{idx + 1}.
                        </span>
                        <span>{gap}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Desktop Full Roster Gaps */}
            {onTheClock.teamGaps.length > 0 && (
              <div className="hidden lg:block mt-5 pt-4 border-t border-slate-200/70">
                <div className="text-xs font-semibold text-slate-500 mb-2">
                  Roster Gaps for {onTheClock.city}
                </div>
                <div className="grid grid-cols-3 gap-x-6 gap-y-1.5">
                  {onTheClock.teamGaps.map((gap, idx) => (
                    <div
                      key={gap}
                      className="flex items-baseline gap-2 text-[13px] font-medium text-slate-700 leading-snug"
                    >
                      <span className="font-mono-data text-[11px] font-bold text-slate-400 shrink-0">
                        0{idx + 1}.
                      </span>
                      <span>{gap}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Incoming Trade Proposals (horizontal swipe strip on iPhone, 2-col grid on desktop) */}
            {isUserTurn && incomingOffers.length > 0 && (
              <div className="mt-4 pt-3.5 border-t border-slate-200/70">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-600">
                    Trade Down Offers for #{onTheClock.pick}
                  </span>
                  <button
                    type="button"
                    onClick={() => openTradeRoom()}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    Custom Trade
                  </button>
                </div>
                <div className="flex md:grid md:grid-cols-2 gap-2.5 overflow-x-auto snap-x pb-1 -mx-1 px-1 md:mx-0 md:px-0 md:overflow-visible">
                  {incomingOffers.map((offer) => (
                    <div
                      key={offer.id}
                      className="min-w-[290px] sm:min-w-[320px] md:min-w-0 snap-start bg-white/95 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-3 shrink-0"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <NbaTeamBadge slot={offer.partnerSlot} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                            {offer.partnerSlot.abbr} offers{' '}
                            {offer.partnerPicks.map((p) => `#${p}`).join(' + ')}
                            {offer.includeFutureFirst ? ' + 2028 1st' : ''}
                            {offer.includeFutureSecond ? ' + 2028 2nd' : ''}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5 font-mono-data">
                            {offer.partnerValue.toLocaleString()} vs{' '}
                            {offer.targetValue.toLocaleString()} pts
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openTradeRoom(offer)}
                          className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Counter
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAcceptIncomingOffer(offer)}
                          className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Accept
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* War Room Top 3 Recommendations (horizontal swipe on mobile, 3-col grid on desktop) */}
            {warRoomTargets.length > 0 && (
              <div className="mt-4 pt-3.5 border-t border-slate-200/70">
                <div className="flex items-center justify-between gap-3 mb-2.5">
                  <span className="text-xs font-semibold text-slate-600">
                    Top Targets for {onTheClock.abbr}
                  </span>
                  {!isUserTurn && !cpuSimRunning && (
                    <button
                      type="button"
                      onClick={() => setCpuSimRunning(true)}
                      className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                    >
                      Sim CPU Pick
                    </button>
                  )}
                </div>
                <div className="flex md:grid md:grid-cols-3 gap-2.5 overflow-x-auto snap-x pb-1 -mx-1 px-1 md:mx-0 md:px-0 md:overflow-visible">
                  {warRoomTargets.map(({ prospect, preview }) => (
                    <div
                      key={prospect.id}
                      className="min-w-[265px] sm:min-w-[280px] md:min-w-0 snap-start bg-white/95 border border-slate-200 hover:border-slate-300 rounded-xl p-2.5 sm:p-3 flex items-center justify-between gap-2.5 shrink-0 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(prospect.id)}
                        className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
                      >
                        <PlayerPortrait prospect={prospect} variant="circle" size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 group-hover:text-blue-700 truncate">
                            {prospect.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {prospect.school} · {prospect.position} ·{' '}
                            {prospect.metrics.heightDisplay}
                          </div>
                          <div className="text-[11px] font-semibold text-emerald-700 mt-0.5 truncate">
                            {preview.fitLabel} ({preview.letter})
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        disabled={!isUserTurn}
                        onClick={() => handleDraftWithGrade(prospect)}
                        className="min-h-[40px] sm:min-h-[34px] px-3.5 sm:px-3 py-2 sm:py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-blue-700 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default"
                      >
                        Draft
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="relative mt-4 sm:mt-5 bg-white border border-emerald-200 rounded-2xl overflow-hidden shadow-xs">
          <div
            className="absolute inset-x-0 top-0 h-44 pointer-events-none"
            aria-hidden="true"
            style={{
              background: 'linear-gradient(100deg, #05966936 0%, #0d948822 55%, #2563eb24 100%)',
              maskImage:
                'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.4) 50%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.4) 50%, transparent 100%)',
            }}
          />
          <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-emerald-600 via-teal-500 to-blue-600" />

          <div className="relative z-10 p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div>
              <div className="text-xs font-bold text-emerald-700">2027 Lottery Complete</div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950 mt-0.5">
                Draft Class Report
                {draftSummary && (
                  <span className="block sm:inline sm:ml-3 font-mono-data text-lg sm:text-2xl font-bold text-emerald-700 mt-0.5 sm:mt-0">
                    {draftSummary.hasUserSubset
                      ? `Your Grade ${draftSummary.userLetter} (${draftSummary.userScore})`
                      : `Class Avg ${draftSummary.letter} (${draftSummary.score})`}
                  </span>
                )}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                All 14 lottery picks are graded. Tap any grade on the draft board to open its breakdown.
              </p>

              {draftSummary && (
                <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
                  {draftSummary.bestPickPlayer && draftSummary.bestPick && (
                    <span>
                      Top Pick:{' '}
                      <strong className="text-slate-900">
                        {draftSummary.bestPickPlayer.name}
                      </strong>{' '}
                      (#{draftSummary.bestPick.pick}, {draftSummary.bestPick.letter})
                    </span>
                  )}
                  {draftSummary.bestFitPlayer && draftSummary.bestFit && (
                    <span>
                      Best Fit:{' '}
                      <strong className="text-slate-900">
                        {draftSummary.bestFitPlayer.name}
                      </strong>{' '}
                      ({draftSummary.bestFit.fitScore}/100)
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setScreenshotOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-4 h-4 text-blue-600" />
                Screenshot Board
              </button>
              <button
                type="button"
                onClick={() => {
                  setGradeModal(null);
                  onResetDraft();
                }}
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-xl transition-all whitespace-nowrap cursor-pointer shadow-xs"
              >
                Start New Draft
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Mobile Section Switcher (< lg) so Players & Draft Board don't fight with nested scroll boxes */}
      <div className="lg:hidden mt-4 p-1 bg-slate-200/80 rounded-xl grid grid-cols-4 gap-1">
        {(
          [
            { id: 'players', label: 'Players' },
            { id: 'board', label: `Board (${selections.length})` },
            { id: 'needs', label: 'Needs' },
            { id: 'trades', label: `Trades (${trades.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleSelectMobileSection(tab.id)}
            className={`min-h-[42px] px-1.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap truncate cursor-pointer ${
              mobileSection === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Responsive Draft Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-4 lg:mt-6">
        {/* Left Column on Desktop / Selected Tab on Mobile */}
        <section
          className={`${
            mobileSection === 'players' ? 'hidden lg:flex' : 'flex'
          } lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden flex-col lg:max-h-[820px] shadow-xs`}
        >
          <div className="hidden lg:flex px-4 py-3 bg-gradient-to-r from-slate-50 to-white border-b border-slate-200 items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'board', label: 'Draft Order' },
                  { id: 'needs', label: 'Team Needs' },
                  { id: 'trades', label: `Trades (${trades.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLeftTab(tab.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    leftTab === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setScreenshotOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Graphic
            </button>
          </div>

          <div
            ref={boardScrollRef}
            className="lg:overflow-y-auto lg:flex-1 divide-y divide-slate-100"
          >
            {renderLeftPanelBody(leftTab)}
          </div>
        </section>

        {/* Right Column on Desktop / Players Tab on Mobile */}
        <section
          className={`${
            mobileSection === 'players' ? 'flex' : 'hidden lg:flex'
          } lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden flex-col lg:max-h-[820px] shadow-xs`}
        >
          <div className="px-4 sm:px-5 py-3 bg-gradient-to-r from-slate-50 to-white border-b border-slate-200 flex items-center justify-between shrink-0">
            <h3 className="text-xs font-bold tracking-wider text-slate-700 uppercase">
              Prospect Big Board
            </h3>
            <span className="font-mono-data text-xs text-slate-500">
              {available.length.toLocaleString()} Available
            </span>
          </div>

          {/* Search & Filters (text-base on mobile prevents iOS Safari input zoom) */}
          <div className="px-4 sm:px-5 py-3 border-b border-slate-100 bg-white space-y-2.5 shrink-0">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search player, school, or role"
                  aria-label="Search available prospects"
                  className="w-full min-h-[42px] sm:min-h-[34px] pl-9 sm:pl-8 pr-9 py-2 sm:py-1.5 text-base sm:text-xs bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <select
                value={queueSort}
                onChange={(e) => setQueueSort(e.target.value as QueueSortOption)}
                aria-label="Sort available prospects"
                className="min-h-[42px] sm:min-h-[34px] px-3 py-2 sm:py-1.5 text-base sm:text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 shrink-0"
              >
                <option value="rank">Sort: Consensus Rank</option>
                <option value="fit">Sort: Best Team Fit</option>
                <option value="score">Sort: Draft Score</option>
                <option value="height">Sort: Height</option>
              </select>
            </div>

            <div className="grid grid-cols-6 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl sm:rounded-lg w-full sm:w-auto">
              {POS_FILTERS.map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosFilter(pos)}
                  className={`min-h-[36px] sm:min-h-[28px] px-2 sm:px-3 py-1 text-xs sm:text-[11px] font-semibold rounded-lg sm:rounded-md transition-colors cursor-pointer whitespace-nowrap text-center ${
                    posFilter === pos
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {pos}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:overflow-y-auto lg:flex-1 divide-y divide-slate-100">
            {displayedAvailable.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No available prospects match this filter.
              </div>
            ) : (
              displayedAvailable.map((prospect) => {
                const preview = onTheClock
                  ? evaluateDraftPick(onTheClock, prospect, bestAvailableScore)
                  : null;
                const isExpanded = expandedProspectId === prospect.id;

                return (
                  <div key={prospect.id} className="hover:bg-slate-50/70 transition-colors">
                    <div className="px-3.5 sm:px-5 py-3 flex items-center justify-between gap-2.5 sm:gap-3">
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                        <span className="font-mono-data text-xs font-bold text-slate-400 w-6 sm:w-7 shrink-0">
                          #{prospect.draftRank}
                        </span>

                        <button
                          type="button"
                          onClick={() => onOpenProfile(prospect.id)}
                          className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-left group cursor-pointer flex-1"
                        >
                          <PlayerPortrait prospect={prospect} variant="circle" size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 sm:gap-2">
                              <span className="text-sm font-bold text-slate-900 group-hover:text-blue-600 truncate">
                                {prospect.name}
                              </span>
                              <span className="font-mono-data text-xs font-bold text-slate-600 shrink-0">
                                {prospect.compositeRating.toFixed(1)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                              <TeamLogo
                                abbr={prospect.schoolAbbr}
                                school={prospect.school}
                                src={prospect.logoUrl}
                                size="xs"
                              />
                              <span className="truncate">
                                {prospect.school} · {prospect.position} ·{' '}
                                {prospect.metrics.heightDisplay}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              {preview && preview.fitScore >= 90 ? (
                                <span className="text-emerald-700 font-semibold">
                                  {preview.fitLabel}
                                </span>
                              ) : preview && preview.fitScore >= 82 ? (
                                <span className="text-blue-700 font-semibold">
                                  {preview.fitLabel}
                                </span>
                              ) : (
                                <span className="truncate">{prospect.nbaRole}</span>
                              )}
                            </div>
                          </div>
                        </button>
                      </div>

                      {/* Quick Metrics (Desktop) + Expand + Touch-Sized Draft CTA */}
                      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                        <div className="hidden md:flex items-center gap-3 font-mono-data text-[11px] text-slate-500 mr-1">
                          <span>Shoot {prospect.shootingGrade}</span>
                          <span>Play {prospect.playmakingGrade}</span>
                          <span>Def {prospect.switchabilityGrade}</span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedProspectId((prev) =>
                              prev === prospect.id ? null : prospect.id
                            )
                          }
                          aria-label={`Toggle scouting preview for ${prospect.name}`}
                          className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>

                        {!isComplete && (
                          <button
                            type="button"
                            disabled={!isUserTurn}
                            onClick={() => handleDraftWithGrade(prospect)}
                            className="min-h-[42px] sm:min-h-[34px] px-3.5 sm:px-3 py-2 sm:py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-35 rounded-xl sm:rounded-lg transition-all whitespace-nowrap cursor-pointer disabled:cursor-default"
                          >
                            {isUserTurn ? 'Draft' : 'CPU'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Expanded Scouting Preview */}
                    {isExpanded && (
                      <div className="px-4 sm:px-5 pb-3.5 pt-2 sm:ml-10 border-t border-slate-100/80 space-y-2 text-xs text-slate-600 bg-slate-50/40">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700 font-medium">
                          <span>Role: {prospect.nbaRole}</span>
                          <span>Comp: {prospect.nbaComp}</span>
                          <span className="font-mono-data">
                            Wingspan: {prospect.metrics.wingspanDisplay}
                          </span>
                          <span className="font-mono-data">
                            Vert: {prospect.metrics.maxVerticalInches}&quot;
                          </span>
                          {preview && (
                            <span className="font-semibold text-blue-700">
                              {onTheClock?.abbr} Grade: {preview.letter} ({preview.score})
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600 leading-relaxed">{prospect.summary}</p>
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <span className="text-[11px] text-slate-500 truncate">
                            Strength: {prospect.strengths[0]}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenProfile(prospect.id)}
                            className="min-h-[36px] text-xs font-semibold text-blue-600 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Full Profile
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Draft Setup Bottom Sheet (Mobile) / Centered Modal (Desktop) */}
      {setupOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={() => setSetupOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="draft-setup-title"
        >
          <div
            className="w-full max-w-3xl bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl border border-slate-200 max-h-[90dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-2.5 pb-1 bg-[#141f2e] flex justify-center">
              <div className="w-10 h-1 rounded-full bg-white/30" aria-hidden="true" />
            </div>
            <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#141f2e] to-[#1e3a5f] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 id="draft-setup-title" className="font-display text-lg sm:text-xl font-extrabold">
                  Mock Draft Setup
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Pick your teams and tune CPU draft behavior.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSetupOpen(false)}
                aria-label="Close setup"
                className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-white rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900">Select Controlled Teams</div>
                    <div className="text-xs text-slate-500">
                      Control one or more teams, or draft all 14 picks yourself.
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ ...settings, controlAll: true })
                      }
                      className={`min-h-[40px] sm:min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-xl sm:rounded-lg border transition-colors cursor-pointer ${
                        settings.controlAll
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Control All 14
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          controlAll: false,
                          userTeams: ['WAS'],
                        })
                      }
                      className={`min-h-[40px] sm:min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-xl sm:rounded-lg border transition-colors cursor-pointer ${
                        !settings.controlAll
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Custom Teams
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {NBA_DRAFT_LOTTERY.map((team) => {
                    const selected =
                      settings.controlAll || settings.userTeams.includes(team.abbr);
                    return (
                      <button
                        key={team.abbr}
                        type="button"
                        onClick={() => toggleTeamControl(team.abbr)}
                        className={`min-h-[54px] p-2.5 rounded-xl border text-left transition-all flex items-center gap-2.5 cursor-pointer ${
                          selected
                            ? 'border-blue-500 bg-blue-50/50 ring-1 ring-blue-500/30'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <NbaTeamBadge slot={team} size="sm" />
                        <div className="min-w-0">
                          <div className="font-mono-data text-[11px] font-bold text-slate-500">
                            Pick #{team.pick}
                          </div>
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {team.city}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-slate-200">
                <div>
                  <div className="flex items-center justify-between text-xs font-bold text-slate-900 mb-2">
                    <span>CPU Draft Priority</span>
                    <span className="text-blue-700">{needsLogicLabel}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={settings.needsWeight}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        needsWeight: Number(e.target.value),
                      })
                    }
                    className="w-full h-8 accent-blue-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                    <span>Best Available</span>
                    <span>Balanced</span>
                    <span>Team Needs</span>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-bold text-slate-900 mb-2">
                    CPU Simulation Speed
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'instant', label: 'Instant' },
                        { id: 'fast', label: 'Fast' },
                        { id: 'normal', label: 'Normal' },
                      ] as const
                    ).map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ ...settings, simSpeed: sp.id })
                        }
                        className={`min-h-[42px] py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                          settings.simSpeed === sp.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {sp.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setSetupOpen(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
              {!isComplete && !isUserTurn ? (
                <button
                  type="button"
                  onClick={() => {
                    setSetupOpen(false);
                    setCpuSimRunning(true);
                  }}
                  className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
                >
                  Start Sim to My Pick
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSetupOpen(false)}
                  className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-blue-700 rounded-xl cursor-pointer"
                >
                  Resume Draft
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Trade Room Bottom Sheet (Mobile) / Modal (Desktop) */}
      {tradeOpen && tradeUserTeamSlot && tradePartnerTeamSlot && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={() => setTradeOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="trade-room-title"
        >
          <div
            className="w-full max-w-3xl bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl border border-slate-200 max-h-[92dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-2.5 pb-1 bg-[#141f2e] flex justify-center">
              <div className="w-10 h-1 rounded-full bg-white/30" aria-hidden="true" />
            </div>
            <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#141f2e] to-[#1e3a5f] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 id="trade-room-title" className="font-display text-lg sm:text-xl font-extrabold">
                  Draft Trade Room
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Swap 2027 lottery picks and future draft assets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTradeOpen(false)}
                aria-label="Close trade room"
                className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-white rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Team Sending */}
                <div className="border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3 bg-slate-50/50">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-500">Team Sending</span>
                    <select
                      value={tradeUserTeamSlot.abbr}
                      onChange={(e) => {
                        const nextAbbr = e.target.value;
                        setTradeUserAbbr(nextAbbr);
                        const firstPick = remainingSlots.find((s) => s.abbr === nextAbbr)?.pick;
                        setTradeUserPicks(firstPick ? [firstPick] : []);
                        if (nextAbbr === tradePartnerTeamSlot.abbr) {
                          const alt = unpickedTeams.find((t) => t.abbr !== nextAbbr)?.abbr ?? '';
                          setTradePartnerAbbr(alt);
                          setTradePartnerPicks([]);
                        }
                        setTradeFeedback(null);
                      }}
                      className="min-h-[40px] sm:min-h-[32px] px-2.5 py-1.5 text-base sm:text-xs font-bold text-slate-900 bg-white border border-slate-200 rounded-lg w-full sm:w-auto"
                    >
                      {unpickedTeams.map((t) => (
                        <option key={t.abbr} value={t.abbr}>
                          {t.team} (#{t.pick})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="text-xs text-slate-600">
                    Need: {tradeUserTeamSlot.primaryNeed}
                  </div>

                  <div className="space-y-1.5 pt-1">
                    {userOwnedRemainingPicks.map((p) => {
                      const active = tradeUserPicks.includes(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            setTradeFeedback(null);
                            setTradeUserPicks((prev) =>
                              prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
                            );
                          }}
                          className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span>2027 Pick #{p}</span>
                          <span className="font-mono-data">{getPickValue(p).toLocaleString()} pts</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        setTradeFeedback(null);
                        setTradeUserFuture1st((v) => !v);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        tradeUserFuture1st
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>2028 1st Round Pick</span>
                      <span className="font-mono-data">
                        {getFutureFirstValue(tradeUserTeamSlot.pick).toLocaleString()} pts
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setTradeFeedback(null);
                        setTradeUserFuture2nd((v) => !v);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        tradeUserFuture2nd
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>2028 2nd Round Pick</span>
                      <span className="font-mono-data">{getFutureSecondValue()} pts</span>
                    </button>
                  </div>
                </div>

                {/* Trade Partner */}
                <div className="border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3 bg-slate-50/50">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-500">Trade Partner</span>
                    <select
                      value={tradePartnerTeamSlot.abbr}
                      onChange={(e) => {
                        const nextAbbr = e.target.value;
                        setTradePartnerAbbr(nextAbbr);
                        const firstPick = remainingSlots.find((s) => s.abbr === nextAbbr)?.pick;
                        setTradePartnerPicks(firstPick ? [firstPick] : []);
                        setTradePartnerFuture1st(false);
                        setTradePartnerFuture2nd(false);
                        setTradeFeedback(null);
                      }}
                      className="min-h-[40px] sm:min-h-[32px] px-2.5 py-1.5 text-base sm:text-xs font-bold text-slate-900 bg-white border border-slate-200 rounded-lg w-full sm:w-auto"
                    >
                      {unpickedTeams
                        .filter((t) => t.abbr !== tradeUserTeamSlot.abbr)
                        .map((t) => (
                          <option key={t.abbr} value={t.abbr}>
                            {t.team} (#{t.pick})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="text-xs text-slate-600">
                    Need: {tradePartnerTeamSlot.primaryNeed}
                  </div>

                  <div className="space-y-1.5 pt-1">
                    {partnerOwnedRemainingPicks.map((p) => {
                      const active = tradePartnerPicks.includes(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            setTradeFeedback(null);
                            setTradePartnerPicks((prev) =>
                              prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
                            );
                          }}
                          className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span>2027 Pick #{p}</span>
                          <span className="font-mono-data">{getPickValue(p).toLocaleString()} pts</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        setTradeFeedback(null);
                        setTradePartnerFuture1st((v) => !v);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        tradePartnerFuture1st
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>2028 1st Round Pick</span>
                      <span className="font-mono-data">
                        {getFutureFirstValue(tradePartnerTeamSlot.pick).toLocaleString()} pts
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setTradeFeedback(null);
                        setTradePartnerFuture2nd((v) => !v);
                      }}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        tradePartnerFuture2nd
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>2028 2nd Round Pick</span>
                      <span className="font-mono-data">{getFutureSecondValue()} pts</span>
                    </button>
                  </div>
                </div>
              </div>

              {tradeEval && (
                <div className="border border-slate-200 rounded-xl p-3.5 sm:p-4 bg-white space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-mono-data font-bold text-slate-900">
                      {tradeUserTeamSlot.abbr}: {tradeEval.userPoints.toLocaleString()} pts
                    </div>
                    <div className="font-bold text-slate-700">
                      {tradeEval.verdictLabel} ({tradeEval.acceptanceChance}%)
                    </div>
                    <div className="font-mono-data font-bold text-slate-900">
                      {tradePartnerTeamSlot.abbr}: {tradeEval.partnerPoints.toLocaleString()} pts
                    </div>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        tradeEval.accepted
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                          : tradeEval.acceptanceChance >= 45
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                      }`}
                      style={{ width: `${tradeEval.acceptanceChance}%` }}
                    />
                  </div>
                  {tradeFeedback && (
                    <div className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      {tradeFeedback}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setTradeOpen(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!tradeEval || tradeEval.userPoints === 0 || tradeEval.partnerPoints === 0}
                onClick={handleSubmitCustomTrade}
                className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-blue-700 disabled:opacity-40 rounded-xl transition-colors cursor-pointer disabled:cursor-default"
              >
                Offer Trade
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pick Grade Bottom Sheet (Mobile) / Centered Modal (Desktop) */}
      {gradeModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={() => setGradeModal(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pick-grade-title"
        >
          <div
            className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl border border-slate-200 max-h-[90dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="absolute inset-x-0 top-0 h-36 pointer-events-none"
              aria-hidden="true"
              style={{
                background: `linear-gradient(100deg, ${gradeModal.slot.color}42 0%, ${gradeModal.slot.color}20 55%, ${gradeModal.slot.secondaryColor}2c 100%)`,
                maskImage:
                  'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.4) 50%, transparent 100%)',
                WebkitMaskImage:
                  'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.4) 50%, transparent 100%)',
              }}
            />
            <div
              className="absolute inset-x-0 top-0 h-1.5 pointer-events-none"
              aria-hidden="true"
              style={{
                background: `linear-gradient(90deg, ${gradeModal.slot.color} 0%, ${gradeModal.slot.secondaryColor} 100%)`,
              }}
            />

            <div className="sm:hidden pt-3 pb-0.5 relative z-10 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-slate-400/40" aria-hidden="true" />
            </div>

            <div className="relative z-10 px-5 sm:px-6 pt-3 sm:pt-5 pb-3.5 sm:pb-4 flex items-center justify-between gap-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <NbaTeamBadge slot={gradeModal.slot} size="md" />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold tracking-wider text-slate-600 uppercase truncate">
                    Pick #{gradeModal.slot.pick} · Draft Grade
                    {gradeModal.slot.originalAbbr
                      ? ` · From ${gradeModal.slot.originalAbbr}`
                      : ''}
                  </div>
                  <h3
                    id="pick-grade-title"
                    className="font-display text-lg sm:text-2xl font-extrabold tracking-tight text-slate-950 leading-tight truncate"
                  >
                    {gradeModal.slot.team}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setGradeModal(null)}
                aria-label="Close pick grade"
                className="w-11 h-11 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-900/5 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative z-10 p-5 sm:p-6 overflow-y-auto flex-1">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerPortrait prospect={gradeModal.prospect} variant="circle" size="md" />
                  <div className="min-w-0">
                    <div className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                      {gradeModal.prospect.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5 truncate">
                      <TeamLogo
                        abbr={gradeModal.prospect.schoolAbbr}
                        school={gradeModal.prospect.school}
                        src={gradeModal.prospect.logoUrl}
                        size="xs"
                      />
                      <span className="truncate">
                        {gradeModal.prospect.school} · {gradeModal.prospect.position} ·{' '}
                        {gradeModal.prospect.metrics.heightDisplay}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-700 mt-1">
                      {gradeModal.grade.verdict}
                    </div>
                  </div>
                </div>

                <div
                  className={`shrink-0 w-18 h-18 sm:w-20 sm:h-20 rounded-xl border flex flex-col items-center justify-center shadow-xs ${gradeModal.grade.toneClass}`}
                >
                  <span className="font-display text-3xl sm:text-4xl font-extrabold leading-none">
                    {gradeModal.grade.letter}
                  </span>
                  <span className="font-mono-data text-[11px] font-bold mt-1 opacity-80">
                    {gradeModal.grade.score}/100
                  </span>
                </div>
              </div>

              <div className="py-4 space-y-2.5 border-b border-slate-100">
                {[
                  {
                    label: `Team Fit · ${gradeModal.grade.fitLabel}`,
                    score: gradeModal.grade.fitScore,
                    barClass: 'bg-gradient-to-r from-blue-600 to-indigo-500',
                  },
                  {
                    label: `Draft Value · ${gradeModal.grade.valueLabel}`,
                    score: gradeModal.grade.valueScore,
                    barClass: 'bg-gradient-to-r from-emerald-600 to-teal-500',
                  },
                  {
                    label: 'Talent & Upside',
                    score: gradeModal.grade.talentScore,
                    barClass: 'bg-gradient-to-r from-slate-800 to-slate-600',
                  },
                ].map((metric) => (
                  <div key={metric.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">{metric.label}</span>
                      <span className="font-mono-data font-bold text-slate-900">
                        {metric.score}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${metric.barClass}`}
                        style={{ width: `${metric.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-4 space-y-2.5">
                {gradeModal.slot.teamGaps.length > 0 && (
                  <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                    <span className="font-bold text-slate-800">
                      {gradeModal.slot.abbr} Roster Gap:
                    </span>{' '}
                    {gradeModal.slot.teamGaps[0]}
                  </div>
                )}
                <div className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  Scouting Analysis
                </div>
                <ul className="space-y-1.5">
                  {gradeModal.grade.reasons.map((reason) => (
                    <li
                      key={reason}
                      className="flex items-start gap-2 text-xs sm:text-sm text-slate-700 leading-snug"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="relative z-10 px-5 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const id = gradeModal.prospect.id;
                  setGradeModal(null);
                  onOpenProfile(id);
                }}
                className="min-h-[42px] text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                View Full Scouting Profile
              </button>

              <button
                type="button"
                onClick={() => setGradeModal(null)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-slate-900 to-slate-800 hover:from-slate-800 hover:to-slate-700 rounded-xl transition-all cursor-pointer"
              >
                {onTheClock ? `Next: ${onTheClock.abbr} (#${onTheClock.pick})` : 'View Draft Board'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screenshot-Ready Draft Board Modal */}
      {screenshotOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-start sm:justify-center bg-slate-950/75 backdrop-blur-xs p-2.5 sm:p-6 overflow-y-auto"
          onClick={() => setScreenshotOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="screenshot-board-title"
        >
          <div
            className="w-full max-w-4xl flex items-center justify-between gap-2 mb-2.5 text-white shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs text-slate-300 font-medium truncate">
              Clean lottery board ready to screenshot
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyBoardText}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded-xl sm:rounded-lg transition-colors cursor-pointer"
              >
                {copiedBoard ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Text
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setScreenshotOpen(false)}
                aria-label="Close screenshot board"
                className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 rounded-xl sm:rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Close
              </button>
            </div>
          </div>

          <div
            className="w-full max-w-4xl bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative px-4 sm:px-6 py-3.5 sm:py-4 bg-gradient-to-r from-[#141f2e] via-[#182940] to-[#1e3a5f] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-base sm:text-lg font-extrabold tracking-tight">
                    prospect<span className="text-blue-400">guru</span>
                  </span>
                  <span aria-hidden="true" className="text-slate-500">
                    ·
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-blue-300">
                    2027 NBA Lottery Mock Draft
                  </span>
                </div>
                <h2
                  id="screenshot-board-title"
                  className="font-display text-xl sm:text-[26px] font-extrabold tracking-tight leading-tight mt-0.5"
                >
                  Official Draft Board
                </h2>
              </div>

              <div className="flex items-center gap-5 shrink-0">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                    Picks Logged
                  </div>
                  <div className="font-mono-data text-sm sm:text-base font-bold text-white">
                    {selections.length} / {slots.length}
                  </div>
                </div>
                {draftSummary && (
                  <>
                    <div className="w-px h-7 bg-white/15" aria-hidden="true" />
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                        Class Grade
                      </div>
                      <div className="font-mono-data text-sm sm:text-base font-bold text-emerald-300">
                        {draftSummary.letter} ({draftSummary.score})
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
              {[slots.slice(0, 7), slots.slice(7, 14)].map((colSlots, colIdx) => (
                <div key={colIdx} className="divide-y divide-slate-100">
                  {colSlots.map((slot) => {
                    const sel = selections.find((s) => s.pick === slot.pick);
                    const prospect = sel
                      ? prospects.find((p) => p.id === sel.prospectId)
                      : null;
                    const pGrade = pickGrades.get(slot.pick);

                    return (
                      <div
                        key={slot.pick}
                        className="px-3.5 sm:px-4 py-2 sm:py-2.5 flex items-center gap-2 sm:gap-2.5"
                        style={{
                          background: `linear-gradient(90deg, ${slot.color}12 0%, transparent 55%)`,
                        }}
                      >
                        <span className="font-mono-data text-xs font-extrabold text-slate-500 w-5 text-center shrink-0">
                          {slot.pick}
                        </span>

                        <NbaTeamBadge slot={slot} size="sm" />

                        {prospect ? (
                          <>
                            <PlayerPortrait
                              prospect={prospect}
                              variant="circle"
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs sm:text-sm font-bold text-slate-900 truncate leading-tight">
                                {prospect.name}
                              </div>
                              <div className="flex items-center gap-1 text-[11px] text-slate-500 truncate mt-0.5">
                                <TeamLogo
                                  abbr={prospect.schoolAbbr}
                                  school={prospect.school}
                                  src={prospect.logoUrl}
                                  size="xs"
                                />
                                <span className="truncate">
                                  {slot.originalAbbr ? `From ${slot.originalAbbr} · ` : ''}
                                  {prospect.school} · {prospect.position} ·{' '}
                                  {prospect.metrics.heightDisplay}
                                </span>
                              </div>
                            </div>
                            {pGrade && (
                              <span
                                className={`px-2 py-0.5 rounded-md border font-mono-data text-[11px] font-extrabold shrink-0 ${pGrade.toneClass}`}
                              >
                                {pGrade.letter}
                              </span>
                            )}
                          </>
                        ) : (
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-800 truncate">
                              {slot.team}
                              {slot.originalAbbr ? ` (From ${slot.originalAbbr})` : ''}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              Need: {slot.primaryNeed}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold text-slate-700">
                prospectguru · 2026/27 CBB &amp; 2027 NBA Draft Index
              </span>
              <span className="font-mono-data">Lottery Picks 1 to 14</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
