import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { Prospect } from '../types';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import {
  buildCbbDistributionIndex,
  formatOrdinal,
  getCbbPercentileFromIndex,
  getNbaPercentile,
  getPercentileTone,
} from '../utils/percentiles';

interface CombineViewProps {
  prospects: Prospect[];
  onOpenProfile: (id: string) => void;
}

type CombineMetricKey =
  | 'maxVerticalInches'
  | 'wingspanInches'
  | 'standingReachInches'
  | 'laneAgilitySeconds'
  | 'threeQuarterSprintSeconds'
  | 'heightInches';

const METRIC_META: Record<
  CombineMetricKey,
  { label: string; shortLabel: string; lowerIsBetter: boolean; format: (p: Prospect) => string; min: number; max: number }
> = {
  maxVerticalInches: {
    label: 'Max Vertical',
    shortLabel: 'Max Vert',
    lowerIsBetter: false,
    format: (p) => `${p.metrics.maxVerticalInches.toFixed(1)}"`,
    min: 29,
    max: 43,
  },
  wingspanInches: {
    label: 'Wingspan',
    shortLabel: 'Wingspan',
    lowerIsBetter: false,
    format: (p) => p.metrics.wingspanDisplay,
    min: 75,
    max: 91,
  },
  standingReachInches: {
    label: 'Standing Reach',
    shortLabel: 'Reach',
    lowerIsBetter: false,
    format: (p) => p.metrics.standingReachDisplay,
    min: 95,
    max: 116,
  },
  laneAgilitySeconds: {
    label: 'Lane Agility',
    shortLabel: 'Lane Agility',
    lowerIsBetter: true,
    format: (p) => `${p.metrics.laneAgilitySeconds.toFixed(2)}s`,
    min: 10.15,
    max: 11.9,
  },
  threeQuarterSprintSeconds: {
    label: '3/4 Court Sprint',
    shortLabel: '3/4 Sprint',
    lowerIsBetter: true,
    format: (p) => `${p.metrics.threeQuarterSprintSeconds.toFixed(2)}s`,
    min: 2.98,
    max: 3.52,
  },
  heightInches: {
    label: 'Height',
    shortLabel: 'Height',
    lowerIsBetter: false,
    format: (p) => p.metrics.heightDisplay,
    min: 72,
    max: 87,
  },
};

const COMBINE_PAGE_SIZE = 50;

export function CombineView({ prospects, onOpenProfile }: CombineViewProps) {
  const [chartMetric, setChartMetric] = useState<CombineMetricKey>('maxVerticalInches');
  const [sortKey, setSortKey] = useState<CombineMetricKey>('maxVerticalInches');
  const [sortAsc, setSortAsc] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [query, sortKey, sortAsc]);

  const handleSort = (key: CombineMetricKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(METRIC_META[key].lowerIsBetter);
    }
  };

  const sortedProspects = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? prospects.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.school.toLowerCase().includes(q) ||
            p.position.toLowerCase().includes(q) ||
            p.conference.toLowerCase().includes(q)
        )
      : prospects;
    return [...filtered].sort((a, b) => {
      const diff = a.metrics[sortKey] - b.metrics[sortKey];
      return sortAsc ? diff : -diff;
    });
  }, [prospects, query, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sortedProspects.length / COMBINE_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * COMBINE_PAGE_SIZE;
  const pageEnd = Math.min(pageStart + COMBINE_PAGE_SIZE, sortedProspects.length);
  const visibleProspects = useMemo(
    () => sortedProspects.slice(pageStart, pageEnd),
    [sortedProspects, pageStart, pageEnd]
  );

  const leaders = useMemo(() => {
    const meta = METRIC_META[chartMetric];
    return [...prospects]
      .sort((a, b) =>
        meta.lowerIsBetter
          ? a.metrics[chartMetric] - b.metrics[chartMetric]
          : b.metrics[chartMetric] - a.metrics[chartMetric]
      )
      .slice(0, 8);
  }, [prospects, chartMetric]);

  const cbbIndex = useMemo(() => buildCbbDistributionIndex(prospects), [prospects]);

  const activeMeta = METRIC_META[chartMetric];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="pb-6 border-b border-slate-200">
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
          NBA Draft Combine Testing
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Projected length, vertical leap, lane agility, and 3/4 court sprint benchmarks across all {prospects.length} 2026/27 CBB prospects.
        </p>
      </div>

      {/* Interactive Leaderboard Bar Chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 my-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase">
              Top 8 Leaderboard · {activeMeta.label}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeMeta.lowerIsBetter ? 'Lower time ranks higher' : 'Higher measurement ranks higher'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            {(Object.keys(METRIC_META) as CombineMetricKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setChartMetric(key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  chartMetric === key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {METRIC_META[key].shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3.5">
          {leaders.map((p, idx) => {
            const raw = p.metrics[chartMetric];
            const cbbPct = getCbbPercentileFromIndex(cbbIndex, chartMetric, raw);
            const nbaPct = getNbaPercentile(chartMetric, raw);

            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenProfile(p.id)}
                className="w-full grid grid-cols-12 items-center gap-3 text-left group cursor-pointer"
              >
                <div className="col-span-5 sm:col-span-3 flex items-center gap-2.5 min-w-0">
                  <span className="font-mono-data text-xs font-bold text-slate-400 w-4">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-semibold text-slate-900 group-hover:text-blue-600 truncate">
                    {p.name}
                  </span>
                </div>
                <div className="col-span-3 sm:col-span-5">
                  <div className="relative h-3 bg-slate-100 rounded-full overflow-visible">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${cbbPct}%`,
                        backgroundColor: idx === 0 ? '#059669' : '#2563eb',
                      }}
                    />
                    <span
                      title={`NBA ${formatOrdinal(nbaPct)} percentile`}
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-4 bg-slate-900 border border-white rounded-sm"
                      style={{ left: `${nbaPct}%` }}
                    />
                  </div>
                </div>
                <div className="col-span-2 text-right font-mono-data text-sm font-bold text-slate-900">
                  {activeMeta.format(p)}
                </div>
                <div className="col-span-2 text-right font-mono-data text-[11px] font-bold whitespace-nowrap">
                  <span className={getPercentileTone(cbbPct)}>{formatOrdinal(cbbPct)}</span>
                  <span className="text-slate-300 mx-1">/</span>
                  <span className={getPercentileTone(nbaPct)}>{formatOrdinal(nbaPct)}</span>
                </div>
              </button>
            );
          })}
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Bar: CBB percentile ({prospects.length.toLocaleString()} players) · Marker: NBA Combine percentile
          </span>
          <span className="font-mono-data">Right column: CBB / NBA %ile</span>
        </div>
      </section>

      {/* High-density sortable table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter player, school, position..."
              aria-label="Filter combine table"
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <span className="text-xs font-mono-data text-slate-500 whitespace-nowrap">
            {sortedProspects.length === 0
              ? '0 prospects'
              : `Showing ${pageStart + 1} to ${pageEnd} of ${sortedProspects.length.toLocaleString()}`}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                <th className="py-3 pl-5 pr-3">Prospect</th>
                <th className="py-3 px-3">Pos / Class</th>
                {(
                  [
                    ['heightInches', 'Height'],
                    ['wingspanInches', 'Wingspan'],
                    ['standingReachInches', 'Reach'],
                    ['maxVerticalInches', 'Max Vert'],
                    ['laneAgilitySeconds', 'Lane Agil.'],
                    ['threeQuarterSprintSeconds', '3/4 Sprint'],
                  ] as [CombineMetricKey, string][]
                ).map(([key, label]) => (
                  <th key={key} className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort(key)}
                      className={`inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 transition-colors ${
                        sortKey === key ? 'text-blue-600' : ''
                      }`}
                    >
                      {label}
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                ))}
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  {METRIC_META[sortKey].shortLabel} %ile (CBB / NBA)
                </th>
                <th className="py-3 pl-3 pr-5 text-right">Proj</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleProspects.map((p) => {
                const rawSort = p.metrics[sortKey];
                const cbbPct = getCbbPercentileFromIndex(cbbIndex, sortKey, rawSort);
                const nbaPct = getNbaPercentile(sortKey, rawSort);
                return (
                <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 pl-5 pr-3">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(p.id)}
                      className="flex items-center gap-2.5 text-left group cursor-pointer"
                    >
                      <PlayerPortrait prospect={p} variant="circle" size="sm" />
                      <div>
                        <div className="text-sm font-bold text-blue-600 group-hover:underline whitespace-nowrap">
                          {p.name}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap">
                          <TeamLogo abbr={p.schoolAbbr} school={p.school} src={p.logoUrl} size="xs" />
                          <span>{p.school}</span>
                        </div>
                      </div>
                    </button>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                    {p.position} · {p.classYear}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-data text-sm text-slate-800">
                    {p.metrics.heightDisplay}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-data text-sm text-slate-800">
                    {p.metrics.wingspanDisplay}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-data text-sm text-slate-800">
                    {p.metrics.standingReachDisplay}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-data text-sm font-semibold text-slate-900">
                    {p.metrics.maxVerticalInches.toFixed(1)}"
                  </td>
                  <td className="py-3 px-3 text-right font-mono-data text-sm text-slate-800">
                    {p.metrics.laneAgilitySeconds.toFixed(2)}s
                  </td>
                  <td className="py-3 px-3 text-right font-mono-data text-sm text-slate-800">
                    {p.metrics.threeQuarterSprintSeconds.toFixed(2)}s
                  </td>
                  <td className="py-3 px-3 text-right font-mono-data text-xs font-bold whitespace-nowrap">
                    <span className={getPercentileTone(cbbPct)}>{formatOrdinal(cbbPct)}</span>
                    <span className="text-slate-300 mx-1">/</span>
                    <span className={getPercentileTone(nbaPct)}>{formatOrdinal(nbaPct)}</span>
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right font-mono-data text-xs font-semibold text-slate-600">
                    #{p.draftRank}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-4">
            <span className="text-xs font-mono-data text-slate-500">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 rounded-md cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 rounded-md cursor-pointer disabled:cursor-default"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
