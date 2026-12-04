export type OfficialGender = 'Men' | 'Women';

export type JsonObject = Record<string, unknown>;

export interface OfficialGridEntry {
  gender: OfficialGender;
  timestamp: string;
  eventCode: string;
}

export interface OfficialSourceTeam {
  code: string;
  name: string;
  countryCode: string;
  order: number;
}

export interface OfficialStartListMatch {
  eventUnitCode: string;
  gender: OfficialGender;
  kickoff: string;
  teams: readonly [OfficialSourceTeam, OfficialSourceTeam];
}

export interface OfficialExcludedUnit {
  eventUnitCode: string;
  reason: 'RESCHEDULED_MEDAL_PLACEHOLDER';
}

export interface OfficialDayUnit {
  eventUnitCode: string;
  gender: OfficialGender;
  phase: string;
  kickoff: string;
  venue: string;
  location: string;
  detailUrl: string;
  teams: readonly [OfficialSourceTeam, OfficialSourceTeam];
}

export interface OfficialCollectorTeam {
  code: string;
  name: string;
  formation: string;
}

export interface OfficialFormationInput {
  eventUnitCode: string;
  detailUrl: string;
  teams: readonly [
    Pick<OfficialSourceTeam, 'code' | 'name'>,
    Pick<OfficialSourceTeam, 'code' | 'name'>,
  ];
}

export interface OfficialMatchCandidate {
  eventUnitCode: string;
  gender: OfficialGender;
  phase: string;
  kickoff: string;
  status: 'FINISHED';
  venue: {
    name: string;
    city: string;
  };
  teams: readonly [OfficialSourceTeam, OfficialSourceTeam];
  result: JsonObject;
  formations: readonly [string, string] | null;
  formationError?: string;
  provenance: {
    grid: string;
    startList: string;
    daySchedule: string;
    result: string;
    detailPage: string;
  };
}

export interface OfficialScheduleInventory {
  gridFootballRows: readonly OfficialGridEntry[];
  eligibleEventUnitCodes: readonly string[];
  matches: readonly OfficialMatchCandidate[];
  excluded: readonly OfficialExcludedUnit[];
}
