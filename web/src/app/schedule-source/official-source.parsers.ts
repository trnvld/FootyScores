import {
  JsonObject,
  OfficialDayUnit,
  OfficialExcludedUnit,
  OfficialGender,
  OfficialGridEntry,
  OfficialSourceTeam,
  OfficialStartListMatch,
} from './official-source.models';

export type OfficialFormationParseResult =
  | { kind: 'success'; formations: readonly [string, string] }
  | { kind: 'unavailable'; message: string };

export interface ParsedStartList {
  matches: readonly OfficialStartListMatch[];
  excluded: readonly OfficialExcludedUnit[];
}

export interface ParsedDaySchedule {
  units: readonly OfficialDayUnit[];
  excluded: readonly OfficialExcludedUnit[];
}

function object(value: unknown, path: string): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Expected an object at ${path}`);
  }
  return value as JsonObject;
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function array(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`Expected an array at ${path}`);
  }
  return value;
}

function requiredObject(parent: JsonObject, key: string, path: string): JsonObject {
  return object(parent[key], `${path}.${key}`);
}

function requiredArray(parent: JsonObject, key: string, path: string): readonly unknown[] {
  return array(parent[key], `${path}.${key}`);
}

function requiredString(parent: JsonObject, key: string, path: string): string {
  const value = parent[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Expected a non-empty string at ${path}.${key}`);
  }
  return value;
}

function requiredNumber(parent: JsonObject, key: string, path: string): number {
  const value = parent[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Expected a finite number at ${path}.${key}`);
  }
  return value;
}

function validateTimestamp(value: string, path: string): string {
  if (Number.isNaN(Date.parse(value))) {
    throw new Error(`Invalid ISO timestamp at ${path}: ${value}`);
  }
  return value;
}

function gender(value: string, path: string): OfficialGender {
  if (value === 'Men' || value === 'Women') {
    return value;
  }
  throw new Error(`Unsupported football category at ${path}: ${value}`);
}

function genderCode(value: string, path: string): OfficialGender {
  if (value === 'M') {
    return 'Men';
  }
  if (value === 'W') {
    return 'Women';
  }
  throw new Error(`Unsupported football gender code at ${path}: ${value}`);
}

function startListGender(eventUnitCode: string): OfficialGender {
  if (eventUnitCode.startsWith('FBLMTEAM11')) {
    return 'Men';
  }
  if (eventUnitCode.startsWith('FBLWTEAM11')) {
    return 'Women';
  }
  throw new Error(`Unrecognized football event-unit code: ${eventUnitCode}`);
}

function parseTeam(value: unknown, path: string, orderKey: string): OfficialSourceTeam {
  const source = object(value, path);
  const teamCode = requiredString(source, 'teamCode', path);
  const participant = requiredObject(source, 'participant', path);
  const participantCode = requiredString(participant, 'code', `${path}.participant`);
  if (teamCode !== participantCode) {
    throw new Error(`Team code mismatch at ${path}`);
  }
  const organisation = requiredObject(participant, 'organisation', `${path}.participant`);

  return {
    code: teamCode,
    name: requiredString(participant, 'name', `${path}.participant`),
    countryCode: requiredString(organisation, 'code', `${path}.participant.organisation`),
    order: requiredNumber(source, orderKey, path),
  };
}

function parseCompetitor(value: unknown, path: string): OfficialSourceTeam {
  const source = object(value, path);
  return {
    code: requiredString(source, 'code', path),
    name: requiredString(source, 'name', path),
    countryCode: requiredString(source, 'noc', path),
    order: requiredNumber(source, 'order', path),
  };
}

function orderedPair<T extends { order: number }>(
  values: readonly T[],
  path: string,
): readonly [T, T] {
  if (values.length !== 2) {
    throw new Error(`Expected exactly two teams at ${path}`);
  }
  const sorted = [...values].sort((left, right) => left.order - right.order);
  if (sorted[0].order === sorted[1].order) {
    throw new Error(`Duplicate team order at ${path}`);
  }
  return [sorted[0], sorted[1]];
}

export function parseOfficialGrid(payload: unknown): readonly OfficialGridEntry[] {
  const root = object(payload, 'grid');
  const rows = requiredArray(root, 'competition_schedule', 'grid');
  const footballRows: OfficialGridEntry[] = [];

  rows.forEach((value, index) => {
    const path = `grid.competition_schedule[${index}]`;
    const row = object(value, path);
    const discipline = requiredObject(row, 'discipline', path);
    const disciplineCode = requiredString(discipline, 'code', `${path}.discipline`);
    if (disciplineCode !== 'FBL') {
      return;
    }

    const event = requiredObject(row, 'event', path);
    footballRows.push({
      gender: gender(
        requiredString(event, 'description', `${path}.event`),
        `${path}.event.description`,
      ),
      timestamp: validateTimestamp(requiredString(row, 'dateTime', path), `${path}.dateTime`),
      eventCode: requiredString(event, 'code', `${path}.event`),
    });
  });

  return footballRows;
}

export function parseOfficialStartList(payload: unknown): ParsedStartList {
  const root = object(payload, 'startList');
  const rows = requiredArray(root, 'schedules', 'startList');
  const matches: OfficialStartListMatch[] = [];
  const excluded: OfficialExcludedUnit[] = [];
  const seen = new Set<string>();

  rows.forEach((value, index) => {
    const path = `startList.schedules[${index}]`;
    const row = object(value, path);
    const eventUnitCode = requiredString(row, 'code', path);
    if (seen.has(eventUnitCode)) {
      throw new Error(`Duplicate event-unit code in start list: ${eventUnitCode}`);
    }
    seen.add(eventUnitCode);

    const status = requiredObject(row, 'status', path);
    const statusCode = requiredString(status, 'code', `${path}.status`);
    const starts = Array.isArray(row['start']) ? row['start'] : [];

    if (statusCode === 'RESCHEDULED' && eventUnitCode.includes('VICTMEDAL')) {
      if (starts.length !== 0) {
        throw new Error(`Rescheduled medal placeholder unexpectedly has teams: ${eventUnitCode}`);
      }
      excluded.push({
        eventUnitCode,
        reason: 'RESCHEDULED_MEDAL_PLACEHOLDER',
      });
      return;
    }

    if (statusCode !== 'FINISHED') {
      throw new Error(`Unrecognized start-list status ${statusCode} for ${eventUnitCode}`);
    }

    const teams = orderedPair(
      starts.map((team, teamIndex) => parseTeam(team, `${path}.start[${teamIndex}]`, 'sortOrder')),
      `${path}.start`,
    );
    matches.push({
      eventUnitCode,
      gender: startListGender(eventUnitCode),
      kickoff: validateTimestamp(requiredString(row, 'startDate', path), `${path}.startDate`),
      teams,
    });
  });

  return { matches, excluded };
}

export function parseOfficialDaySchedule(payload: unknown): ParsedDaySchedule {
  const root = object(payload, 'daySchedule');
  const rows = requiredArray(root, 'units', 'daySchedule');
  const units: OfficialDayUnit[] = [];
  const excluded: OfficialExcludedUnit[] = [];
  const seen = new Set<string>();

  rows.forEach((value, index) => {
    const path = `daySchedule.units[${index}]`;
    const row = object(value, path);
    const disciplineCode = requiredString(row, 'disciplineCode', path);
    if (disciplineCode !== 'FBL') {
      return;
    }

    const eventUnitCode = requiredString(row, 'id', path);
    if (seen.has(eventUnitCode)) {
      throw new Error(`Duplicate football event-unit in day schedule: ${eventUnitCode}`);
    }
    seen.add(eventUnitCode);
    const status = requiredString(row, 'status', path);
    if (status === 'RESCHEDULED' && eventUnitCode.includes('VICTMEDAL')) {
      excluded.push({
        eventUnitCode,
        reason: 'RESCHEDULED_MEDAL_PLACEHOLDER',
      });
      return;
    }
    if (status !== 'FINISHED') {
      throw new Error(`Unrecognized day-schedule status ${status} for ${eventUnitCode}`);
    }

    const competitors = requiredArray(row, 'competitors', path).map((team, teamIndex) =>
      parseCompetitor(team, `${path}.competitors[${teamIndex}]`),
    );
    const teams = orderedPair(competitors, `${path}.competitors`);
    const extraData = requiredObject(row, 'extraData', path);
    const detailUrl = requiredString(extraData, 'detailUrl', `${path}.extraData`);
    if (!detailUrl.startsWith('/en/paris-2024/results/football/')) {
      throw new Error(`Unexpected official detail route for ${eventUnitCode}`);
    }

    units.push({
      eventUnitCode,
      gender: genderCode(requiredString(row, 'genderCode', path), `${path}.genderCode`),
      phase: requiredString(row, 'phaseName', path),
      kickoff: validateTimestamp(requiredString(row, 'startDate', path), `${path}.startDate`),
      venue: requiredString(row, 'venueDescription', path),
      location: requiredString(row, 'locationDescription', path),
      detailUrl,
      teams,
    });
  });

  return { units, excluded };
}

export function parseOfficialResult(
  payload: unknown,
  expectedEventUnitCode: string,
  expectedTeams: readonly [OfficialSourceTeam, OfficialSourceTeam],
): JsonObject {
  const root = object(payload, 'result');
  requiredArray(root, 'positions', 'result');
  const results = requiredObject(root, 'results', 'result');
  const eventUnitCode = requiredString(results, 'eventUnitCode', 'result.results');
  if (eventUnitCode !== expectedEventUnitCode) {
    throw new Error(
      `Result event-unit mismatch: expected ${expectedEventUnitCode}, got ${eventUnitCode}`,
    );
  }
  const status = requiredObject(results, 'status', 'result.results');
  requiredString(status, 'code', 'result.results.status');
  const schedule = requiredObject(results, 'schedule', 'result.results');
  validateTimestamp(
    requiredString(schedule, 'startDate', 'result.results.schedule'),
    'result.results.schedule.startDate',
  );
  requiredArray(results, 'periods', 'result.results');
  const items = requiredArray(results, 'items', 'result.results');
  const resultTeams = orderedPair(
    items.map((item, index) => {
      const source = object(item, `result.results.items[${index}]`);
      return {
        code: requiredString(source, 'teamCode', `result.results.items[${index}]`),
        order: requiredNumber(source, 'sortOrder', `result.results.items[${index}]`),
      };
    }),
    'result.results.items',
  );

  if (
    resultTeams[0].code !== expectedTeams[0].code ||
    resultTeams[1].code !== expectedTeams[1].code
  ) {
    throw new Error(
      `Result teams do not match the official start-list order for ${expectedEventUnitCode}`,
    );
  }

  return root;
}

export function parseOfficialFormations(
  payload: unknown,
  expectedTeams: readonly [OfficialSourceTeam, OfficialSourceTeam],
): OfficialFormationParseResult {
  const unavailable = (message: string): OfficialFormationParseResult => ({
    kind: 'unavailable',
    message,
  });
  if (!isJsonObject(payload) || !isJsonObject(payload['results'])) {
    return unavailable('Official result does not contain a valid results object');
  }

  const items = payload['results']['items'];
  if (!Array.isArray(items) || items.length !== 2) {
    return unavailable('Official result does not contain exactly two team items');
  }

  const expectedCodes = new Set(expectedTeams.map(({ code }) => code));
  if (expectedCodes.size !== 2) {
    return unavailable('Expected team identities are ambiguous');
  }

  const formationByTeamCode = new Map<string, string>();
  for (const [index, item] of items.entries()) {
    if (!isJsonObject(item)) {
      return unavailable(`Official result team item ${index} is invalid`);
    }
    const teamCode = item['teamCode'];
    if (typeof teamCode !== 'string' || !expectedCodes.has(teamCode)) {
      return unavailable(`Official result contains an unexpected team at item ${index}`);
    }
    if (formationByTeamCode.has(teamCode)) {
      return unavailable(`Official result contains a duplicate team: ${teamCode}`);
    }

    const entries = item['eventUnitEntries'];
    if (!Array.isArray(entries)) {
      return unavailable(`Official result has no event-unit entries for team ${teamCode}`);
    }
    const formationEntries = entries.filter(
      (entry) => isJsonObject(entry) && entry['eue_code'] === 'FORMATION',
    );
    if (formationEntries.length !== 1) {
      return unavailable(`Official result must contain exactly one formation for team ${teamCode}`);
    }

    const formation = formationEntries[0]['eue_value'];
    if (typeof formation !== 'string' || formation.trim() === '') {
      return unavailable(`Official result contains an invalid formation for team ${teamCode}`);
    }
    formationByTeamCode.set(teamCode, formation);
  }

  const firstFormation = formationByTeamCode.get(expectedTeams[0].code);
  const secondFormation = formationByTeamCode.get(expectedTeams[1].code);
  if (firstFormation === undefined || secondFormation === undefined) {
    return unavailable('Official result does not contain formations for both expected teams');
  }

  return {
    kind: 'success',
    formations: [firstFormation, secondFormation],
  };
}

export function assertScheduleReconciliation(
  gridEntries: readonly OfficialGridEntry[],
  matches: readonly OfficialStartListMatch[],
  dayUnits: readonly OfficialDayUnit[],
): void {
  const groupedCounts = (
    entries: readonly { gender: OfficialGender; kickoff: string }[],
  ): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const entry of entries) {
      const key = `${entry.gender}|${entry.kickoff}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  };
  const expected = groupedCounts(matches);
  const gridByKickoff = groupedCounts(
    gridEntries.map(({ gender: category, timestamp }) => ({
      gender: category,
      kickoff: timestamp,
    })),
  );

  for (const [source, actual] of [
    ['grid', gridByKickoff],
    ['day schedule', groupedCounts(dayUnits)],
  ] as const) {
    if (
      actual.size !== expected.size ||
      [...expected].some(([key, count]) => actual.get(key) !== count)
    ) {
      throw new Error(`${source} does not reconcile with the finished start-list inventory`);
    }
  }
}
