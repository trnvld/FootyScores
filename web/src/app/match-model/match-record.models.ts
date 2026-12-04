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

export interface NullFilledMatchRecord {
  competition: {
    name: string | null;
    season: string | null;
    round: string | null;
  };
  venue: {
    name: string | null;
    city: string | null;
  };
  kickoff: string | null;
  status: 'FT' | null;
  teams: {
    home: string | null;
    away: string | null;
  };
  score: {
    home: number | null;
    away: number | null;
    halfTime: {
      home: number | null;
      away: number | null;
    };
  };
  scorers: readonly NullFilledMatchScorer[] | null;
  lineups: {
    home: NullFilledMatchLineup;
    away: NullFilledMatchLineup;
  };
}

export type DownloadableMatchRecord = MatchRecord | NullFilledMatchRecord;

export interface NullFilledMatchScorer {
  team: string | null;
  player: string | null;
  minute: number | null;
  assist?: string | null;
  type: 'goal' | 'penalty' | null;
}

export interface NullFilledMatchLineup {
  team: string | null;
  formation: string | null;
  coach: string | null;
  startingXI: readonly NullFilledMatchPlayer[] | null;
  bench: readonly NullFilledMatchPlayer[] | null;
}

export interface NullFilledMatchPlayer {
  name: string | null;
  number: number | null;
  position: string | null;
}

export function createEmptyNullFilledMatchRecord(): NullFilledMatchRecord {
  const emptyLineup: NullFilledMatchLineup = {
    team: null,
    formation: null,
    coach: null,
    startingXI: null,
    bench: null,
  };

  return {
    competition: { name: null, season: null, round: null },
    venue: { name: null, city: null },
    kickoff: null,
    status: null,
    teams: { home: null, away: null },
    score: { home: null, away: null, halfTime: { home: null, away: null } },
    scorers: null,
    lineups: { home: emptyLineup, away: { ...emptyLineup } },
  };
}

export function toNullFilledMatchRecord(record: MatchRecord): NullFilledMatchRecord {
  return {
    competition: { ...record.competition },
    venue: { ...record.venue },
    kickoff: record.kickoff,
    status: record.status,
    teams: { ...record.teams },
    score: { ...record.score, halfTime: { ...record.score.halfTime } },
    scorers: record.scorers.map((scorer) => ({ ...scorer })),
    lineups: {
      home: {
        ...record.lineups.home,
        startingXI: record.lineups.home.startingXI.map((player) => ({ ...player })),
        bench: record.lineups.home.bench.map((player) => ({ ...player })),
      },
      away: {
        ...record.lineups.away,
        startingXI: record.lineups.away.startingXI.map((player) => ({ ...player })),
        bench: record.lineups.away.bench.map((player) => ({ ...player })),
      },
    },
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
  downloadRecord: NullFilledMatchRecord;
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
