import { Bookmark, BookmarkCheck, GitCompare, ChevronRight } from 'lucide-react';
import type { Prospect } from '../types';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import { getDraftGrade } from '../utils/grades';

interface ProspectCardProps {
  prospect: Prospect;
  isOnBoard: boolean;
  isComparing: boolean;
  onOpenProfile: (id: string) => void;
  onToggleBoard: (id: string) => void;
  onToggleCompare: (id: string) => void;
}

export function ProspectCard({
  prospect,
  isOnBoard,
  isComparing,
  onOpenProfile,
  onToggleBoard,
  onToggleCompare,
}: ProspectCardProps) {
  const grade = getDraftGrade(prospect.compositeRating);

  return (
    <article className="bg-white border border-slate-200 rounded-xl p-5 transition-colors hover:border-slate-300 flex flex-col gap-4">
      {/* Main clickable body matching Rivals/On3 trending player card */}
      <button
        type="button"
        onClick={() => onOpenProfile(prospect.id)}
        className="w-full text-left flex items-start gap-4 cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded-lg"
      >
        <PlayerPortrait prospect={prospect} variant="circle" size="md" />

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-[17px] font-bold text-blue-600 group-hover:text-blue-700 group-hover:underline leading-snug truncate">
              {prospect.name}
            </h3>
            <span className="font-mono-data text-xs font-medium text-slate-500 whitespace-nowrap shrink-0 mt-0.5">
              Proj #{prospect.draftRank}
            </span>
          </div>

          {/* School & hometown metadata (zero-pill unboxed text) */}
          <p className="flex items-center gap-1.5 text-sm text-slate-500 truncate mt-0.5">
            <TeamLogo
              abbr={prospect.schoolAbbr}
              school={prospect.school}
              src={prospect.logoUrl}
              size="xs"
            />
            <span className="truncate">
              {prospect.school} ({prospect.hometown})
            </span>
          </p>

          {/* Position, measurables, class (unboxed typographic separators) */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-800 mt-1.5 font-medium">
            <span>{prospect.position}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="font-mono-data">
              {prospect.metrics.heightDisplay} / {prospect.metrics.weightLbs}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-600">{prospect.classYear}</span>
          </div>

          {/* Draft Grade + NFL Combine–style Score */}
          <div className="flex flex-wrap items-center gap-2 mt-2.5">
            <span className="text-sm font-extrabold text-slate-900">
              Grade {grade.letter}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="font-mono-data text-sm font-semibold text-slate-700">
              {prospect.compositeRating.toFixed(1)}
            </span>
          </div>

          {/* Rankings line matching screenshot 2: 1 NATL · 1 POS · 1 ST */}
          <div className="flex items-center gap-2 text-xs text-slate-500 mt-2 font-mono-data">
            <span>
              <strong className="text-slate-700">{prospect.nationalRank}</strong> NATL
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              <strong className="text-slate-700">{prospect.positionRank}</strong> POS
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              <strong className="text-slate-700">{prospect.stateRank}</strong> ST
            </span>
          </div>
        </div>
      </button>

      {/* Hairline divider + crossover projection & clean action row */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-600 truncate">
          {prospect.nbaRole}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleCompare(prospect.id)}
            aria-label={isComparing ? `Remove ${prospect.name} from compare` : `Compare ${prospect.name}`}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isComparing
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            {isComparing ? 'Comparing' : 'Compare'}
          </button>

          <button
            type="button"
            onClick={() => onToggleBoard(prospect.id)}
            aria-label={isOnBoard ? `Remove ${prospect.name} from Big Board` : `Save ${prospect.name} to Big Board`}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOnBoard
                ? 'bg-emerald-50 text-emerald-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {isOnBoard ? (
              <>
                <BookmarkCheck className="w-3.5 h-3.5" />
                Saved
              </>
            ) : (
              <>
                <Bookmark className="w-3.5 h-3.5" />
                Save
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenProfile(prospect.id)}
            aria-label={`View ${prospect.name} scouting profile`}
            className="inline-flex items-center justify-center w-8 h-8 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
