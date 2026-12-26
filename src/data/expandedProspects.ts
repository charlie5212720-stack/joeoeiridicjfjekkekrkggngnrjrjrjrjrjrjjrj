import type { CBBPosition, ClassYear, DraftTier, Prospect } from '../types';
import rawRows from './generatedCbbPlayers.json';

type CompactPlayerRow = [
  string, // 0: id slug
  string, // 1: espnId
  string, // 2: name
  string, // 3: school
  string, // 4: schoolAbbr
  string, // 5: conference
  string, // 6: teamId
  string, // 7: teamPrimary
  string, // 8: teamSecondary
  string, // 9: hometown
  CBBPosition, // 10: position
  ClassYear, // 11: classYear
  string, // 12: jersey
  number, // 13: heightInches
  number, // 14: weightLbs
  number, // 15: ppg
  number, // 16: rpg
  number, // 17: apg
  number, // 18: fgPct
  number, // 19: threePct
  number, // 20: ftPct
  number, // 21: spg
  number, // 22: bpg
  number, // 23: hasHeadshot (1 or 0)
];

function formatInches(inches: number): string {
  const ft = Math.floor(inches / 12);
  const rem = inches % 12;
  return `${ft}'${rem}`;
}

function getClassName(cls: ClassYear): string {
  if (cls === 'FR') return 'Freshman';
  if (cls === 'SO') return 'Sophomore';
  if (cls === 'JR') return 'Junior';
  return 'Senior';
}

function getRoleAndComp(
  pos: CBBPosition,
  ppg: number,
  rpg: number,
  apg: number,
  threePct: number,
  bpg: number
): { role: string; comp: string } {
  if (pos === 'C') {
    if (bpg >= 1.5) return { role: 'Rim Protector', comp: 'Walker Kessler' };
    if (rpg >= 8) return { role: 'Interior Center', comp: 'Ivica Zubac' };
    return { role: 'Lob Threat', comp: 'Daniel Gafford' };
  }
  if (pos === 'PF') {
    if (threePct >= 36) return { role: 'Stretch Forward', comp: 'Trey Murphy III' };
    if (apg >= 2.5) return { role: 'Playmaking Forward', comp: 'Kelly Olynyk' };
    return { role: 'Energy Forward', comp: 'Bobby Portis' };
  }
  if (pos === 'SF') {
    if (ppg >= 15) return { role: 'Scoring Wing', comp: 'Franz Wagner' };
    if (threePct >= 37) return { role: 'Perimeter Shooter', comp: 'Cam Johnson' };
    return { role: 'Wing Stopper', comp: 'Herbert Jones' };
  }
  if (pos === 'SG') {
    if (threePct >= 39) return { role: 'Perimeter Shooter', comp: 'Sam Hauser' };
    if (ppg >= 16) return { role: 'Scoring Guard', comp: 'Austin Reaves' };
    return { role: 'Combo Guard', comp: 'Kentavious Caldwell Pope' };
  }
  if (apg >= 5) return { role: 'Lead Guard', comp: 'Tyus Jones' };
  if (ppg >= 16) return { role: 'Scoring Guard', comp: 'Payton Pritchard' };
  return { role: 'Backup Point Guard', comp: 'Monte Morris' };
}

function getTierFromRank(rank: number): DraftTier {
  if (rank <= 14) return 'Lottery';
  if (rank <= 30) return 'First Round';
  if (rank <= 60) return 'Second Round';
  return 'Undrafted';
}

function getStarsFromRating(rating: number): number {
  if (rating >= 97.9) return 5;
  if (rating >= 95.0) return 4;
  if (rating >= 92.5) return 3;
  if (rating >= 89.0) return 2;
  return 1;
}

function buildTeamFits(pos: CBBPosition, role: string) {
  if (pos === 'C' || pos === 'PF') {
    return [
      {
        team: 'Oklahoma City Thunder',
        abbr: 'OKC',
        color: '#007AC1',
        reason: `Frontcourt depth fitting a ${role.toLowerCase()} role.`,
      },
      {
        team: 'Miami Heat',
        abbr: 'MIA',
        color: '#98002E',
        reason: 'Fits a physical roster that rewards toughness in the paint.',
      },
    ];
  }
  if (pos === 'SF') {
    return [
      {
        team: 'Toronto Raptors',
        abbr: 'TOR',
        color: '#CE1141',
        reason: 'Fits a long, athletic wing rotation beside Scottie Barnes.',
      },
      {
        team: 'Memphis Grizzlies',
        abbr: 'MEM',
        color: '#5D76A9',
        reason: 'Strong developmental landing spot for physical wings.',
      },
    ];
  }
  return [
    {
      team: 'Indiana Pacers',
      abbr: 'IND',
      color: '#002D62',
      reason: 'Fast backcourt system that rewards guard spacing and tempo.',
    },
    {
      team: 'Denver Nuggets',
      abbr: 'DEN',
      color: '#0E2240',
      reason: 'Needs steady guard decision making and open floor shooting.',
    },
  ];
}

// Deterministic pseudo-random offset from ESPN athlete id so combine measurables stay stable
function seededOffset(seedStr: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

const BASE_RANK_OFFSET = 44; // Follows the 43 curated prospects

const rows = rawRows as CompactPlayerRow[];
const posCounts: Record<CBBPosition, number> = { PG: 0, SG: 0, SF: 0, PF: 0, C: 0 };

export const EXPANDED_PROSPECTS: Prospect[] = rows.map((row, idx) => {
  const [
    id,
    espnId,
    name,
    school,
    schoolAbbr,
    conference,
    teamId,
    teamPrimary,
    teamSecondary,
    hometown,
    position,
    classYear,
    jersey,
    heightInches,
    weightLbs,
    ppg,
    rpg,
    apg,
    fgPct,
    threePct,
    ftPct,
    spg,
    bpg,
    hasHeadshot,
  ] = row;

  const rank = BASE_RANK_OFFSET + idx;
  posCounts[position] += 1;

  // Smooth realistic rating curve tapering from ~96.25 (#44) to ~87.10 (#1043)
  const t = idx / Math.max(1, rows.length - 1);
  const compositeRating = Math.round((96.25 - Math.pow(t, 0.88) * 9.15) * 100) / 100;
  const stars = getStarsFromRating(compositeRating);
  const draftTier = getTierFromRank(rank);
  const { role, comp } = getRoleAndComp(position, ppg, rpg, apg, threePct, bpg);

  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const r1 = seededOffset(espnId, 11);
  const r2 = seededOffset(espnId, 23);
  const r3 = seededOffset(espnId, 37);

  const wingBonus = position === 'C' ? 5.0 : position === 'PF' ? 4.5 : position === 'SF' ? 4.0 : 3.0;
  const wingspanInches = Math.round((heightInches + wingBonus + (r1 - 0.35) * 3.0) * 2) / 2;
  const standingReachInches = Math.round((heightInches * 1.32 + (wingspanInches - heightInches) * 0.4) * 2) / 2;
  const baseVert = position === 'C' ? 32.5 : position === 'PF' ? 35.0 : 37.5;
  const maxVerticalInches = Math.round((baseVert + (r2 - 0.4) * 5.0) * 10) / 10;
  const standingVerticalInches = Math.round((maxVerticalInches - 6.2 - r3 * 1.4) * 10) / 10;
  const baseAgility = position === 'C' ? 11.45 : position === 'PF' ? 11.0 : position === 'SF' ? 10.75 : 10.48;
  const laneAgilitySeconds = Math.round((baseAgility + (r1 - 0.5) * 0.42) * 100) / 100;
  const baseSprint = position === 'C' ? 3.36 : position === 'PF' ? 3.24 : 3.12;
  const threeQuarterSprintSeconds = Math.round((baseSprint + (r2 - 0.5) * 0.16) * 100) / 100;
  const handSizeInches = Math.round(((position === 'C' ? 10.0 : position === 'PF' ? 9.5 : 8.75) + (r3 - 0.5) * 0.75) * 4) / 4;

  const nilValuationMillions = Math.round(Math.max(0.08, Math.pow(1 - t, 1.8) * 1.25) * 100) / 100;
  const nilDisplay =
    nilValuationMillions >= 1
      ? `$${nilValuationMillions.toFixed(1)}M`
      : `$${Math.round(nilValuationMillions * 1000)}K`;

  const fourthStat =
    bpg >= 1.4 && (position === 'C' || position === 'PF')
      ? { label: 'BPG', value: bpg.toFixed(1) }
      : threePct >= 36 && ppg >= 10
        ? { label: '3P%', value: threePct.toFixed(1) }
        : spg >= 1.6
          ? { label: 'SPG', value: spg.toFixed(1) }
          : { label: 'FG%', value: fgPct.toFixed(1) };

  const switchabilityGrade = Math.min(9, Math.max(4, Math.round(5 + (spg * 0.9) + (position === 'SF' || position === 'PF' ? 1 : 0))));
  const playmakingGrade = Math.min(9, Math.max(3, Math.round(3.5 + apg * 0.85)));
  const shootingGrade = Math.min(9, Math.max(3, Math.round(3.5 + threePct * 0.12)));

  const drift = Math.round((r1 - 0.5) * 14);
  const draftProjection =
    rank <= 60 ? `Second Round (#${rank})` : `Undrafted Free Agent (#${rank})`;

  return {
    id,
    espnId,
    photoUrl:
      hasHeadshot === 1
        ? `https://a.espncdn.com/i/headshots/mens-college-basketball/players/full/${espnId}.png`
        : '',
    logoUrl: teamId
      ? `https://a.espncdn.com/i/teamlogos/ncaa/500/${teamId}.png`
      : undefined,
    name,
    initials: initials || 'CB',
    jersey,
    school,
    schoolAbbr,
    conference,
    teamPrimary,
    teamSecondary,
    teamAccent: '#2563EB',
    hometown,
    highSchool: school,
    position,
    classYear,
    statusNote: `${getClassName(classYear)} · ${conference}`,
    updatedDate: 'Dec 25, 2026',
    compositeRating,
    stars,
    nationalRank: rank,
    positionRank: posCounts[position] + 8,
    stateRank: 1,
    draftRank: rank,
    draftProjection,
    draftTier,
    nilValuationMillions,
    nilDisplay,
    rookieContractEst: rank <= 60 ? '$2.0M / yr' : 'Undrafted',
    nbaRole: role,
    nbaComp: comp,
    switchabilityGrade,
    playmakingGrade,
    shootingGrade,
    seasonLabel: '2026/27',
    seasonStats: [
      { label: 'PPG', value: ppg.toFixed(1) },
      { label: 'RPG', value: rpg.toFixed(1) },
      { label: 'APG', value: apg.toFixed(1) },
      fourthStat,
    ],
    shootingSplits: `${fgPct.toFixed(1)}% FG · ${threePct.toFixed(1)}% 3P · ${ftPct.toFixed(1)}% FT`,
    metrics: {
      heightInches,
      heightDisplay: formatInches(heightInches),
      weightLbs,
      wingspanInches,
      wingspanDisplay: formatInches(wingspanInches),
      standingReachInches,
      standingReachDisplay: formatInches(standingReachInches),
      standingVerticalInches,
      maxVerticalInches,
      laneAgilitySeconds,
      threeQuarterSprintSeconds,
      handSizeInches,
    },
    summary: `2026/27 Division I ${getClassName(classYear).toLowerCase()} at ${school} (${conference}) averaging ${ppg.toFixed(1)} PPG, ${rpg.toFixed(1)} RPG, and ${apg.toFixed(1)} APG on ${fgPct.toFixed(1)}% shooting from the floor. Projects as a ${role.toLowerCase()} tracking against ${comp}.`,
    strengths: [
      `Produces ${ppg.toFixed(1)} PPG, ${rpg.toFixed(1)} RPG, and ${apg.toFixed(1)} APG in the ${conference}`,
      `Shooting splits of ${fgPct.toFixed(1)}% FG / ${threePct.toFixed(1)}% 3P / ${ftPct.toFixed(1)}% FT`,
      `${formatInches(heightInches)}, ${weightLbs} lbs frame projecting cleanly as a ${role.toLowerCase()}`,
    ],
    concerns: [
      'Must sustain efficiency against NBA length on both ends of the floor',
      'Projected combine numbers pending official pre draft testing',
    ],
    teamFits: buildTeamFits(position, role),
    stockTrend: [
      { month: 'Jul', rank: Math.max(44, rank + Math.abs(drift) + 8) },
      { month: 'Aug', rank: Math.max(44, rank + Math.abs(drift) + 6) },
      { month: 'Sep', rank: Math.max(44, rank + Math.abs(drift) + 4) },
      { month: 'Oct', rank: Math.max(44, rank + Math.round(Math.abs(drift) / 2) + 2) },
      { month: 'Nov', rank: Math.max(44, rank + 1) },
      { month: 'Dec', rank },
    ],
    trending: false,
    trendingDelta: Math.max(0, drift),
  };
});
