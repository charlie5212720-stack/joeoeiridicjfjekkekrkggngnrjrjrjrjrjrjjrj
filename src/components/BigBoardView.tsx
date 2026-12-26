import { useState } from 'react';
import { ArrowDown, ArrowUp, Download, RotateCcw, Trash2 } from 'lucide-react';
import type { DraftTier, Prospect } from '../types';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import { getDraftGrade } from '../utils/grades';

interface BigBoardViewProps {
  prospects: Prospect[];
  boardIds: string[];
  onOpenProfile: (id: string) => void;
  onMoveBoardItem: (id: string, direction: 'up' | 'down') => void;
  onRemoveBoardItem: (id: string) => void;
  onResetBoard: () => void;
  onBrowseProspects: () => void;
}

const TIER_FILTERS: ('All' | DraftTier)[] = [
  'All',
  'Lottery',
  'First Round',
  'Second Round',
  'Undrafted',
];

export function BigBoardView({
  prospects,
  boardIds,
  onOpenProfile,
  onMoveBoardItem,
  onRemoveBoardItem,
  onResetBoard,
  onBrowseProspects,
}: BigBoardViewProps) {
  const [tierFilter, setTierFilter] = useState<'All' | DraftTier>('All');

  const boardProspects = boardIds
    .map((id) => prospects.find((p) => p.id === id))
    .filter((p): p is Prospect => Boolean(p));

  const visibleProspects = boardProspects.filter((p) => {
    if (tierFilter === 'All') return true;
    return p.draftTier === tierFilter;
  });

  const handleExportCsv = () => {
    const headers = [
      'Rank',
      'Name',
      'School',
      'Position',
      'Class',
      'Height',
      'Weight',
      'Wingspan',
      'Draft Grade',
      'Draft Score',
      'Tier',
      'NBA Role',
      'NIL Valuation',
    ];
    const rows = boardProspects.map((p, idx) => {
      return [
        idx + 1,
        p.name,
        p.school,
        p.position,
        p.classYear,
        p.metrics.heightDisplay,
        p.metrics.weightLbs,
        p.metrics.wingspanDisplay,
        getDraftGrade(p.compositeRating).letter,
        p.compositeRating.toFixed(1),
        p.draftTier,
        p.nbaRole,
        p.nilDisplay,
      ]
        .map((cell) => `"${cell}"`)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'prospectguru-big-board.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            My Big Board
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Rank 2026/27 CBB prospects in your preferred draft order. Changes save automatically.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onResetBoard}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={boardProspects.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Tier Filter Segmented Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 py-5">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
          {TIER_FILTERS.map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setTierFilter(tier)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tierFilter === tier
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tier}
            </button>
          ))}
        </div>

        <span className="text-xs font-mono-data text-slate-500">
          {visibleProspects.length} of {boardProspects.length} prospects shown
        </span>
      </div>

      {boardProspects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h2 className="text-lg font-bold text-slate-900">Your Big Board is empty</h2>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Browse the prospect directory and click Save on any athlete to start building your custom draft board.
          </p>
          <button
            type="button"
            onClick={onBrowseProspects}
            className="mt-5 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors cursor-pointer"
          >
            Browse Prospects
          </button>
        </div>
      ) : visibleProspects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            No saved prospects match the <strong>{tierFilter}</strong> tier filter.
          </p>
          <button
            type="button"
            onClick={() => setTierFilter('All')}
            className="mt-3 text-sm font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
          >
            Show all tiers
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  <th className="py-3 pl-5 pr-3 w-16">Rank</th>
                  <th className="py-3 px-3">Prospect</th>
                  <th className="py-3 px-3">Measurables</th>
                  <th className="py-3 px-3">NBA Role</th>
                  <th className="py-3 px-3 text-right">Draft Grade</th>
                  <th className="py-3 px-3">Tier</th>
                  <th className="py-3 pl-3 pr-5 text-right w-32">Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleProspects.map((prospect) => {
                  const fullIndex = boardIds.indexOf(prospect.id);
                  return (
                    <tr
                      key={prospect.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-3 font-mono-data text-base font-bold text-slate-900">
                        {fullIndex + 1}
                      </td>
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => onOpenProfile(prospect.id)}
                          className="flex items-center gap-3 text-left group cursor-pointer"
                        >
                          <PlayerPortrait prospect={prospect} variant="circle" size="sm" />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-blue-600 group-hover:underline truncate">
                              {prospect.name}
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                              <TeamLogo
                                abbr={prospect.schoolAbbr}
                                school={prospect.school}
                                src={prospect.logoUrl}
                                size="xs"
                              />
                              <span className="truncate">
                                {prospect.school} · {prospect.position} · {prospect.classYear}
                              </span>
                            </div>
                          </div>
                        </button>
                      </td>
                      <td className="py-3.5 px-3 font-mono-data text-xs text-slate-700 whitespace-nowrap">
                        {prospect.metrics.heightDisplay} / {prospect.metrics.weightLbs} · {prospect.metrics.wingspanDisplay} WS
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="text-xs font-medium text-slate-800">{prospect.nbaRole}</div>
                        <div className="text-xs text-slate-400">Comp: {prospect.nbaComp}</div>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <span className="text-sm font-extrabold text-slate-900">
                            {getDraftGrade(prospect.compositeRating).letter}
                          </span>
                          <span className="font-mono-data text-xs text-slate-500">
                            {prospect.compositeRating.toFixed(1)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                          {prospect.draftTier}
                        </span>
                      </td>
                      <td className="py-3.5 pl-3 pr-5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onMoveBoardItem(prospect.id, 'up')}
                            disabled={fullIndex === 0}
                            aria-label={`Move ${prospect.name} up`}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 disabled:opacity-30 rounded transition-colors cursor-pointer"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveBoardItem(prospect.id, 'down')}
                            disabled={fullIndex === boardIds.length - 1}
                            aria-label={`Move ${prospect.name} down`}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 disabled:opacity-30 rounded transition-colors cursor-pointer"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveBoardItem(prospect.id)}
                            aria-label={`Remove ${prospect.name} from Big Board`}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
