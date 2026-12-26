import type { NBATeamSlot, Prospect } from '../types';

export interface PickGradeResult {
  letter: string;
  score: number;
  verdict: string;
  toneClass: string;
  fitScore: number;
  valueScore: number;
  talentScore: number;
  fitLabel: string;
  valueLabel: string;
  reasons: string[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function extractCoreNeed(text: string): string {
  return text.split(/\s+(?:to|beside|next to|behind|around|with)\b/i)[0].toLowerCase();
}

function roleMatchesCategory(text: string, pos: Prospect['position'], role: string): boolean {
  const t = extractCoreNeed(text);
  const r = role.toLowerCase();
  const isGuardNeed = /\b(guard|shooter|creator|scorer|defender)\b/.test(t);
  const isWingNeed = /\b(wing|forward|scorer|stopper|shooter)\b/.test(t);
  const isBigNeed = /\b(big|center|rim|protector|stretch forward)\b/.test(t);

  if (isGuardNeed && (pos === 'PG' || pos === 'SG' || /\b(guard|shooter)\b/.test(r))) {
    return true;
  }
  if (
    isWingNeed &&
    (pos === 'SF' ||
      (pos === 'SG' && /\bwing\b/.test(r)) ||
      (pos === 'PF' && /\bforward\b/.test(r)) ||
      /\bwing\b/.test(r))
  ) {
    return true;
  }
  if (
    isBigNeed &&
    (pos === 'C' || pos === 'PF' || /\b(big|center|protector|lob|forward)\b/.test(r))
  ) {
    return true;
  }
  return false;
}

function scoreToLetter(score: number): { letter: string; toneClass: string } {
  if (score >= 91) return { letter: 'A+', toneClass: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
  if (score >= 86) return { letter: 'A', toneClass: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
  if (score >= 81) return { letter: 'A-', toneClass: 'text-blue-700 bg-blue-50 border-blue-200' };
  if (score >= 76) return { letter: 'B+', toneClass: 'text-blue-700 bg-blue-50 border-blue-200' };
  if (score >= 71) return { letter: 'B', toneClass: 'text-slate-700 bg-slate-100 border-slate-200' };
  if (score >= 66) return { letter: 'B-', toneClass: 'text-slate-700 bg-slate-100 border-slate-200' };
  if (score >= 60) return { letter: 'C+', toneClass: 'text-amber-800 bg-amber-50 border-amber-200' };
  if (score >= 52) return { letter: 'C', toneClass: 'text-amber-800 bg-amber-50 border-amber-200' };
  return { letter: 'D', toneClass: 'text-red-700 bg-red-50 border-red-200' };
}

export function evaluateDraftPick(
  slot: NBATeamSlot,
  prospect: Prospect,
  bestAvailableScore: number
): PickGradeResult {
  const reasons: string[] = [];

  // 1. TEAM FIT (0 to 100)
  const exactPreferred = slot.preferredRoles.includes(prospect.nbaRole);
  const directPrimary =
    extractCoreNeed(slot.primaryNeed).includes(prospect.nbaRole.toLowerCase());
  const directSecondary =
    extractCoreNeed(slot.secondaryNeed).includes(prospect.nbaRole.toLowerCase());
  const explicitTeamFit = prospect.teamFits.find(
    (tf) => tf.abbr === slot.abbr || tf.team === slot.team
  );
  const matchesPrimaryCat = roleMatchesCategory(slot.primaryNeed, prospect.position, prospect.nbaRole);
  const matchesSecondaryCat = roleMatchesCategory(slot.secondaryNeed, prospect.position, prospect.nbaRole);

  let fitScore = 58;
  let fitLabel = 'Low Roster Overlap';

  if (directPrimary || (exactPreferred && explicitTeamFit)) {
    fitScore = 95;
    fitLabel = 'Ideal Roster Fit';
    reasons.push(
      explicitTeamFit
        ? explicitTeamFit.reason
        : `Direct answer to ${slot.city}'s top need: ${slot.primaryNeed}.`
    );
  } else if (exactPreferred || directSecondary) {
    fitScore = 88;
    fitLabel = 'Strong Role Fit';
    reasons.push(
      `Fits ${slot.city}'s roster as a ${prospect.nbaRole.toLowerCase()}.`
    );
  } else if (matchesPrimaryCat) {
    fitScore = 80;
    fitLabel = 'Good Positional Fit';
    reasons.push(
      `Addresses ${slot.city}'s need for a ${extractCoreNeed(slot.primaryNeed)}.`
    );
  } else if (matchesSecondaryCat || explicitTeamFit) {
    fitScore = 73;
    fitLabel = 'Solid Depth Fit';
    reasons.push(
      explicitTeamFit
        ? explicitTeamFit.reason
        : `Helps fill ${slot.city}'s secondary need: ${slot.secondaryNeed}.`
    );
  } else {
    fitScore = 54;
    fitLabel = 'Awkward Roster Fit';
    reasons.push(
      `${slot.team} are primarily looking for a ${extractCoreNeed(slot.primaryNeed)}.`
    );
  }

  const scheme = slot.schemeNote.toLowerCase();
  if (
    (scheme.includes('shooting') || scheme.includes('spacing') || scheme.includes('room')) &&
    prospect.shootingGrade >= 8
  ) {
    fitScore += 4;
    reasons.push(`Outside shooting (${prospect.shootingGrade}/10) helps ${slot.abbr} space the floor.`);
  } else if (
    (scheme.includes('defense') || scheme.includes('stopper') || scheme.includes('switch')) &&
    prospect.switchabilityGrade >= 8
  ) {
    fitScore += 4;
    reasons.push(`Defensive versatility (${prospect.switchabilityGrade}/10) fits ${slot.abbr} cleanly.`);
  } else if (
    (scheme.includes('passing') || scheme.includes('moving') || scheme.includes('creation')) &&
    prospect.playmakingGrade >= 8
  ) {
    fitScore += 4;
    reasons.push(`Playmaking feel (${prospect.playmakingGrade}/10) boosts ${slot.abbr}'s offense.`);
  }

  const gapText = slot.teamGaps.join(' ').toLowerCase();
  const lacksHeightOrSize = /\b(height|length|size|rim protection|interior)\b/.test(gapText);
  if (lacksHeightOrSize) {
    const h = prospect.metrics.heightInches;
    const w = prospect.metrics.wingspanInches;
    const pos = prospect.position;
    const hasStrongSize =
      (pos === 'PG' && (h >= 76 || w >= 79)) ||
      (pos === 'SG' && (h >= 77 || w >= 81)) ||
      (pos === 'SF' && (h >= 79 || w >= 83)) ||
      (pos === 'PF' && (h >= 81 || w >= 85)) ||
      (pos === 'C' && (h >= 83 || w >= 87));
    const isUndersized =
      (pos === 'PG' && h <= 73) ||
      (pos === 'SG' && h <= 75) ||
      (pos === 'SF' && h <= 77) ||
      (pos === 'PF' && h <= 79) ||
      (pos === 'C' && h <= 81);

    if (hasStrongSize) {
      fitScore += 4;
      reasons.push(
        `${prospect.metrics.heightDisplay} frame with a ${prospect.metrics.wingspanDisplay} wingspan helps address ${slot.abbr}'s lack of size.`
      );
    } else if (isUndersized) {
      fitScore -= 4;
      reasons.push(
        `At ${prospect.metrics.heightDisplay}, he does not directly solve ${slot.abbr}'s need for added height and length.`
      );
    }
  }

  fitScore = clamp(Math.round(fitScore), 42, 99);

  // 2. DRAFT VALUE
  const rankDelta = slot.pick - prospect.draftRank;
  const scoreGap = prospect.compositeRating - bestAvailableScore;

  let valueScore = 80;
  let valueLabel = 'Right on Consensus';

  if (rankDelta >= 4) {
    valueScore = clamp(92 + Math.min(7, rankDelta - 4), 92, 99);
    valueLabel = 'Major Steal';
    reasons.push(`Projected #${prospect.draftRank} prospect falls to pick #${slot.pick} (+${rankDelta} value spots).`);
  } else if (rankDelta >= 1) {
    valueScore = 85 + rankDelta * 2;
    valueLabel = 'Great Value';
    reasons.push(`Strong board value getting projected #${prospect.draftRank} talent at #${slot.pick}.`);
  } else if (rankDelta >= -2) {
    valueScore = 79 + rankDelta * 2;
    valueLabel = 'On Target';
    reasons.push(`Drafted right in line with consensus projection (#${prospect.draftRank}).`);
  } else if (rankDelta >= -6) {
    valueScore = clamp(72 + (rankDelta + 2) * 3, 56, 74);
    valueLabel = 'Slight Reach';
    reasons.push(`Picked ${Math.abs(rankDelta)} spots ahead of #${prospect.draftRank} consensus rank.`);
  } else {
    valueScore = clamp(54 + (rankDelta + 6) * 1.4, 28, 54);
    valueLabel = 'Big Reach';
    reasons.push(`Major reach compared to #${prospect.draftRank} draft projection.`);
  }

  if (scoreGap <= -6) {
    valueScore = clamp(valueScore - 8, 25, 99);
  } else if (scoreGap >= -1 && bestAvailableScore > 0) {
    valueScore = clamp(valueScore + 3, 25, 99);
  }
  valueScore = clamp(Math.round(valueScore), 25, 99);

  // 3. PROSPECT TALENT & UPSIDE
  const rawTalent = 45 + (prospect.compositeRating - 52) * 1.65;
  const ageBonus =
    prospect.classYear === 'FR'
      ? 5
      : prospect.classYear === 'SO'
        ? 2.5
        : prospect.classYear === 'JR'
          ? 0.5
          : -1;
  const talentScore = clamp(Math.round(rawTalent + ageBonus), 35, 98);

  if (prospect.classYear === 'FR') {
    reasons.push(`Freshman upside at ${prospect.school} with a ${prospect.compositeRating.toFixed(1)} Draft Score.`);
  } else if (prospect.classYear === 'SR') {
    reasons.push(`Experienced senior ready to play early (Draft Score ${prospect.compositeRating.toFixed(1)}).`);
  } else {
    reasons.push(`Carries a ${prospect.compositeRating.toFixed(1)} Draft Score entering 2027.`);
  }

  const totalScore = Math.round(fitScore * 0.42 + valueScore * 0.38 + talentScore * 0.20);
  const { letter, toneClass } = scoreToLetter(totalScore);

  let verdict = 'Solid Selection';
  if (totalScore >= 90) verdict = 'Home Run Pick';
  else if (totalScore >= 84) verdict = 'High Value Pick';
  else if (totalScore >= 76) verdict = 'Strong Selection';
  else if (totalScore >= 68) verdict = 'Workable Gamble';
  else if (totalScore >= 58) verdict = 'Risky Reach';
  else verdict = 'Major Reach';

  return {
    letter,
    score: totalScore,
    verdict,
    toneClass,
    fitScore,
    valueScore,
    talentScore,
    fitLabel,
    valueLabel,
    reasons: reasons.slice(0, 4),
  };
}
