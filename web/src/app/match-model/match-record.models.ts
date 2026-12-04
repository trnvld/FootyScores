import type { OfficialMatchCandidate } from '../schedule-source/official-source.models';

export interface MatchRecordPlayer {
  name: string;
  number: number;
  position: string;
}

export interface MatchRecordLineup {
  team: string;
  formation: string;
  coach: string;
  startingXI: readonly MatchRecordPlayer[];
  bench: readonly MatchRecordPlayer[];
}

export interface MatchRecordScorer {
  team: string;
  player: string;
  minute: number;
  assist?: string;
  type: 'goal' | 'penalty';
}

export interface MatchRecord {
  competition: {
    name: string;
    season: string;
    round: string;
  };
  venue: {
    name: string;
    city: string;
  };
  kickoff: string;
  status: 'FT';
  teams: {
    home: string;
    away: string;
  };
  score: {
    home: number;
    away: number;
    halfTime: {
      home: number;
      away: number;
    };
  };
  scorers: readonly MatchRecordScorer[];
  lineups: {
    home: MatchRecordLineup;
    away: MatchRecordLineup;
  };
}

export interface CompleteMatchEvaluation {
  status: 'complete';
  eventUnitCode: string;
  source: OfficialMatchCandidate;
  record: MatchRecord;
  missingFields: readonly [];
  issues: readonly [];
}

export interface IncompleteMatchEvaluation {
  status: 'incomplete';
  eventUnitCode: string;
  source: OfficialMatchCandidate;
  missingFields: readonly string[];
  issues: readonly string[];
}

export type MatchRecordEvaluation = CompleteMatchEvaluation | IncompleteMatchEvaluation;

export interface MatchRecordCoverage {
  eligibleMatchCount: number;
  candidateMatchCount: number;
  completeRecordCount: number;
  incompleteMatchCount: number;
  duplicateEventUnitCodes: readonly string[];
  missingCandidateEventUnitCodes: readonly string[];
  unexpectedEventUnitCodes: readonly string[];
  incompleteEventUnitCodes: readonly string[];
  omittedRecordEventUnitCodes: readonly string[];
}

export interface MatchRecordGeneration {
  evaluations: readonly MatchRecordEvaluation[];
  records: readonly MatchRecord[];
  coverage: MatchRecordCoverage;
}
