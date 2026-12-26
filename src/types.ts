export type CBBPosition = 'PG' | 'SG' | 'SF' | 'PF' | 'C';

export type PositionFilter = 'ALL' | 'PG' | 'SG' | 'SF' | 'PF' | 'C';

export type ClassYear = 'FR' | 'SO' | 'JR' | 'SR';

export type ViewMode = 'prospects' | 'rosters' | 'profile' | 'bigboard' | 'combine' | 'compare' | 'mockdraft';

export type SortOption = 'name' | 'rating' | 'draftRank' | 'vertical' | 'laneAgility' | 'nil' | 'height';

export type DraftTier = 'Lottery' | 'First Round' | 'Second Round' | 'Undrafted';

export interface CBBTeamSummary {
  id: string;
  name: string;
  school: string;
  mascot: string;
  abbreviation: string;
  conference: string;
  color: string;
  alternateColor: string;
  logoUrl: string;
  record: string;
  wins: number;
  losses: number;
}

export interface CBBRosterAthlete {
  id: string;
  name: string;
  initials: string;
  jersey: string;
  position: string;
  classYear: string;
  heightDisplay: string;
  heightInches: number;
  weightDisplay: string;
  hometown: string;
  photoUrl: string;
  injuryStatus: string | null;
}

export interface CBBRosterPayload {
  team: {
    id: string;
    displayName: string;
    location: string;
    name: string;
    abbreviation: string;
    color: string;
    logoUrl: string;
    recordSummary: string;
    seasonSummary: string;
    standingSummary: string;
  };
  coach: string | null;
  seasonLabel: string;
  athletes: CBBRosterAthlete[];
}

export interface SeasonStat {
  label: string;
  value: string;
}

export interface CombineMetrics {
  heightInches: number;
  heightDisplay: string;
  weightLbs: number;
  wingspanInches: number;
  wingspanDisplay: string;
  standingReachInches: number;
  standingReachDisplay: string;
  standingVerticalInches: number;
  maxVerticalInches: number;
  laneAgilitySeconds: number;
  threeQuarterSprintSeconds: number;
  handSizeInches: number;
}

export interface StockPoint {
  month: string;
  rank: number;
}

export interface TeamFit {
  team: string;
  abbr: string;
  color: string;
  reason: string;
}

export interface Prospect {
  id: string;
  name: string;
  initials: string;
  jersey: string;
  school: string;
  schoolAbbr: string;
  conference: string;
  teamPrimary: string;
  teamSecondary: string;
  teamAccent: string;
  hometown: string;
  highSchool: string;
  position: CBBPosition;
  classYear: ClassYear;
  statusNote: string;
  updatedDate: string;
  // Recruiting / Scouting composite (On3-style)
  compositeRating: number;
  stars: number;
  nationalRank: number;
  positionRank: number;
  stateRank: number;
  draftRank: number;
  draftProjection: string;
  draftTier: DraftTier;
  nilValuationMillions: number;
  nilDisplay: string;
  rookieContractEst: string;
  // NBA scouting projection
  nbaRole: string;
  nbaComp: string;
  switchabilityGrade: number;
  playmakingGrade: number;
  shootingGrade: number;
  // Season Stats & Combine
  seasonLabel: string; // e.g. '2026–27'
  seasonStats: SeasonStat[];
  shootingSplits: string; // e.g. '50.8 FG% · 36.4 3P% · 78.2 FT%'
  metrics: CombineMetrics;
  // Scouting prose
  summary: string;
  strengths: string[];
  concerns: string[];
  teamFits: TeamFit[];
  stockTrend: StockPoint[];
  trending: boolean;
  trendingDelta: number;
  // Optional remote ESPN asset metadata
  espnId?: string;
  photoUrl?: string;
  logoUrl?: string;
}

export interface NBATeamSlot {
  pick: number;
  team: string;
  abbr: string;
  city: string;
  color: string;
  secondaryColor: string;
  logoUrl: string;
  primaryNeed: string;
  secondaryNeed: string;
  preferredRoles: string[];
  schemeNote: string;
  teamGaps: string[];
  originalPick?: number;
  originalAbbr?: string;
}

export interface DraftTradeRecord {
  id: string;
  fromTeamAbbr: string;
  toTeamAbbr: string;
  fromTeamGave: string[];
  toTeamGave: string[];
}

export interface MockDraftSelection {
  pick: number;
  prospectId: string;
}
