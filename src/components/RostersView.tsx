import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Search,
  Users,
  X,
} from 'lucide-react';
import type {
  CBBRosterAthlete,
  CBBRosterPayload,
  CBBTeamSummary,
  Prospect,
} from '../types';
import { TeamLogo } from './TeamLogo';
import { getDraftGrade } from '../utils/grades';

interface RostersViewProps {
  prospects: Prospect[];
  selectedTeamId: string | null;
  onSelectTeam: (teamId: string | null) => void;
  onOpenProfile: (prospectId: string, fromTeamId?: string) => void;
}

type TeamSortOption = 'name' | 'record' | 'prospects' | 'conference';
type RosterPosFilter = 'ALL' | 'G' | 'F' | 'C';
type RosterSortOption = 'name' | 'jersey' | 'height' | 'grade';

const TEAMS_PER_PAGE = 36;

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizePosGroup(position: string): RosterPosFilter {
  const p = position.toUpperCase();
  if (p.includes('C') && !p.includes('G')) return 'C';
  if (p.includes('F') && !p.includes('G')) return 'F';
  return 'G';
}

function parseJerseyNum(jersey: string): number {
  const num = parseInt(jersey.replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(num) ? num : 999;
}

function RosterAvatar({
  athlete,
  teamColor,
}: {
  athlete: CBBRosterAthlete;
  teamColor: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [athlete.id, athlete.photoUrl]);

  const showImg = Boolean(athlete.photoUrl) && !failed;

  return (
    <div
      className="relative w-10 h-10 rounded-full overflow-hidden shrink-0 border border-slate-200/80 flex items-end justify-center select-none"
      style={{
        background: `linear-gradient(155deg, ${teamColor}16 0%, ${teamColor}38 100%)`,
      }}
    >
      {showImg ? (
        <img
          src={athlete.photoUrl}
          alt={athlete.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-[122%] max-w-none h-[96%] object-contain object-bottom"
        />
      ) : (
        <div
          className="absolute inset-0 flex items-center justify-center text-xs font-display font-bold text-white"
          style={{
            background: `linear-gradient(145deg, ${teamColor} 0%, #0f172a 100%)`,
          }}
        >
          {athlete.initials}
        </div>
      )}
    </div>
  );
}

export function RostersView({
  prospects,
  selectedTeamId,
  onSelectTeam,
  onOpenProfile,
}: RostersViewProps) {
  const [teams, setTeams] = useState<CBBTeamSummary[]>([]);
  const [teamsLoading, setTeamsLoading] = useState(true);
  const [teamsError, setTeamsError] = useState<string | null>(null);

  const [teamSearch, setTeamSearch] = useState('');
  const [confFilter, setConfFilter] = useState('ALL');
  const [teamSort, setTeamSort] = useState<TeamSortOption>('name');
  const [page, setPage] = useState(1);

  const [rosterData, setRosterData] = useState<CBBRosterPayload | null>(null);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const [rosterPos, setRosterPos] = useState<RosterPosFilter>('ALL');
  const [rosterSort, setRosterSort] = useState<RosterSortOption>('name');
  const [rosterQuery, setRosterQuery] = useState('');

  const topRef = useRef<HTMLDivElement>(null);

  // Build fast lookup maps from our 1,043-player scouting index
  const { prospectByEspnId, prospectByNameSchool, prospectCountBySchool } = useMemo(() => {
    const byEspn = new Map<string, Prospect>();
    const byNameSchool = new Map<string, Prospect>();
    const countBySchool = new Map<string, number>();

    for (const p of prospects) {
      if (p.espnId) byEspn.set(p.espnId, p);
      const schoolKey = normalizeText(p.school);
      byNameSchool.set(`${normalizeText(p.name)}|${schoolKey}`, p);
      countBySchool.set(schoolKey, (countBySchool.get(schoolKey) || 0) + 1);
    }

    return {
      prospectByEspnId: byEspn,
      prospectByNameSchool: byNameSchool,
      prospectCountBySchool: countBySchool,
    };
  }, [prospects]);

  const getTeamProspectCount = (team: CBBTeamSummary): number => {
    return (
      prospectCountBySchool.get(normalizeText(team.school)) ||
      prospectCountBySchool.get(normalizeText(team.name)) ||
      0
    );
  };

  const matchProspect = (
    athlete: CBBRosterAthlete,
    teamLocation: string
  ): Prospect | undefined => {
    const byId = prospectByEspnId.get(athlete.id);
    if (byId) return byId;
    return prospectByNameSchool.get(
      `${normalizeText(athlete.name)}|${normalizeText(teamLocation)}`
    );
  };

  const fetchTeams = async () => {
    setTeamsLoading(true);
    setTeamsError(null);
    try {
      const res = await fetch('/api/rosters/teams');
      if (!res.ok) throw new Error('Failed to load teams');
      const data = (await res.json()) as { teams?: CBBTeamSummary[] };
      setTeams(data.teams ?? []);
    } catch {
      setTeamsError('Unable to load Division I teams right now.');
    } finally {
      setTeamsLoading(false);
    }
  };

  useEffect(() => {
    void fetchTeams();
  }, []);

  const fetchRoster = async (teamId: string) => {
    setRosterLoading(true);
    setRosterError(null);
    setRosterData(null);
    try {
      const res = await fetch(`/api/rosters/${teamId}`);
      if (!res.ok) throw new Error('Failed to load roster');
      const data = (await res.json()) as CBBRosterPayload;
      setRosterData(data);
    } catch {
      setRosterError('Unable to load this team roster right now.');
    } finally {
      setRosterLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedTeamId) {
      setRosterData(null);
      setRosterError(null);
      return;
    }
    setRosterPos('ALL');
    setRosterSort('name');
    setRosterQuery('');
    void fetchRoster(selectedTeamId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [selectedTeamId]);

  useEffect(() => {
    setPage(1);
  }, [teamSearch, confFilter, teamSort]);

  const conferences = useMemo(() => {
    const set = new Set<string>();
    for (const t of teams) {
      if (t.conference) set.add(t.conference);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [teams]);

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return teams
      .filter((t) => {
        if (confFilter !== 'ALL' && t.conference !== confFilter) return false;
        if (!q) return true;
        return (
          t.school.toLowerCase().includes(q) ||
          t.name.toLowerCase().includes(q) ||
          t.mascot.toLowerCase().includes(q) ||
          t.abbreviation.toLowerCase().includes(q) ||
          t.conference.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        switch (teamSort) {
          case 'record': {
            const pctA = a.wins / Math.max(1, a.wins + a.losses);
            const pctB = b.wins / Math.max(1, b.wins + b.losses);
            return pctB - pctA || b.wins - a.wins || a.school.localeCompare(b.school);
          }
          case 'prospects': {
            const diff = getTeamProspectCount(b) - getTeamProspectCount(a);
            return diff !== 0 ? diff : a.school.localeCompare(b.school);
          }
          case 'conference':
            return (
              a.conference.localeCompare(b.conference) ||
              a.school.localeCompare(b.school)
            );
          case 'name':
          default:
            return a.school.localeCompare(b.school);
        }
      });
  }, [teams, teamSearch, confFilter, teamSort, prospectCountBySchool]);

  const totalPages = Math.max(1, Math.ceil(filteredTeams.length / TEAMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * TEAMS_PER_PAGE;
  const pageEnd = Math.min(pageStart + TEAMS_PER_PAGE, filteredTeams.length);
  const paginatedTeams = useMemo(
    () => filteredTeams.slice(pageStart, pageEnd),
    [filteredTeams, pageStart, pageEnd]
  );

  const selectedTeamSummary = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) ?? null,
    [teams, selectedTeamId]
  );

  const enrichedAthletes = useMemo(() => {
    if (!rosterData) return [];
    const teamLoc = rosterData.team.location;
    return rosterData.athletes.map((athlete) => ({
      athlete,
      prospect: matchProspect(athlete, teamLoc),
    }));
  }, [rosterData, prospectByEspnId, prospectByNameSchool]);

  const rankedCount = useMemo(
    () => enrichedAthletes.filter((e) => Boolean(e.prospect)).length,
    [enrichedAthletes]
  );

  const filteredRoster = useMemo(() => {
    const q = rosterQuery.trim().toLowerCase();
    return enrichedAthletes
      .filter(({ athlete }) => {
        if (rosterPos !== 'ALL' && normalizePosGroup(athlete.position) !== rosterPos) {
          return false;
        }
        if (!q) return true;
        return (
          athlete.name.toLowerCase().includes(q) ||
          athlete.hometown.toLowerCase().includes(q) ||
          athlete.position.toLowerCase().includes(q) ||
          athlete.jersey.toLowerCase().includes(q) ||
          athlete.classYear.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        switch (rosterSort) {
          case 'jersey':
            return (
              parseJerseyNum(a.athlete.jersey) - parseJerseyNum(b.athlete.jersey) ||
              a.athlete.name.localeCompare(b.athlete.name)
            );
          case 'height':
            return (
              b.athlete.heightInches - a.athlete.heightInches ||
              a.athlete.name.localeCompare(b.athlete.name)
            );
          case 'grade': {
            const scoreA = a.prospect?.compositeRating ?? -1;
            const scoreB = b.prospect?.compositeRating ?? -1;
            return scoreB - scoreA || a.athlete.name.localeCompare(b.athlete.name);
          }
          case 'name':
          default:
            return a.athlete.name.localeCompare(b.athlete.name);
        }
      });
  }, [enrichedAthletes, rosterPos, rosterQuery, rosterSort]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setPage(clamped);
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Single Team Full Roster View
  if (selectedTeamId) {
    const accentPrimary = rosterData?.team.color || selectedTeamSummary?.color || '#1e293b';
    const accentSecondary = selectedTeamSummary?.alternateColor || '#2563eb';
    const conferenceLabel = selectedTeamSummary?.conference || '';

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <button
          type="button"
          onClick={() => onSelectTeam(null)}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 mb-5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to All CBB Teams
        </button>

        {rosterLoading && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="h-1 bg-slate-200" />
            <div className="p-6 sm:p-8 animate-pulse space-y-5">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-slate-200" />
                <div className="space-y-2 flex-1">
                  <div className="h-7 w-56 bg-slate-200 rounded" />
                  <div className="h-4 w-40 bg-slate-100 rounded" />
                </div>
              </div>
              <div className="space-y-3 pt-4 border-t border-slate-100">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-12 bg-slate-100 rounded-lg" />
                ))}
              </div>
            </div>
          </div>
        )}

        {rosterError && !rosterLoading && (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
            <h2 className="text-lg font-bold text-slate-900">Roster unavailable</h2>
            <p className="text-sm text-slate-500 mt-1">{rosterError}</p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void fetchRoster(selectedTeamId)}
                className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={() => onSelectTeam(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                Browse Teams
              </button>
            </div>
          </div>
        )}

        {rosterData && !rosterLoading && (
          <div className="space-y-6">
            {/* Seamless fading team banner header matching ProspectProfile */}
            <div className="relative bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
              <div
                className="absolute inset-x-0 top-0 h-44 sm:h-48 pointer-events-none"
                aria-hidden="true"
                style={{
                  background: `linear-gradient(100deg, ${accentPrimary}52 0%, ${accentPrimary}26 52%, ${accentSecondary}32 100%)`,
                  maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 42%, transparent 100%)',
                  WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 42%, transparent 100%)',
                }}
              />
              <div
                className="absolute inset-x-0 top-0 h-1.5 pointer-events-none"
                aria-hidden="true"
                style={{
                  background: `linear-gradient(90deg, ${accentPrimary} 0%, ${accentPrimary}cc 55%, ${accentSecondary}aa 100%)`,
                  opacity: 0.85,
                }}
              />
              <div
                className="absolute inset-x-0 top-0 h-32 pointer-events-none"
                aria-hidden="true"
                style={{
                  background: `radial-gradient(ellipse 58% 100% at 88% 0%, ${accentSecondary}2e 0%, transparent 72%)`,
                }}
              />
              <div className="relative z-10 p-6 sm:p-8">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="flex items-center gap-4 sm:gap-5">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-center p-2.5 shrink-0">
                      <TeamLogo
                        abbr={rosterData.team.abbreviation}
                        school={rosterData.team.displayName}
                        src={rosterData.team.logoUrl}
                        size="md"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        <span>{rosterData.seasonLabel} Roster</span>
                        {conferenceLabel && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span>{conferenceLabel}</span>
                          </>
                        )}
                      </div>
                      <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 leading-tight mt-0.5">
                        {rosterData.team.displayName}
                      </h1>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-600">
                        {rosterData.team.standingSummary && (
                          <span className="font-semibold text-slate-800">
                            {rosterData.team.standingSummary}
                          </span>
                        )}
                        {rosterData.coach && (
                          <>
                            {rosterData.team.standingSummary && (
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                            )}
                            <span>Head Coach: {rosterData.coach}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Clean horizontal stat summary */}
                  <div className="flex items-center gap-6 pt-4 md:pt-0 border-t md:border-t-0 border-slate-200/80 shrink-0">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Record
                      </div>
                      <div className="font-mono-data text-xl sm:text-2xl font-bold text-slate-950 mt-0.5">
                        {rosterData.team.recordSummary}
                      </div>
                    </div>
                    <div className="w-px h-9 bg-slate-200" aria-hidden="true" />
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Players
                      </div>
                      <div className="font-mono-data text-xl sm:text-2xl font-bold text-slate-950 mt-0.5">
                        {rosterData.athletes.length}
                      </div>
                    </div>
                    <div className="w-px h-9 bg-slate-200" aria-hidden="true" />
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Ranked
                      </div>
                      <div className="font-mono-data text-xl sm:text-2xl font-bold text-blue-600 mt-0.5">
                        {rankedCount}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Roster Filter Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-200/75 rounded-lg">
                  {(['ALL', 'G', 'F', 'C'] as RosterPosFilter[]).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setRosterPos(pos)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        rosterPos === pos
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {pos === 'ALL'
                        ? 'All'
                        : pos === 'G'
                          ? 'Guards'
                          : pos === 'F'
                            ? 'Forwards'
                            : 'Centers'}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={rosterQuery}
                    onChange={(e) => setRosterQuery(e.target.value)}
                    placeholder="Filter roster"
                    aria-label="Filter team roster"
                    className="pl-9 pr-8 py-1.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 w-44 sm:w-52"
                  />
                  {rosterQuery && (
                    <button
                      type="button"
                      onClick={() => setRosterQuery('')}
                      aria-label="Clear roster filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-500">
                <span>Sort by</span>
                <select
                  value={rosterSort}
                  onChange={(e) => setRosterSort(e.target.value as RosterSortOption)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="name">Alphabetical (A to Z)</option>
                  <option value="jersey">Jersey Number</option>
                  <option value="height">Height</option>
                  <option value="grade">Draft Grade</option>
                </select>
              </label>
            </div>

            {/* Roster Table */}
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
              {filteredRoster.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No players match your current filter.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-3 pl-5 pr-3">Player</th>
                          <th className="py-3 px-3">No.</th>
                          <th className="py-3 px-3">Pos</th>
                          <th className="py-3 px-3">Class</th>
                          <th className="py-3 px-3">Height</th>
                          <th className="py-3 px-3">Weight</th>
                          <th className="py-3 px-3">Hometown</th>
                          <th className="py-3 pl-3 pr-5 text-right">Draft Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {filteredRoster.map(({ athlete, prospect }) => {
                          const gradeInfo = prospect
                            ? getDraftGrade(prospect.compositeRating)
                            : null;
                          return (
                            <tr
                              key={athlete.id}
                              onClick={
                                prospect
                                  ? () => onOpenProfile(prospect.id, selectedTeamId)
                                  : undefined
                              }
                              className={`transition-colors ${
                                prospect
                                  ? 'hover:bg-blue-50/45 cursor-pointer'
                                  : 'hover:bg-slate-50/60'
                              }`}
                            >
                              <td className="py-3 pl-5 pr-3">
                                <div className="flex items-center gap-3">
                                  <RosterAvatar
                                    athlete={athlete}
                                    teamColor={accentPrimary}
                                  />
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-900 truncate flex items-center gap-2">
                                      <span>{athlete.name}</span>
                                      {athlete.injuryStatus && (
                                        <span className="text-[11px] font-semibold text-amber-700">
                                          ({athlete.injuryStatus})
                                        </span>
                                      )}
                                    </div>
                                    {prospect && (
                                      <div className="text-xs text-slate-500 font-mono-data">
                                        {prospect.seasonStats
                                          .slice(0, 3)
                                          .map((s) => `${s.value} ${s.label}`)
                                          .join(' · ')}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono-data font-medium text-slate-600">
                                {athlete.jersey}
                              </td>
                              <td className="py-3 px-3 font-semibold text-slate-800">
                                {athlete.position}
                              </td>
                              <td className="py-3 px-3 text-slate-600">
                                {athlete.classYear}
                              </td>
                              <td className="py-3 px-3 font-mono-data text-slate-800">
                                {athlete.heightDisplay}
                              </td>
                              <td className="py-3 px-3 font-mono-data text-slate-600">
                                {athlete.weightDisplay}
                              </td>
                              <td className="py-3 px-3 text-slate-600">
                                {athlete.hometown}
                              </td>
                              <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                                {prospect && gradeInfo ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenProfile(prospect.id, selectedTeamId);
                                    }}
                                    className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 hover:text-blue-700 cursor-pointer"
                                  >
                                    <span className={`font-bold ${gradeInfo.toneClass}`}>
                                      {gradeInfo.letter}
                                    </span>
                                    <span className="font-mono-data text-slate-500">
                                      {prospect.compositeRating.toFixed(1)}
                                    </span>
                                    <span className="text-blue-600 underline underline-offset-2">
                                      Profile
                                    </span>
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">
                                    Unranked
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked List */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {filteredRoster.map(({ athlete, prospect }) => {
                      const gradeInfo = prospect
                        ? getDraftGrade(prospect.compositeRating)
                        : null;
                      return (
                        <div
                          key={athlete.id}
                          onClick={
                            prospect
                              ? () => onOpenProfile(prospect.id, selectedTeamId)
                              : undefined
                          }
                          className={`p-4 flex items-start justify-between gap-3 ${
                            prospect ? 'active:bg-blue-50/60 cursor-pointer' : ''
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <RosterAvatar
                              athlete={athlete}
                              teamColor={accentPrimary}
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-sm text-slate-900 truncate">
                                {athlete.name}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5 font-mono-data">
                                {athlete.jersey} · {athlete.position} · {athlete.classYear} ·{' '}
                                {athlete.heightDisplay} · {athlete.weightDisplay}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5 truncate">
                                {athlete.hometown}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            {prospect && gradeInfo ? (
                              <div>
                                <div className={`text-sm font-bold ${gradeInfo.toneClass}`}>
                                  {gradeInfo.letter}
                                </div>
                                <div className="text-[11px] font-mono-data text-slate-500">
                                  {prospect.compositeRating.toFixed(1)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Unranked
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // All 365 Division I Teams Directory View
  return (
    <div ref={topRef} className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 mb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
            CBB Rosters
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Official 2026/27 NCAA Division I rosters linked directly to prospectguru scouting profiles.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono-data text-slate-500">
          <Users className="w-4 h-4 text-slate-400" />
          <span>{teams.length > 0 ? `${teams.length} D1 Programs` : 'Loading programs'}</span>
        </div>
      </div>

      {/* Directory Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={teamSearch}
              onChange={(e) => setTeamSearch(e.target.value)}
              placeholder="Search any school or conference"
              aria-label="Search CBB teams"
              className="w-full pl-9 pr-9 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {teamSearch && (
              <button
                type="button"
                onClick={() => setTeamSearch('')}
                aria-label="Clear team search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={confFilter}
            onChange={(e) => setConfFilter(e.target.value)}
            aria-label="Filter by conference"
            className="px-3 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Conferences</option>
            {conferences.map((conf) => (
              <option key={conf} value={conf}>
                {conf}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-4">
          <span className="text-xs font-mono-data text-slate-500 whitespace-nowrap">
            {filteredTeams.length === 0
              ? '0 teams'
              : `Showing ${pageStart + 1} to ${pageEnd} of ${filteredTeams.length} teams`}
          </span>

          <label className="flex items-center gap-2 text-xs text-slate-500">
            <span className="whitespace-nowrap">Sort by</span>
            <select
              value={teamSort}
              onChange={(e) => setTeamSort(e.target.value as TeamSortOption)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="name">Alphabetical (A to Z)</option>
              <option value="record">Best Record</option>
              <option value="prospects">Ranked Prospects</option>
              <option value="conference">Conference</option>
            </select>
          </label>
        </div>
      </div>

      {/* Loading Skeleton */}
      {teamsLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200 rounded-xl p-4 h-24 animate-pulse flex items-center gap-3.5"
            >
              <div className="w-12 h-12 rounded-lg bg-slate-200 shrink-0" />
              <div className="space-y-2 flex-1">
                <div className="h-4 w-32 bg-slate-200 rounded" />
                <div className="h-3 w-24 bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {teamsError && !teamsLoading && (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h3 className="text-lg font-bold text-slate-900">Unable to load teams</h3>
          <p className="text-sm text-slate-500 mt-1">{teamsError}</p>
          <button
            type="button"
            onClick={() => void fetchTeams()}
            className="mt-4 px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Empty Search State */}
      {!teamsLoading && !teamsError && filteredTeams.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h3 className="text-lg font-bold text-slate-900">No teams found</h3>
          <p className="text-sm text-slate-500 mt-1">
            Try searching another school name, mascot, or conference.
          </p>
          <button
            type="button"
            onClick={() => {
              setTeamSearch('');
              setConfFilter('ALL');
            }}
            className="mt-4 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
          >
            Clear Filters
          </button>
        </div>
      )}

      {/* Teams Grid */}
      {!teamsLoading && !teamsError && filteredTeams.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedTeams.map((team) => {
              const prospectCount = getTeamProspectCount(team);
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => onSelectTeam(team.id)}
                  className="group relative bg-white border border-slate-200 hover:border-slate-300 rounded-xl overflow-hidden text-left transition-all hover:shadow-sm cursor-pointer flex flex-col"
                >
                  <div
                    className="absolute inset-x-0 top-0 h-16 pointer-events-none"
                    aria-hidden="true"
                    style={{
                      background: `linear-gradient(100deg, ${team.color}36 0%, ${team.color}18 55%, ${team.alternateColor}22 100%)`,
                      maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 50%, transparent 100%)',
                      WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 50%, transparent 100%)',
                    }}
                  />
                  <div
                    className="absolute inset-x-0 top-0 h-1 pointer-events-none"
                    aria-hidden="true"
                    style={{
                      background: `linear-gradient(90deg, ${team.color} 0%, ${team.alternateColor}aa 100%)`,
                      opacity: 0.78,
                    }}
                  />
                  <div className="relative z-10 p-4 flex items-center gap-3.5 w-full">
                    <div className="w-12 h-12 rounded-lg bg-slate-50 border border-slate-200/70 flex items-center justify-center p-1.5 shrink-0">
                      <TeamLogo
                        abbr={team.abbreviation}
                        school={team.school}
                        src={team.logoUrl}
                        size="md"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors truncate">
                        {team.school}
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">
                        {team.mascot} · {team.conference}
                      </div>
                      <div className="mt-1.5 flex items-center gap-2 text-xs font-mono-data">
                        <span className="font-semibold text-slate-700">
                          {team.record}
                        </span>
                        {prospectCount > 0 && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-blue-600 font-semibold">
                              {prospectCount} ranked
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-600 shrink-0 transition-colors" />
                  </div>
                </button>
              );
            })}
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
    </div>
  );
}
