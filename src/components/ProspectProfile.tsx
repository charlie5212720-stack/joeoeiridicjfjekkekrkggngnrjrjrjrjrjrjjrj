import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Check,
  GitCompare,
  Plus,
  Minus,
} from 'lucide-react';
import type { Prospect } from '../types';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import { getDraftGrade } from '../utils/grades';
import {
  buildCbbDistributionIndex,
  formatOrdinal,
  getCbbPercentileFromIndex,
  getNbaPercentile,
  getPercentileTone,
  type AthleticMetricKey,
} from '../utils/percentiles';

type ProfileTab = 'overview' | 'combine' | 'scouting' | 'projections';

interface ProspectProfileProps {
  prospect: Prospect;
  allProspects: Prospect[];
  isOnBoard: boolean;
  isComparing: boolean;
  onBack: () => void;
  backLabel?: string;
  onToggleBoard: (id: string) => void;
  onToggleCompare: (id: string) => void;
  onOpenMockDraft: () => void;
}

const TABS: { id: ProfileTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'combine', label: 'Combine' },
  { id: 'scouting', label: 'Scouting' },
  { id: 'projections', label: 'Projections' },
];

function StockSparkline({ trend }: { trend: Prospect['stockTrend'] }) {
  const width = 520;
  const height = 160;
  const padX = 36;
  const padTop = 24;
  const padBottom = 34;

  const ranks = trend.map((d) => d.rank);
  const minRank = Math.max(1, Math.min(...ranks) - 1);
  const maxRank = Math.max(...ranks) + 2;
  const span = Math.max(1, maxRank - minRank);

  const coords = trend.map((d, i) => {
    const x = padX + (i / Math.max(1, trend.length - 1)) * (width - padX * 2);
    // Lower rank number (#1) sits higher visually
    const y = padTop + ((d.rank - minRank) / span) * (height - padTop - padBottom);
    return { x, y, ...d };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
    height - padBottom
  ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - padBottom).toFixed(1)} Z`;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto max-h-[190px]"
        role="img"
        aria-label="Draft rank progression over the last six months"
      >
        <defs>
          <linearGradient id="stockAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Subtle horizontal guides */}
        {[0, 0.5, 1].map((t) => {
          const y = padTop + t * (height - padTop - padBottom);
          const rankVal = Math.round(minRank + t * span);
          return (
            <g key={t}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={padX - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[11px]"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                #{rankVal}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#stockAreaGrad)" />
        <path
          d={linePath}
          fill="none"
          stroke="#2563eb"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {coords.map((c) => (
          <g key={c.month}>
            <circle cx={c.x} cy={c.y} r="4.5" fill="#ffffff" stroke="#2563eb" strokeWidth="2.5" />
            <text
              x={c.x}
              y={c.y - 10}
              textAnchor="middle"
              className="fill-slate-800 text-[11px] font-semibold"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              #{c.rank}
            </text>
            <text
              x={c.x}
              y={height - 10}
              textAnchor="middle"
              className="fill-slate-500 text-[11px]"
            >
              {c.month}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function ProspectProfile({
  prospect,
  allProspects,
  isOnBoard,
  isComparing,
  onBack,
  backLabel = 'Prospects',
  onToggleBoard,
  onToggleCompare,
  onOpenMockDraft,
}: ProspectProfileProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const draftGrade = getDraftGrade(prospect.compositeRating);

  const cbbIndex = useMemo(() => buildCbbDistributionIndex(allProspects), [allProspects]);

  useEffect(() => {
    setActiveTab('overview');
  }, [prospect.id]);

  const metricSpecs: {
    key: AthleticMetricKey;
    label: string;
    value: string;
    benchmark: string;
    showOnOverview?: boolean;
  }[] = [
    { key: 'wingspanInches', label: 'Wingspan', value: prospect.metrics.wingspanDisplay, benchmark: "6'10.6 NBA avg", showOnOverview: true },
    { key: 'standingReachInches', label: 'Standing Reach', value: prospect.metrics.standingReachDisplay, benchmark: "8'9.5 NBA avg", showOnOverview: true },
    { key: 'maxVerticalInches', label: 'Max Vertical', value: `${prospect.metrics.maxVerticalInches.toFixed(1)}"`, benchmark: '35.8" NBA avg', showOnOverview: true },
    { key: 'standingVerticalInches', label: 'Standing Vertical', value: `${prospect.metrics.standingVerticalInches.toFixed(1)}"`, benchmark: '29.8" NBA avg' },
    { key: 'laneAgilitySeconds', label: 'Lane Agility', value: `${prospect.metrics.laneAgilitySeconds.toFixed(2)}s`, benchmark: '11.05s NBA avg', showOnOverview: true },
    { key: 'threeQuarterSprintSeconds', label: '3/4 Court Sprint', value: `${prospect.metrics.threeQuarterSprintSeconds.toFixed(2)}s`, benchmark: '3.21s NBA avg', showOnOverview: true },
    { key: 'handSizeInches', label: 'Hand Size', value: `${prospect.metrics.handSizeInches.toFixed(2)}"`, benchmark: '9.25" NBA avg' },
  ];

  const combineRows = metricSpecs.map((spec) => {
    const raw = prospect.metrics[spec.key];
    const cbbPct = getCbbPercentileFromIndex(cbbIndex, spec.key, raw);
    const nbaPct = getNbaPercentile(spec.key, raw);
    return { ...spec, cbbPct, nbaPct };
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Sub-header row: Back + Updated date + Underlined Tabs (On3 profile rhythm) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-0 mb-6">
        <div className="flex items-center gap-4 pb-3 sm:pb-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            {backLabel}
          </button>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
            Updated {prospect.updatedDate}
          </span>
        </div>

        <nav
          aria-label="Profile sections"
          className="flex items-center gap-5 sm:gap-7 overflow-x-auto"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative pb-3 text-xs sm:text-sm font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 bottom-0 h-0.5 bg-slate-900 transition-opacity ${
                    active ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Profile Header Card */}
      <section className="relative bg-white border border-slate-200 rounded-2xl overflow-hidden mb-6 shadow-xs">
        {/* Seamless fading team banner gradient */}
        <div
          className="absolute inset-x-0 top-0 h-44 sm:h-48 pointer-events-none"
          aria-hidden="true"
          style={{
            background: `linear-gradient(100deg, ${prospect.teamPrimary}52 0%, ${prospect.teamPrimary}26 52%, ${prospect.teamSecondary}32 100%)`,
            maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 42%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 42%, transparent 100%)',
          }}
        />
        <div
          className="absolute inset-x-0 top-0 h-1.5 pointer-events-none"
          aria-hidden="true"
          style={{
            background: `linear-gradient(90deg, ${prospect.teamPrimary} 0%, ${prospect.teamPrimary}cc 55%, ${prospect.teamSecondary}aa 100%)`,
            opacity: 0.85,
          }}
        />
        <div
          className="absolute inset-x-0 top-0 h-32 pointer-events-none"
          aria-hidden="true"
          style={{
            background: `radial-gradient(ellipse 58% 100% at 88% 0%, ${prospect.teamSecondary}2e 0%, transparent 72%)`,
          }}
        />

        {/* Identity Row */}
        <div className="relative z-10 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7">
          <PlayerPortrait prospect={prospect} variant="square" size="xl" />

          <div className="flex-1 min-w-0">
            {/* Inline school & conference eyebrow */}
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <TeamLogo
                abbr={prospect.schoolAbbr}
                school={prospect.school}
                src={prospect.logoUrl}
                size="sm"
              />
              <span className="text-xs sm:text-sm font-bold text-slate-900">
                {prospect.school}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-xs font-medium text-slate-500">
                {prospect.conference} · {prospect.statusNote}
              </span>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-slate-900 tracking-tight leading-[1.05]">
                  {prospect.name}
                </h1>
                <p className="text-sm text-slate-600 mt-1.5">
                  {prospect.hometown}
                  <span aria-hidden="true" className="mx-2 text-slate-300">
                    ·
                  </span>
                  {prospect.highSchool}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleCompare(prospect.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isComparing
                      ? 'bg-blue-50 border-blue-200 text-blue-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  {isComparing ? 'Comparing' : 'Compare'}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleBoard(prospect.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isOnBoard
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {isOnBoard ? (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      On Big Board
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-3.5 h-3.5" />
                      Add to Board
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Clean unboxed draft grade line */}
            <div className="flex flex-wrap items-center gap-3 mt-4 pt-4 border-t border-slate-200/70">
              <span className="font-display text-xl font-extrabold text-slate-900 leading-none">
                Grade {draftGrade.letter}
              </span>
              <span className="font-mono-data text-sm font-semibold text-slate-600">
                {prospect.compositeRating.toFixed(1)}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-xs sm:text-sm font-mono-data text-slate-600">
                #{prospect.nationalRank} NATL · #{prospect.positionRank} POS · #{prospect.stateRank} ST
              </span>
            </div>
          </div>
        </div>

        {/* 4-Cell Segmented Measurables Bar (directly matching screenshot 1) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-slate-200">
          <div className="px-5 py-3.5 border-b sm:border-b-0 border-r border-slate-200">
            <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              Jersey
            </div>
            <div className="font-mono-data text-lg font-bold text-slate-900 mt-0.5">
              {prospect.jersey}
            </div>
          </div>
          <div className="px-5 py-3.5 border-b sm:border-b-0 sm:border-r border-slate-200">
            <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              Pos
            </div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {prospect.position}
            </div>
          </div>
          <div className="px-5 py-3.5 border-r border-slate-200">
            <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              HT / WT
            </div>
            <div className="font-mono-data text-lg font-bold text-slate-900 mt-0.5">
              {prospect.metrics.heightDisplay} / {prospect.metrics.weightLbs}
            </div>
          </div>
          <div className="px-5 py-3.5 bg-slate-100">
            <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              Class
            </div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {prospect.classYear}
            </div>
          </div>
        </div>

        {/* Emerald Valuation & Draft Grade Strip */}
        <div className="px-5 sm:px-6 py-3.5 bg-emerald-50/80 border-t border-emerald-200/80 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="flex items-center justify-between sm:justify-start gap-2.5">
            <span className="text-xs font-semibold tracking-wider text-emerald-900/75 uppercase">
              Draft Grade
            </span>
            <span className="font-mono-data text-base font-bold text-slate-900">
              {draftGrade.letter} ({prospect.compositeRating.toFixed(1)})
            </span>
          </div>

          <div className="flex items-center justify-between sm:justify-center gap-2.5">
            <span className="text-xs font-semibold tracking-wider text-emerald-900/75 uppercase">
              NIL Valuation
            </span>
            <span className="font-mono-data text-base font-bold text-emerald-800 inline-flex items-center gap-1">
              {prospect.nilDisplay}
              <Check className="w-4 h-4 text-emerald-600" />
            </span>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5">
            <span className="text-xs font-semibold tracking-wider text-emerald-900/75 uppercase">
              NBA Projection
            </span>
            <span className="font-mono-data text-base font-bold text-slate-900">
              {prospect.draftProjection}
            </span>
          </div>
        </div>
      </section>

      {/* TAB: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Season Stats Card */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase">
                  {prospect.seasonLabel} Season Stats
                </h2>
                <span className="text-xs text-slate-500">
                  {prospect.school} · {prospect.position}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 bg-slate-100/90 rounded-lg p-5">
                {prospect.seasonStats.map((stat) => (
                  <div key={stat.label} className="text-center">
                    <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                      {stat.label}
                    </div>
                    <div className="font-mono-data text-2xl font-bold text-slate-900 mt-1">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-4 text-center font-mono-data text-xs font-medium text-slate-500">
              {prospect.shootingSplits}
            </div>
          </section>

          {/* Key Athletic Snapshot */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase">
                Key Measurables
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('combine')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                Full Combine
              </button>
            </div>
            <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase pb-1.5 border-b border-slate-100">
              <span>Metric</span>
              <span>Value · CBB / NBA %ile</span>
            </div>
            <dl className="divide-y divide-slate-100 text-sm">
              {combineRows
                .filter((r) => r.showOnOverview)
                .map((row) => (
                  <div key={row.key} className="py-2.5 flex items-center justify-between gap-2">
                    <dt className="text-slate-600">{row.label}</dt>
                    <dd className="flex items-center gap-2.5 text-right font-mono-data">
                      <span className="font-semibold text-slate-900">{row.value}</span>
                      <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
                        <span className={getPercentileTone(row.cbbPct)}>{formatOrdinal(row.cbbPct)}</span>
                        {' / '}
                        <span className={getPercentileTone(row.nbaPct)}>{formatOrdinal(row.nbaPct)}</span>
                      </span>
                    </dd>
                  </div>
                ))}
            </dl>
          </section>

          {/* Scouting Snapshot Card */}
          <section className="lg:col-span-12 bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase mb-3">
              Scouting Summary
            </h2>
            <p className="text-[15px] leading-relaxed text-slate-700 max-w-[75ch]">
              {prospect.summary}
            </p>

            <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-3 gap-4 max-w-xl">
              <div>
                <div className="text-xs text-slate-500">Switchability</div>
                <div className="font-mono-data text-xl font-bold text-slate-900 mt-0.5">
                  {prospect.switchabilityGrade}/10
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Playmaking</div>
                <div className="font-mono-data text-xl font-bold text-slate-900 mt-0.5">
                  {prospect.playmakingGrade}/10
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Shooting</div>
                <div className="font-mono-data text-xl font-bold text-slate-900 mt-0.5">
                  {prospect.shootingGrade}/10
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB: COMBINE */}
      {activeTab === 'combine' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-5 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-slate-900">NBA Draft Combine Profile</h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Percentiles indexed against the 2026/27 CBB draft prospect pool.
              </p>
            </div>
            <span className="font-mono-data text-sm text-slate-600">
              {prospect.metrics.heightDisplay} · {prospect.metrics.weightLbs} lbs · {prospect.metrics.standingReachDisplay} reach
            </span>
          </div>

          <div className="hidden sm:grid grid-cols-12 items-center gap-4 text-[11px] font-semibold tracking-wider text-slate-400 uppercase pt-4 pb-2">
            <div className="col-span-3">Measurement</div>
            <div className="col-span-5">Percentile Bar (CBB Blue · NBA Marker)</div>
            <div className="col-span-2 text-right">Mark</div>
            <div className="col-span-2 text-right">CBB / NBA %ile</div>
          </div>

          <div className="divide-y divide-slate-100 mt-1">
            {combineRows.map((row) => (
              <div key={row.key} className="py-4 grid grid-cols-12 items-center gap-3 sm:gap-4">
                <div className="col-span-5 sm:col-span-3">
                  <div className="text-sm font-semibold text-slate-800">{row.label}</div>
                  <div className="text-xs text-slate-400">{row.benchmark}</div>
                </div>
                <div className="col-span-7 sm:col-span-5">
                  <div className="relative h-2.5 bg-slate-100 rounded-full overflow-visible">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all duration-300"
                      style={{ width: `${row.cbbPct}%` }}
                    />
                    <span
                      title={`NBA ${formatOrdinal(row.nbaPct)} percentile`}
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-4 bg-emerald-600 border-2 border-white rounded-sm shadow-sm"
                      style={{ left: `${row.nbaPct}%` }}
                    />
                  </div>
                </div>
                <div className="col-span-5 sm:col-span-2 sm:text-right font-mono-data text-sm font-bold text-slate-900">
                  {row.value}
                </div>
                <div className="col-span-7 sm:col-span-2 text-right font-mono-data text-xs font-bold whitespace-nowrap">
                  <span className={getPercentileTone(row.cbbPct)}>
                    {formatOrdinal(row.cbbPct)} CBB
                  </span>
                  <span className="text-slate-300 mx-1.5">·</span>
                  <span className={getPercentileTone(row.nbaPct)}>
                    {formatOrdinal(row.nbaPct)} NBA
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-2">
              <span className="w-4 h-2 rounded-full bg-blue-600 inline-block" />
              CBB percentile (ranked across {allProspects.length.toLocaleString()} players)
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-3.5 rounded-sm bg-emerald-600 inline-block" />
              NBA Draft Combine benchmark percentile
            </span>
          </div>
        </section>
      )}

      {/* TAB: SCOUTING */}
      {activeTab === 'scouting' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-sm font-bold tracking-wide text-emerald-800 uppercase pb-3 border-b border-slate-100">
              Translating Strengths
            </h2>
            <ul className="mt-4 space-y-3.5">
              {prospect.strengths.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed">
                  <Plus className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-sm font-bold tracking-wide text-amber-800 uppercase pb-3 border-b border-slate-100">
              Areas to Develop
            </h2>
            <ul className="mt-4 space-y-3.5">
              {prospect.concerns.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed">
                  <Minus className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase mb-3">
              Scout Role Projection
            </h2>
            <p className="text-sm sm:text-[15px] leading-relaxed text-slate-700 max-w-[75ch]">
              {prospect.summary} At the next level, evaluators project a{' '}
              <strong className="text-slate-900">{prospect.nbaRole}</strong> profile most comparable
              to <strong className="text-slate-900">{prospect.nbaComp}</strong>. Shooting splits:{' '}
              <span className="font-mono-data font-medium text-slate-900">
                {prospect.shootingSplits}
              </span>
              .
            </p>
          </section>
        </div>
      )}

      {/* TAB: PROJECTIONS */}
      {activeTab === 'projections' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase">
                  Draft Stock Trend
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Six month consensus ranking movement
                </p>
              </div>
              <span className="font-mono-data text-sm font-bold text-emerald-700">
                {prospect.trendingDelta > 0 ? `+${prospect.trendingDelta} spots` : 'Steady'}
              </span>
            </div>

            <StockSparkline trend={prospect.stockTrend} />

            <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-slate-500">Current NIL Value</div>
                <div className="font-mono-data text-xl font-bold text-emerald-700 mt-0.5">
                  {prospect.nilDisplay}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Projected Rookie Scale</div>
                <div className="font-mono-data text-xl font-bold text-slate-900 mt-0.5">
                  {prospect.rookieContractEst}
                </div>
              </div>
            </div>
          </section>

          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
            <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase pb-3 border-b border-slate-100">
              Best NBA Team Fits
            </h2>
            <div className="divide-y divide-slate-100 flex-1">
              {prospect.teamFits.map((fit) => (
                <div key={fit.team} className="py-4 flex items-start gap-3">
                  <span
                    className="inline-flex items-center justify-center w-10 h-10 rounded-md text-white font-display font-bold text-sm shrink-0"
                    style={{ backgroundColor: fit.color }}
                  >
                    {fit.abbr}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">{fit.team}</div>
                    <p className="text-xs text-slate-600 leading-relaxed mt-0.5">{fit.reason}</p>
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={onOpenMockDraft}
              className="mt-4 w-full py-2.5 px-4 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-md transition-colors cursor-pointer"
            >
              Simulate in Mock Draft
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
