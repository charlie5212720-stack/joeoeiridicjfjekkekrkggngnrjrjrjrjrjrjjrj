import type { NBATeamSlot, Prospect } from '../types';
import { evaluateDraftPick } from './pickGrade';

export const LOTTERY_PICK_VALUES: Record<number, number> = {
  1: 3000,
  2: 2600,
  3: 2200,
  4: 1900,
  5: 1680,
  6: 1500,
  7: 1350,
  8: 1220,
  9: 1100,
  10: 1000,
  11: 920,
  12: 850,
  13: 790,
  14: 740,
};

export function getPickValue(pick: number): number {
  return LOTTERY_PICK_VALUES[pick] ?? Math.max(500, 740 - (pick - 14) * 35);
}

export function getFutureFirstValue(basePick: number): number {
  if (basePick <= 4) return 1080;
  if (basePick <= 9) return 900;
  return 740;
}

export function getFutureSecondValue(): number {
  return 260;
}

export interface IncomingTradeOffer {
  id: string;
  partnerSlot: NBATeamSlot;
  partnerPicks: number[];
  includeFutureFirst: boolean;
  includeFutureSecond: boolean;
  partnerValue: number;
  targetValue: number;
  pitch: string;
}

export function generateIncomingTradeOffers(
  onTheClock: NBATeamSlot,
  remainingSlots: NBATeamSlot[],
  alreadyPickedCount: number
): IncomingTradeOffer[] {
  const targetVal = getPickValue(onTheClock.pick);
  const offers: IncomingTradeOffer[] = [];

  // Eligible teams are later-picking teams that have not picked yet or still own an unpicked slot
  const candidates = remainingSlots.filter(
    (s) => s.pick > onTheClock.pick && s.abbr !== onTheClock.abbr
  );

  // Deduplicate by team abbr, taking their earliest remaining pick
  const seenAbbr = new Set<string>();
  const uniquePartners: NBATeamSlot[] = [];
  for (const slot of candidates) {
    if (!seenAbbr.has(slot.abbr)) {
      seenAbbr.add(slot.abbr);
      uniquePartners.push(slot);
    }
  }

  for (const partner of uniquePartners) {
    if (partner.pick - onTheClock.pick > 8) continue;
    const pVal = getPickValue(partner.pick);
    const futureFirstVal = getFutureFirstValue(partner.pick);
    const futureSecondVal = getFutureSecondValue();

    // Case 1: Partner owns another lottery pick later on, or bundles 2028 1st + 2028 2nd
    const secondLotPick = remainingSlots.find(
      (s) => s.abbr === partner.abbr && s.pick !== partner.pick && s.pick > onTheClock.pick
    );

    if (secondLotPick) {
      const combined = pVal + getPickValue(secondLotPick.pick);
      if (combined >= targetVal * 0.9) {
        offers.push({
          id: `offer-${partner.abbr}-${onTheClock.pick}`,
          partnerSlot: partner,
          partnerPicks: [partner.pick, secondLotPick.pick],
          includeFutureFirst: false,
          includeFutureSecond: false,
          partnerValue: combined,
          targetValue: targetVal,
          pitch: `${partner.team} want to move up to #${onTheClock.pick} using both lottery picks`,
        });
        continue;
      }
    }

    const withFirst = pVal + futureFirstVal;
    const withFirstAndSecond = withFirst + futureSecondVal;

    if (withFirst >= targetVal * 0.92) {
      const useSecond = withFirst < targetVal * 0.98 && alreadyPickedCount < 10;
      offers.push({
        id: `offer-${partner.abbr}-${onTheClock.pick}`,
        partnerSlot: partner,
        partnerPicks: [partner.pick],
        includeFutureFirst: true,
        includeFutureSecond: useSecond,
        partnerValue: useSecond ? withFirstAndSecond : withFirst,
        targetValue: targetVal,
        pitch: `${partner.city} eyeing ${partner.primaryNeed.toLowerCase()}`,
      });
    } else if (withFirstAndSecond >= targetVal * 0.9) {
      offers.push({
        id: `offer-${partner.abbr}-${onTheClock.pick}`,
        partnerSlot: partner,
        partnerPicks: [partner.pick],
        includeFutureFirst: true,
        includeFutureSecond: true,
        partnerValue: withFirstAndSecond,
        targetValue: targetVal,
        pitch: `${partner.city} looking to jump ahead for a top target`,
      });
    }

    if (offers.length >= 2) break;
  }

  return offers;
}

export interface TradeEvaluationResult {
  userPoints: number;
  partnerPoints: number;
  acceptanceChance: number;
  verdictLabel: string;
  accepted: boolean;
  reason: string;
}

export function evaluateTradeProposal(params: {
  userTeamName: string;
  partnerTeamName: string;
  userPicks: number[];
  partnerPicks: number[];
  userFutureFirst: boolean;
  userFutureSecond: boolean;
  partnerFutureFirst: boolean;
  partnerFutureSecond: boolean;
  userBasePick: number;
  partnerBasePick: number;
}): TradeEvaluationResult {
  const {
    userTeamName,
    partnerTeamName,
    userPicks,
    partnerPicks,
    userFutureFirst,
    userFutureSecond,
    partnerFutureFirst,
    partnerFutureSecond,
    userBasePick,
    partnerBasePick,
  } = params;

  const userPoints =
    userPicks.reduce((sum, p) => sum + getPickValue(p), 0) +
    (userFutureFirst ? getFutureFirstValue(userBasePick) : 0) +
    (userFutureSecond ? getFutureSecondValue() : 0);

  const partnerPoints =
    partnerPicks.reduce((sum, p) => sum + getPickValue(p), 0) +
    (partnerFutureFirst ? getFutureFirstValue(partnerBasePick) : 0) +
    (partnerFutureSecond ? getFutureSecondValue() : 0);

  if (userPoints === 0 || partnerPoints === 0) {
    return {
      userPoints,
      partnerPoints,
      acceptanceChance: 0,
      verdictLabel: 'Add Picks to Both Sides',
      accepted: false,
      reason: 'Select at least one asset on each side to evaluate this trade.',
    };
  }

  // From partner's perspective: they receive userPoints and give up partnerPoints
  const ratio = userPoints / partnerPoints;
  let chance = 50;
  if (ratio >= 1.15) chance = 98;
  else if (ratio >= 1.05) chance = 90;
  else if (ratio >= 1.0) chance = 81;
  else if (ratio >= 0.96) chance = 68;
  else if (ratio >= 0.92) chance = 48;
  else if (ratio >= 0.85) chance = 26;
  else chance = 10;

  let verdictLabel = 'Unlikely';
  if (chance >= 85) verdictLabel = 'Likely Accepted';
  else if (chance >= 68) verdictLabel = 'Fair Value';
  else if (chance >= 45) verdictLabel = 'Borderline';

  const accepted = chance >= 68;
  const topPartnerPick = partnerPicks.length > 0 ? Math.min(...partnerPicks) : partnerBasePick;

  const reason = accepted
    ? `${partnerTeamName} accepted the deal (${userPoints.toLocaleString()} vs ${partnerPoints.toLocaleString()} draft value points).`
    : ratio >= 0.9
      ? `${partnerTeamName} want slightly more value to move off Pick #${topPartnerPick}. Try adding a 2028 2nd Round pick.`
      : `${userTeamName} need to send stronger draft capital to match ${partnerTeamName}'s pick value.`;

  return {
    userPoints,
    partnerPoints,
    acceptanceChance: chance,
    verdictLabel,
    accepted,
    reason,
  };
}

export function selectCpuProspect(
  slot: NBATeamSlot,
  available: Prospect[],
  needsWeight: number
): Prospect | null {
  if (available.length === 0) return null;
  const sortedByRank = [...available].sort((a, b) => a.draftRank - b.draftRank);
  const candidates = sortedByRank.slice(0, 10);
  const bestAvailScore = candidates.reduce(
    (max, p) => Math.max(max, p.compositeRating),
    0
  );

  // needsWeight: 0 (Best Available) -> 100 (Team Needs Focus)
  const w = Math.max(0, Math.min(1, needsWeight / 100));

  let best = candidates[0];
  let bestScore = -Infinity;

  for (const candidate of candidates) {
    const rankScore = Math.max(20, 100 - Math.max(0, candidate.draftRank - slot.pick) * 6.5);
    const fitEval = evaluateDraftPick(slot, candidate, bestAvailScore);
    const combined = rankScore * (1 - w * 0.55) + fitEval.fitScore * (w * 0.55);

    if (combined > bestScore) {
      bestScore = combined;
      best = candidate;
    }
  }

  return best;
}
