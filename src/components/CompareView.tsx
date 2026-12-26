import { useMemo, useState } from 'react';
import { ArrowLeftRight, Plus, X } from 'lucide-react';
import type { Prospect } from '../types';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import {
  getDraftGrade,
  getEvaluationAttributes,
  getPositionLabel,
  getScoreBreakdown,
} from '../utils/grades';

interface CompareViewProps {
  prospects: Prospect[];
  compareIds: string[];
  onSetCompareSlot: (slotIndex: number, prospectId: string) => void;
  onRemoveCompare: (prospectId: string) => void;
  onOpenProfile: (id: string) => void;
}

type MatrixTab = 'evaluation' | 'combine' | 'stats';

interface AttributeRow {
  label: string;
  getValue: (p: Prospect) => string;
  getNumeric?: (p: Prospect) => number;
  lowerIsBetter?: boolean;
  scaleMax?: number;
}

const EVAL_ROWS: AttributeRow[] = [
  {
    label: 'Scoring',
    getValue: (p) => String(getEvaluationAttributes(p).scoring),
    getNumeric: (p) => getEvaluationAttributes(p).scoring,
    scaleMax: 100,
  },
  {
    label: 'Defense',
    getValue: (p) => String(getEvaluationAttributes(p).defense),
    getNumeric: (p) => getEvaluationAttributes(p).defense,
    scaleMax: 100,
  },
  {
    label: 'Athleticism',
    getValue: (p) => String(getEvaluationAttributes(p).athleticism),
    getNumeric: (p) => getEvaluationAttributes(p).athleticism,
    scaleMax: 100,
  },
  {
    label: 'Shooting',
    getValue: (p) => String(getEvaluationAttributes(p).shooting),
    getNumeric: (p) => getEvaluationAttributes(p).shooting,
    scaleMax: 100,
  },
  {
    label: 'Potential',
    getValue: (p) => String(getEvaluationAttributes(p).potential),
    getNumeric: (p) => getEvaluationAttributes(p).potential,
    scaleMax: 100,
  },
  {
    label: 'Playmaking',
    getValue: (p) => String(getEvaluationAttributes(p).playmaking),
    getNumeric: (p) => getEvaluationAttributes(p).playmaking,
    scaleMax: 100,
  },
  {
    label: 'Draft Score',
    getValue: (p) => p.compositeRating.toFixed(1),
    getNumeric: (p) => p.compositeRating,
    scaleMax: 100,
  },
];

const COMBINE_ROWS: AttributeRow[] = [
  {
    label: 'Height',
    getValue: (p) => p.metrics.heightDisplay,
    getNumeric: (p) => p.metrics.heightInches,
    scaleMax: 88,
  },
  {
    label: 'Weight',
    getValue: (p) => `${p.metrics.weightLbs} lbs`,
    getNumeric: (p) => p.metrics.weightLbs,
    scaleMax: 280,
  },
  {
    label: 'Wingspan',
    getValue: (p) => p.metrics.wingspanDisplay,
    getNumeric: (p) => p.metrics.wingspanInches,
    scaleMax: 92,
  },
  {
    label: 'Standing Reach',
    getValue: (p) => p.metrics.standingReachDisplay,
    getNumeric: (p) => p.metrics.standingReachInches,
    scaleMax: 118,
  },
  {
    label: 'Max Vertical',
    getValue: (p) => `${p.metrics.maxVerticalInches.toFixed(1)}"`,
    getNumeric: (p) => p.metrics.maxVerticalInches,
    scaleMax: 46,
  },
  {
    label: 'Lane Agility',
    getValue: (p) => `${p.metrics.laneAgilitySeconds.toFixed(2)}s`,
    getNumeric: (p) => p.metrics.laneAgilitySeconds,
    lowerIsBetter: true,
  },
  {
    label: '3/4 Sprint',
    getValue: (p) => `${p.metrics.threeQuarterSprintSeconds.toFixed(2)}s`,
    getNumeric: (p) => p.metrics.threeQuarterSprintSeconds,
    lowerIsBetter: true,
  },
];

const STATS_ROWS: AttributeRow[] = [
  {
    label: 'Draft Rank',
    getValue: (p) => `#${p.draftRank}`,
    getNumeric: (p) => p.draftRank,
    lowerIsBetter: true,
  },
  {
    label: 'Production',
    getValue: (p) => getScoreBreakdown(p).production.toFixed(1),
    getNumeric: (p) => getScoreBreakdown(p).production,
    scaleMax: 100,
  },
  { label: 'Shooting Splits', getValue: (p) => p.shootingSplits },
  {
    label: 'NIL Value',
    getValue: (p) => p.nilDisplay,
    getNumeric: (p) => p.nilValuationMillions,
  },
  { label: 'NBA Role', getValue: (p) => p.nbaRole },
  { label: 'NBA Comp', getValue: (p) => p.nbaComp },
];

function gradeAccentClass(letter: string): string {
  if (letter.startsWith('A')) return 'text-emerald-600';
  if (letter.startsWith('B')) return 'text-blue-600';
  if (letter.startsWith('C')) return 'text-amber-600';
  return 'text-slate-700';
}

export function CompareView({
  prospects,
  compareIds,
  onSetCompareSlot,
  onRemoveCompare,
  onOpenProfile,
}: CompareViewProps) {
  const [matrixTab, setMatrixTab] = useState<MatrixTab>('evaluation');
  const [showThirdSlot, setShowThirdSlot] = useState(() => Boolean(compareIds[2]));

  const slotCount = showThirdSlot ? 3 : 2;
  const slots = showThirdSlot ? [0, 1, 2] : [0, 1];

  const selected = slots.map((idx) =>
    compareIds[idx] ? prospects.find((p) => p.id === compareIds[idx]) ?? null : null
  );
  const activeProspects = selected.filter((p): p is Prospect => p !== null);

  const alphabeticalProspects = useMemo(
    () => [...prospects].sort((a, b) => a.name.localeCompare(b.name)),
    [prospects]
  );

  // Build quick curated presets from the live dataset
  const topPresets = useMemo(() => {
    const byRank = [...prospects].sort((a, b) => a.draftRank - b.draftRank);
    const wings = byRank.filter((p) => p.position === 'SF' || p.position === 'SG');
    const guards = byRank.filter((p) => p.position === 'PG' || p.position === 'SG');
    const bigs = byRank.filter((p) => p.position === 'PF' || p.position === 'C');

    return [
      {
        label: '#1 vs #2 Overall',
        ids: byRank.slice(0, 2).map((p) => p.id),
      },
      {
        label: 'Top Wings',
        ids: wings.slice(0, 2).map((p) => p.id),
      },
      {
        label: 'Top Guards',
        ids: guards.slice(0, 2).map((p) => p.id),
      },
      {
        label: 'Top Frontcourt',
        ids: bigs.slice(0, 2).map((p) => p.id),
      },
    ].filter((preset) => preset.ids.length === 2);
  }, [prospects]);

  const applyPreset = (ids: string[]) => {
    setShowThirdSlot(false);
    if (ids[0]) onSetCompareSlot(0, ids[0]);
    if (ids[1]) onSetCompareSlot(1, ids[1]);
  };

  const handleSwapTwo = () => {
    if (!selected[0] || !selected[1]) return;
    const firstId = selected[0].id;
    const secondId = selected[1].id;
    onSetCompareSlot(0, secondId);
    onSetCompareSlot(1, firstId);
  };

  const rows =
    matrixTab === 'combine'
      ? COMBINE_ROWS
      : matrixTab === 'stats'
        ? STATS_ROWS
        : EVAL_ROWS;

  // Compute Edge Summary for 2-player view
  const edgeSummary = useMemo(() => {
    if (activeProspects.length !== 2) return null;
    const [a, b] = activeProspects;
    let aWins = 0;
    let bWins = 0;
    const aEdges: string[] = [];
    const bEdges: string[] = [];

    for (const row of EVAL_ROWS.slice(0, 6)) {
      if (!row.getNumeric) continue;
      const valA = row.getNumeric(a);
      const valB = row.getNumeric(b);
      if (valA > valB) {
        aWins++;
        aEdges.push(row.label);
      } else if (valB > valA) {
        bWins++;
        bEdges.push(row.label);
      }
    }

    if (aWins === bWins) {
      return `Deadlocked at ${aWins} categories each across core evaluation scores.`;
    }
    const leader = aWins > bWins ? a : b;
    const trailer = aWins > bWins ? b : a;
    const leaderCount = Math.max(aWins, bWins);
    const trailerCount = Math.min(aWins, bWins);
    const trailerEdges = aWins > bWins ? bEdges : aEdges;
    const trailerNote =
      trailerEdges.length > 0
        ? ` · ${trailer.name.split(' ').slice(-1)[0]} holds edge in ${trailerEdges.slice(0, 2).join(' and ')}`
        : '';

    return `${leader.name} leads ${leaderCount} to ${trailerCount} in core evaluation grades${trailerNote}`;
  }, [activeProspects]);

  const leftColor = selected[0]?.teamPrimary ?? '#2563eb';
  const rightColor = selected[1]?.teamPrimary ?? '#059669';

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-6 sm:py-8">
      {/* Header & Quick Matchup Presets */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Player Comparison
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Select any two prospects to compare grades, scouting attributes, and combine measurements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {topPresets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset.ids)}
              className="min-h-[38px] sm:min-h-[34px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {preset.label}
            </button>
          ))}

          {!showThirdSlot ? (
            <button
              type="button"
              onClick={() => setShowThirdSlot(true)}
              className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-[34px] px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              3rd Slot
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (selected[2]) onRemoveCompare(selected[2].id);
                setShowThirdSlot(false);
              }}
              className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-[34px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              2 Players
            </button>
          )}
        </div>
      </div>

      {/* Unified Light Matchup Card Blending Seamlessly With prospectguru UI */}
      <section className="relative mt-6 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        {/* Soft fading team-color header wash matching ProspectProfile */}
        <div
          className="absolute inset-x-0 top-0 h-56 pointer-events-none"
          aria-hidden="true"
          style={{
            background: `linear-gradient(95deg, ${leftColor}28 0%, #f8fafc 50%, ${rightColor}28 100%)`,
            maskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.4) 55%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.4) 55%, transparent 100%)',
          }}
        />
        <div
          className="absolute inset-x-0 top-0 h-1.5 pointer-events-none"
          aria-hidden="true"
          style={{
            background: `linear-gradient(90deg, ${leftColor} 0%, ${leftColor}bb 42%, ${rightColor}bb 58%, ${rightColor} 100%)`,
            opacity: 0.85,
          }}
        />

        {/* Top Card Bar: Context + Swap Action */}
        <div className="relative z-10 px-4 sm:px-7 pt-5 pb-3 border-b border-slate-200/80 flex items-center justify-between gap-3">
          <span className="text-xs sm:text-sm font-semibold text-slate-600">
            Player comparison · 2026/27 Evaluation
          </span>

          {selected[0] && selected[1] && !showThirdSlot && (
            <button
              type="button"
              onClick={handleSwapTwo}
              className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 py-1 text-xs font-semibold text-slate-700 bg-white/90 hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer shadow-2xs"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Swap
            </button>
          )}
        </div>

        {/* Prospect Selector & Hero Grade Columns (2 cols even on mobile for true side-by-side comparison) */}
        <div
          className={`relative z-10 grid ${
            slotCount === 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-2'
          } divide-y md:divide-y-0 md:divide-x divide-slate-200`}
        >
          {slots.map((slotIdx) => {
            const current = selected[slotIdx];
            const grade = current ? getDraftGrade(current.compositeRating) : null;

            return (
              <div key={slotIdx} className="p-4 sm:p-7 flex flex-col gap-4 min-w-0">
                <div className="flex items-center gap-2">
                  <select
                    id={`compare-slot-${slotIdx}`}
                    aria-label={`Select Prospect ${slotIdx + 1}`}
                    value={current?.id ?? ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        onSetCompareSlot(slotIdx, e.target.value);
                      } else if (current) {
                        onRemoveCompare(current.id);
                      }
                    }}
                    className="w-full min-h-[42px] sm:min-h-[36px] px-3 py-1.5 text-base sm:text-xs font-semibold text-slate-900 bg-white/95 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 truncate shadow-2xs cursor-pointer"
                  >
                    <option value="">Select prospect...</option>
                    {alphabeticalProspects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.school} · {p.position})
                      </option>
                    ))}
                  </select>
                </div>

                {current && grade ? (
                  <button
                    type="button"
                    onClick={() => onOpenProfile(current.id)}
                    className="text-left group cursor-pointer space-y-3 min-w-0"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3.5">
                      <PlayerPortrait prospect={current} variant="circle" size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="font-display text-base sm:text-2xl font-extrabold text-slate-900 group-hover:text-blue-600 transition-colors leading-tight truncate">
                          {current.name}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-600 mt-0.5 truncate">
                          <TeamLogo
                            abbr={current.schoolAbbr}
                            school={current.school}
                            src={current.logoUrl}
                            size="xs"
                          />
                          <span className="truncate">
                            {current.metrics.heightDisplay}&quot; {getPositionLabel(current.position)}
                          </span>
                        </div>
                        <div className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                          {current.school} · Proj #{current.draftRank}
                        </div>
                      </div>
                    </div>

                    {/* Big Bold Grade matching screenshot */}
                    <div className="flex items-baseline gap-2.5 pt-0.5">
                      <span
                        className={`font-display text-3xl sm:text-5xl font-extrabold leading-none ${gradeAccentClass(
                          grade.letter
                        )}`}
                      >
                        {grade.letter}
                      </span>
                      <span className="font-mono-data text-xs sm:text-sm font-semibold text-slate-500">
                        {current.compositeRating.toFixed(1)} Score
                      </span>
                    </div>
                  </button>
                ) : (
                  <div className="py-6 text-xs text-slate-500">
                    Choose a prospect above to compare attributes.
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Unified Attribute Matrix Section */}
        {activeProspects.length >= 2 && (
          <div className="relative z-10 border-t border-slate-200">
            {/* Sub-view Switcher */}
            <div className="px-4 sm:px-7 py-3.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                {(
                  [
                    { id: 'evaluation', label: 'Core Grades' },
                    { id: 'combine', label: 'Combine' },
                    { id: 'stats', label: 'Stats & Role' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMatrixTab(t.id)}
                    className={`min-h-[36px] sm:min-h-[30px] px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      matrixTab === t.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-medium text-slate-500 hidden sm:inline">
                Category leader highlighted in emerald
              </span>
            </div>

            {/* Clean Table Header */}
            <div className="px-4 sm:px-7 py-2.5 bg-slate-50/50 grid grid-cols-12 items-center gap-2 border-b border-slate-200 text-xs sm:text-sm font-bold text-slate-700">
              <div className={activeProspects.length === 3 ? 'col-span-3' : 'col-span-6'}>
                Attribute
              </div>
              {activeProspects.map((p) => (
                <div key={p.id} className="col-span-3 text-right truncate text-slate-900">
                  {p.name.split(' ').slice(-1)[0]}
                </div>
              ))}
            </div>

            {/* Attribute Rows */}
            <div className="divide-y divide-slate-100">
              {rows.map((row) => {
                let bestVal: number | null = null;
                if (row.getNumeric) {
                  const nums = activeProspects.map((p) => row.getNumeric!(p));
                  bestVal = row.lowerIsBetter ? Math.min(...nums) : Math.max(...nums);
                }

                return (
                  <div
                    key={row.label}
                    className="px-4 sm:px-7 py-3.5 grid grid-cols-12 items-center gap-2 hover:bg-slate-50/80 transition-colors"
                  >
                    <div
                      className={
                        activeProspects.length === 3
                          ? 'col-span-3 text-xs sm:text-sm font-medium text-slate-700'
                          : 'col-span-6 text-xs sm:text-[15px] font-medium text-slate-800'
                      }
                    >
                      <div>{row.label}</div>
                      {/* Subtle 2-way proportion bar on Evaluation tab */}
                      {activeProspects.length === 2 &&
                        row.getNumeric &&
                        row.scaleMax &&
                        !row.lowerIsBetter && (
                          <div className="hidden sm:flex items-center gap-1.5 mt-1.5 max-w-[180px]">
                            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden flex justify-end">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    (row.getNumeric(activeProspects[0]) / row.scaleMax) * 100
                                  )}%`,
                                  backgroundColor:
                                    row.getNumeric(activeProspects[0]) >=
                                    row.getNumeric(activeProspects[1])
                                      ? '#059669'
                                      : '#cbd5e1',
                                }}
                              />
                            </div>
                            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    (row.getNumeric(activeProspects[1]) / row.scaleMax) * 100
                                  )}%`,
                                  backgroundColor:
                                    row.getNumeric(activeProspects[1]) >=
                                    row.getNumeric(activeProspects[0])
                                      ? '#059669'
                                      : '#cbd5e1',
                                }}
                              />
                            </div>
                          </div>
                        )}
                    </div>

                    {activeProspects.map((p) => {
                      const isBest =
                        row.getNumeric &&
                        bestVal !== null &&
                        row.getNumeric(p) === bestVal &&
                        activeProspects.some((other) => row.getNumeric!(other) !== bestVal);

                      return (
                        <div
                          key={p.id}
                          className={`col-span-3 text-right font-mono-data tabular-nums truncate ${
                            row.getNumeric
                              ? 'text-sm sm:text-base'
                              : 'text-xs sm:text-sm'
                          } ${
                            isBest
                              ? 'font-extrabold text-emerald-700'
                              : 'font-semibold text-slate-600'
                          }`}
                        >
                          {row.getValue(p)}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Footer Verdict & Profile Links */}
            <div className="px-4 sm:px-7 py-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-600">
              <span className="font-medium">{edgeSummary ?? 'Comparing selected prospects side by side.'}</span>
              <div className="flex items-center gap-4 shrink-0">
                {activeProspects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onOpenProfile(p.id)}
                    className="text-blue-600 hover:text-blue-700 font-semibold whitespace-nowrap cursor-pointer"
                  >
                    {p.name.split(' ').slice(-1)[0]} Profile
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
