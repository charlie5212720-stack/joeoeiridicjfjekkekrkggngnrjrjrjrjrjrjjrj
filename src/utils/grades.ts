import type { Prospect } from '../types';

export interface DraftGradeInfo {
  letter: string;
  label: string;
  toneClass: string;
}

export interface ScoreBreakdown {
  overall: number;
  production: number;
  athleticism: number;
  efficiency: number;
}

const POWER_CONFERENCES = new Set(['SEC', 'Big Ten', 'Big 12', 'ACC', 'Big East']);
const STRONG_MID_MAJORS = new Set([
  'Pac-12',
  'WCC',
  'A10',
  'A-10',
  'Atlantic 10',
  'Mountain West',
  'American',
  'MVC',
  'Missouri Valley',
]);

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function readStat(prospect: Prospect, label: string): number {
  const hit = prospect.seasonStats.find((s) => s.label.toUpperCase() === label.toUpperCase());
  if (!hit) return 0;
  const n = Number.parseFloat(hit.value);
  return Number.isFinite(n) ? n : 0;
}

function parseSplit(splits: string, key: 'FG' | '3P' | 'FT'): number {
  const re = new RegExp(`([\\d.]+)%\\s*${key}`, 'i');
  const m = re.exec(splits || '');
  return m ? Number.parseFloat(m[1]) || 0 : 0;
}

/**
 * NFL Combine–style performance & athleticism draft score (45.0 – 92.0 realistic scale).
 * Combines:
 *  - Production Score (52%): PPG, RPG, APG, SPG/BPG scaled by conference strength
 *  - Athleticism Score (26%): position-normalized wingspan, vertical, lane agility, 3/4 sprint, size
 *  - Efficiency & Age Context (22%): FG%, 3P%, FT%, and class-year projection upside
 */
export function getScoreBreakdown(prospect: Prospect): ScoreBreakdown {
  const ppg = readStat(prospect, 'PPG');
  const rpg = readStat(prospect, 'RPG');
  const apg = readStat(prospect, 'APG');
  const spg = readStat(prospect, 'SPG');
  const bpg = readStat(prospect, 'BPG');

  const fg = readStat(prospect, 'FG%') || parseSplit(prospect.shootingSplits, 'FG') || 44;
  const three = readStat(prospect, '3P%') || parseSplit(prospect.shootingSplits, '3P') || 32;
  const ft = parseSplit(prospect.shootingSplits, 'FT') || 73;

  const isPower = POWER_CONFERENCES.has(prospect.conference);
  const isStrongMid = STRONG_MID_MAJORS.has(prospect.conference);
  const confMult = isPower ? 1.07 : isStrongMid ? 0.96 : 0.85;
  const confAdj = isPower ? 6.5 : isStrongMid ? 1.0 : -4.5;

  // Production Score (38 – 93)
  const rawProd =
    ppg * 1.68 +
    rpg * 1.95 +
    apg * 2.55 +
    spg * 4.0 +
    bpg * 4.4;
  const production = clamp(21 + rawProd * 0.82 * confMult + confAdj * 0.55, 38, 93);

  // Position-normalized Athleticism / Combine Score (45 – 93) so every position centers around ~66
  const {
    heightInches,
    wingspanInches,
    maxVerticalInches,
    laneAgilitySeconds,
    threeQuarterSprintSeconds,
  } = prospect.metrics;
  const wingDiff = wingspanInches - heightInches;

  const posBase =
    prospect.position === 'C'
      ? { h: 83, w: 5.0, v: 32.5, ag: 11.45, sp: 3.36 }
      : prospect.position === 'PF'
        ? { h: 80.5, w: 4.5, v: 35.0, ag: 11.0, sp: 3.24 }
        : prospect.position === 'SF'
          ? { h: 78.5, w: 4.0, v: 37.5, ag: 10.75, sp: 3.12 }
          : prospect.position === 'SG'
            ? { h: 76.5, w: 3.2, v: 37.5, ag: 10.48, sp: 3.12 }
            : { h: 74, w: 3.0, v: 37.5, ag: 10.45, sp: 3.10 };

  const heightBonus = clamp((heightInches - posBase.h) * 2.2, -6, 6);
  const wingBonus = clamp((wingDiff - posBase.w) * 2.8, -6, 8);
  const vertScore = clamp((maxVerticalInches - posBase.v) * 2.0, -9, 11);
  const agilityScore = clamp((posBase.ag - laneAgilitySeconds) * 16, -9, 10);
  const sprintScore = clamp((posBase.sp - threeQuarterSprintSeconds) * 34, -8, 9);

  const athleticism = clamp(65 + heightBonus + wingBonus + vertScore + agilityScore + sprintScore, 45, 93);

  // Efficiency & Projection Context Score (36 – 92)
  const isBig = prospect.position === 'C' || prospect.position === 'PF';
  const fgAdj = clamp((fg - 43.5) * 0.95, -13, 14);
  const threeAdj = isBig
    ? clamp((three - 30) * 0.55, -5, 9)
    : clamp((three - 33.5) * 0.85, -10, 11);
  const ftAdj = clamp((ft - 73) * 0.4, -8, 8);
  const classAdj =
    prospect.classYear === 'FR'
      ? 9.0
      : prospect.classYear === 'SO'
        ? 4.8
        : prospect.classYear === 'JR'
          ? 1.5
          : -1.5;

  const efficiency = clamp(56 + fgAdj + threeAdj + ftAdj + classAdj + confAdj * 0.45, 36, 92);

  // Blended NFL Combine–style Overall Draft Score
  let overall = production * 0.52 + athleticism * 0.26 + efficiency * 0.22;

  // Mild top-end projection calibration so lottery freshmen accurately stand out
  if (prospect.draftRank <= 5) overall += 3.5;
  else if (prospect.draftRank <= 14) overall += 1.8;

  const clampedOverall = round1(clamp(overall, 44.0, 92.5));

  return {
    overall: clampedOverall,
    production: round1(production),
    athleticism: round1(athleticism),
    efficiency: round1(efficiency),
  };
}

export function getDraftGrade(score: number): DraftGradeInfo {
  if (score >= 86) {
    return {
      letter: 'A+',
      label: 'Top 5 Talent',
      toneClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    };
  }
  if (score >= 81) {
    return {
      letter: 'A',
      label: 'Year One Starter',
      toneClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    };
  }
  if (score >= 76) {
    return {
      letter: 'A-',
      label: 'Lottery Upside',
      toneClass: 'text-blue-700 bg-blue-50 border-blue-200',
    };
  }
  if (score >= 71) {
    return {
      letter: 'B+',
      label: 'First Round Contributor',
      toneClass: 'text-blue-700 bg-blue-50 border-blue-200',
    };
  }
  if (score >= 66) {
    return {
      letter: 'B',
      label: 'Second Round Rotation',
      toneClass: 'text-slate-700 bg-slate-100 border-slate-200',
    };
  }
  if (score >= 61) {
    return {
      letter: 'B-',
      label: 'Developmental Backup',
      toneClass: 'text-slate-700 bg-slate-100 border-slate-200',
    };
  }
  if (score >= 56) {
    return {
      letter: 'C+',
      label: 'Rotation Depth',
      toneClass: 'text-amber-800 bg-amber-50 border-amber-200',
    };
  }
  if (score >= 51) {
    return {
      letter: 'C',
      label: 'Priority Free Agent',
      toneClass: 'text-amber-800 bg-amber-50 border-amber-200',
    };
  }
  if (score >= 47) {
    return {
      letter: 'C-',
      label: 'Camp Invite',
      toneClass: 'text-slate-600 bg-slate-100 border-slate-200',
    };
  }
  return {
    letter: 'D',
    label: 'Long Term Watchlist',
    toneClass: 'text-slate-600 bg-slate-100 border-slate-200',
  };
}

export interface EvaluationAttributes {
  scoring: number;
  defense: number;
  athleticism: number;
  shooting: number;
  potential: number;
  playmaking: number;
}

export function getPositionLabel(pos: Prospect['position']): string {
  switch (pos) {
    case 'PG':
      return 'Point Guard';
    case 'SG':
      return 'Shooting Guard';
    case 'SF':
      return 'Wing Forward';
    case 'PF':
      return 'Power Forward';
    case 'C':
      return 'Center';
  }
}

export function getEvaluationAttributes(prospect: Prospect): EvaluationAttributes {
  const breakdown = getScoreBreakdown(prospect);
  const ppg = readStat(prospect, 'PPG');
  const spg = readStat(prospect, 'SPG');
  const bpg = readStat(prospect, 'BPG');
  const three = readStat(prospect, '3P%') || parseSplit(prospect.shootingSplits, '3P') || 32;
  const ft = parseSplit(prospect.shootingSplits, 'FT') || 73;

  const isPower = POWER_CONFERENCES.has(prospect.conference);
  const confBonus = isPower ? 4 : STRONG_MID_MAJORS.has(prospect.conference) ? 1 : -2;

  const scoring = Math.round(
    clamp(48 + ppg * 1.95 + (breakdown.efficiency - 55) * 0.35 + confBonus, 50, 98)
  );

  const wingBonus = (prospect.metrics.wingspanInches - prospect.metrics.heightInches) * 1.1;
  const defense = Math.round(
    clamp(
      46 +
        prospect.switchabilityGrade * 3.8 +
        spg * 4.2 +
        bpg * 4.5 +
        wingBonus +
        confBonus * 0.5,
      50,
      98
    )
  );

  const athleticism = Math.round(clamp(breakdown.athleticism + 2, 50, 98));

  const shooting = Math.round(
    clamp(
      44 +
        prospect.shootingGrade * 3.6 +
        (three - 30) * 0.65 +
        (ft - 70) * 0.25,
      48,
      98
    )
  );

  const classUpside =
    prospect.classYear === 'FR'
      ? 8
      : prospect.classYear === 'SO'
        ? 4
        : prospect.classYear === 'JR'
          ? 0
          : -3;
  const rankBoost = prospect.draftRank <= 14 ? (15 - prospect.draftRank) * 0.45 : 0;
  const potential = Math.round(
    clamp(prospect.compositeRating * 0.88 + 8 + classUpside + rankBoost, 52, 99)
  );

  const apg = readStat(prospect, 'APG');
  const playmaking = Math.round(
    clamp(44 + prospect.playmakingGrade * 4.1 + apg * 2.1, 48, 98)
  );

  return {
    scoring,
    defense,
    athleticism,
    shooting,
    potential,
    playmaking,
  };
}

